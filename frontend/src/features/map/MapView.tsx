import 'maplibre-gl/dist/maplibre-gl.css'
import {
  type CanvasSource,
  type GeoJSONSource,
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  NavigationControl,
  Popup,
  ScaleControl,
  setWorkerUrl,
} from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { useEffect, useRef, useState } from 'react'
import type { Plan, RouteOption } from '../../api/types'
import { routeLetter } from '../../lib/levels'
import { positionAt } from '../../lib/line'
import { createTruck } from '../../lib/truck'
import type { HeatLayer } from '../heatmap/field'
import { HeatmapCanvas } from '../heatmap/HeatmapCanvas'
import { checkpointPopup } from './checkpointPopup'
import {
  addRouteLayers,
  checkpointFeatures,
  collection,
  drawnRouteFeatures,
  routeFeatures,
} from './routeLayers'

setWorkerUrl(workerUrl)

const STYLE = 'https://tiles.openfreemap.org/styles/positron'
const US_BOUNDS: [number, number, number, number] = [-125, 24.5, -66.5, 49.5]
const HEAT = 'heatmap'
/** As long as one step of the play button (PLAY_STEP_MS), so the trucks never stop and start. */
const GLIDE_MS = 420
const TRUCK_PX = 42
/** The truck faces where the road leads over the next two hours, so bends do not turn it. */
const LOOK_AHEAD_SECONDS = 2 * 3600
const DRAW_IN_MS = 800
const CHECKPOINT_FADE_MS = 350
const easeOut = (t: number) => 1 - (1 - t) ** 3

interface Props {
  plan: Plan | null
  selectedId: string | null
  onSelect: (routeId: string) => void
  checkpoint: number | null
  onCheckpoint: (index: number | null) => void
  hour: number
  layer: HeatLayer
}

export default function MapView(props: Props) {
  const { plan, selectedId, onSelect, checkpoint, onCheckpoint, hour, layer } = props
  const container = useRef<HTMLDivElement>(null)
  const [map, setMap] = useState<MapLibreMap | null>(null)
  const [failed, setFailed] = useState(false)
  const heat = useRef<HeatmapCanvas | null>(null)
  const trucks = useRef<{ marker: Marker; route: RouteOption; face: (dx: number) => void }[]>([])
  const shownHour = useRef(0)
  const handlers = useRef({ onSelect, onCheckpoint })
  useEffect(() => {
    handlers.current = { onSelect, onCheckpoint }
  }, [onSelect, onCheckpoint])

  const selected = plan?.routes.find((r) => r.id === selectedId) ?? null

  useEffect(() => {
    let instance: MapLibreMap
    try {
      instance = new MapLibreMap({
        container: container.current!,
        style: STYLE,
        bounds: US_BOUNDS,
        fitBoundsOptions: { padding: 24 },
        dragRotate: false,
        pitchWithRotate: false,
        attributionControl: {
          compact: true,
          customAttribution:
            'Weather: <a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a>',
        },
      })
    } catch {
      setFailed(true)
      return
    }
    instance.touchZoomRotate.disableRotation()
    instance.addControl(new NavigationControl({ showCompass: false }), 'top-right')
    instance.addControl(new ScaleControl({ unit: 'imperial' }), 'bottom-left')
    instance.on('load', () => {
      addRouteLayers(instance)
      instance.on('click', 'route-hit', (event) => {
        if (instance.queryRenderedFeatures(event.point, { layers: ['checkpoints'] }).length) return
        const id = event.features?.[0]?.properties.route
        if (id) handlers.current.onSelect(id)
      })
      instance.on('click', 'checkpoints', (event) => {
        const index = event.features?.[0]?.properties.index
        if (index != null) handlers.current.onCheckpoint(Number(index))
      })
      for (const id of ['route-hit', 'checkpoints']) {
        instance.on('mouseenter', id, () => {
          instance.getCanvas().style.cursor = 'pointer'
        })
        instance.on('mouseleave', id, () => {
          instance.getCanvas().style.cursor = ''
        })
      }
      setMap(instance)
    })
    return () => {
      setMap(null)
      instance.remove()
    }
  }, [])

  // A new plan: route lines, heatmap, trucks and camera.
  useEffect(() => {
    if (!map || !plan) return
    // Routes draw in while the camera glides to them, then settle on the full data.
    const routeSource = map.getSource<GeoJSONSource>('routes')!
    const drawStarted = performance.now()
    const drawStill = matchMedia('(prefers-reduced-motion: reduce)').matches
    let drawFrame = 0
    const drawIn = (now: number) => {
      const progress = drawStill ? 1 : Math.min(1, (now - drawStarted) / DRAW_IN_MS)
      if (progress >= 1) {
        routeSource.setData(collection(plan.routes.flatMap(routeFeatures)))
        return
      }
      const part = easeOut(progress)
      routeSource.setData(
        collection(plan.routes.flatMap((r) => drawnRouteFeatures(r, r.distance_miles * part))),
      )
      drawFrame = requestAnimationFrame(drawIn)
    }
    drawIn(drawStarted)

    const canvas = new HeatmapCanvas(plan.heatmap, plan.rules, plan.routes)
    heat.current = canvas
    const [west, south, east, north] = canvas.field.bounds
    map.addSource(HEAT, {
      type: 'canvas',
      canvas: canvas.canvas,
      animate: false,
      coordinates: [
        [west, north],
        [east, north],
        [east, south],
        [west, south],
      ],
    })
    // Below place names and our routes, above everything else.
    const firstLabel = map.getStyle().layers.find((l) => l.type === 'symbol')?.id
    map.addLayer(
      { id: HEAT, type: 'raster', source: HEAT, paint: { 'raster-fade-duration': 0 } },
      firstLabel ?? 'other-casing',
    )

    trucks.current = plan.routes.map((route) => {
      const { element, face } = createTruck(TRUCK_PX, `Truck ${routeLetter(route.rank)}`)
      const marker = new Marker({ element, anchor: 'center' })
      marker.setLngLat(route.line.coordinates[0]).addTo(map)
      return { marker, route, face }
    })

    const bounds = new LngLatBounds()
    for (const route of plan.routes) for (const c of route.line.coordinates) bounds.extend(c)
    map.fitBounds(bounds, { padding: 56, duration: 700 })

    return () => {
      cancelAnimationFrame(drawFrame)
      heat.current = null
      for (const { marker } of trucks.current) marker.remove()
      trucks.current = []
      if (!map.style) return // The map itself was removed first.
      if (map.getLayer(HEAT)) map.removeLayer(HEAT)
      if (map.getSource(HEAT)) map.removeSource(HEAT)
    }
  }, [map, plan])

  // The selected route, and a letter on each line to select it.
  useEffect(() => {
    if (!map || !plan || !selected) return
    for (const id of ['selected-casing', 'selected-route']) {
      map.setFilter(id, ['==', ['get', 'route'], selected.id])
    }
    map.getSource<GeoJSONSource>('checkpoints')!.setData(collection(checkpointFeatures(selected)))
    // Checkpoints fade in: hidden at once, drawn hidden for a frame, then faded up.
    const setCheckpointOpacity = (opacity: number, duration: number) => {
      for (const property of ['circle-opacity', 'circle-stroke-opacity'] as const) {
        map.setPaintProperty('checkpoints', `${property}-transition`, { duration, delay: 0 })
        map.setPaintProperty('checkpoints', property, opacity)
      }
    }
    const fadeStill = matchMedia('(prefers-reduced-motion: reduce)').matches
    let fadeFrame = 0
    if (!fadeStill) {
      setCheckpointOpacity(0, 0)
      fadeFrame = requestAnimationFrame(() => {
        fadeFrame = requestAnimationFrame(() => setCheckpointOpacity(1, CHECKPOINT_FADE_MS))
      })
    }

    for (const { marker, route } of trucks.current) {
      marker.getElement().style.zIndex = route.id === selected.id ? '2' : '1'
    }

    const labels = plan.routes.map((route) => {
      const active = route.id === selected.id
      const element = document.createElement('button')
      element.type = 'button'
      element.className = `grid size-8 place-items-center rounded-full border-2 text-sm font-bold shadow-md ${
        active ? 'z-10 border-white bg-brand text-white' : 'border-brand bg-white text-brand'
      }`
      element.textContent = routeLetter(route.rank)
      element.setAttribute('aria-label', `Select route ${routeLetter(route.rank)}`)
      element.onclick = (event) => {
        event.stopPropagation()
        handlers.current.onSelect(route.id)
      }
      // Spread out, so letters do not stack where routes share a road.
      const mile = route.distance_miles * (0.35 + 0.15 * (route.rank - 1))
      const marker = new Marker({ element })
      return marker.setLngLat(positionAt(route.line, route.line.miles, mile)).addTo(map)
    })
    return () => {
      cancelAnimationFrame(fadeFrame)
      if (map.style && fadeFrame) setCheckpointOpacity(1, 0) // Never leave them hidden.
      for (const marker of labels) marker.remove()
    }
  }, [map, plan, selected])

  // Glide from the hour on screen to the chosen one, so weather moves and does not jump.
  useEffect(() => {
    if (!map || !plan) return
    const from = shownHour.current
    const started = performance.now()
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    let frame = 0
    const step = (now: number) => {
      const progress = still ? 1 : Math.min(1, Math.max(0, (now - started) / GLIDE_MS))
      const current = from + (hour - from) * progress
      shownHour.current = current
      heat.current?.draw(layer, current)
      const source = map.getSource<CanvasSource>(HEAT)
      source?.play()
      source?.pause() // Uploads the new picture once, then stops copying every frame.
      map.triggerRepaint()
      for (const { marker, route, face } of trucks.current) {
        const { line } = route
        const here = positionAt(line, line.seconds, current * 3600)
        const ahead = positionAt(line, line.seconds, current * 3600 + LOOK_AHEAD_SECONDS)
        marker.setLngLat(here)
        face(map.project(ahead).x - map.project(here).x)
      }
      if (progress < 1) frame = requestAnimationFrame(step)
    }
    frame = requestAnimationFrame(step)
    return () => cancelAnimationFrame(frame)
  }, [map, plan, hour, layer])

  useEffect(() => {
    const point = checkpoint === null ? null : selected?.checkpoints[checkpoint]
    if (!map || !point) return
    const popup = new Popup({ offset: 12, maxWidth: '300px' })
      .setLngLat([point.lon, point.lat])
      .setDOMContent(checkpointPopup(point))
      .addTo(map)
    let replaced = false // Moving to another checkpoint must not report this one as closed.
    popup.on('close', () => {
      if (!replaced) handlers.current.onCheckpoint(null)
    })
    if (!map.getBounds().contains([point.lon, point.lat])) {
      map.easeTo({ center: [point.lon, point.lat], duration: 400 })
    }
    return () => {
      replaced = true
      popup.remove()
    }
  }, [map, selected, checkpoint])

  return (
    <div className="relative h-full w-full bg-wash">
      <div ref={container} className="h-full w-full" data-testid="map" data-ready={map !== null} />
      {failed && (
        <p className="absolute inset-0 grid place-items-center p-6 text-center">
          This browser cannot draw the map. The route results still work.
        </p>
      )}
    </div>
  )
}
