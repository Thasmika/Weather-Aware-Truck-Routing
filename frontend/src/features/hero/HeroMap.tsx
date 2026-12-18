import 'maplibre-gl/dist/maplibre-gl.css'
import {
  type CanvasSource,
  type GeoJSONSource,
  type RasterDEMSourceSpecification,
  LngLatBounds,
  Map as MapLibreMap,
  Marker,
  setWorkerUrl,
} from 'maplibre-gl'
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url'
import { useEffect, useRef, useState } from 'react'
import type { Plan } from '../../api/types'
import examplePlan from '../../assets/example-plan.json'
import { positionAt } from '../../lib/line'
import { HeatmapCanvas } from '../heatmap/HeatmapCanvas'
import { addRouteLayers, collection, drawnRouteFeatures } from '../map/routeLayers'
import { heroFrame, truckFacesLeft } from './timeline'

setWorkerUrl(workerUrl)

const STYLE = 'https://tiles.openfreemap.org/styles/positron'
const TERRAIN_TILES = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'
const HEAT = 'heatmap'
const NARROW_PX = 640
const HEAT_FRAME_MS = 80
const LOOK_AHEAD_MILES = 40
/** A small lorry facing right: white trailer with the safe route's green stripe, dark cab. */
const TRUCK_SVG = `<svg class="truck-shadow" width="52" height="30" viewBox="0 0 38 22" aria-hidden="true">
  <rect x="1.5" y="2.5" width="22" height="12" rx="2" fill="#fff" stroke="#10272d" stroke-width="1.5"/>
  <rect x="2.5" y="10" width="20" height="1.8" fill="#2c8c63"/>
  <path d="M24.5 5.5h6.2l4.3 4.4v4.6H24.5z" fill="#063f4c" stroke="#fff" stroke-width="1"/>
  <path d="M26.5 7.2h3.4l2.6 2.7h-6z" fill="#bfe0e6"/>
  <circle cx="7" cy="16.5" r="2.7" fill="#10272d" stroke="#fff" stroke-width="1"/>
  <circle cx="18" cy="16.5" r="2.7" fill="#10272d" stroke="#fff" stroke-width="1"/>
  <circle cx="30" cy="16.5" r="2.7" fill="#10272d" stroke="#fff" stroke-width="1"/>
</svg>`
/** Show the map even if some terrain tiles are slow to arrive. */
const READY_AFTER_MS = 4000

const plan = examplePlan as unknown as Plan

function addTerrain(map: MapLibreMap) {
  const dem: RasterDEMSourceSpecification = {
    type: 'raster-dem',
    tiles: [TERRAIN_TILES],
    encoding: 'terrarium',
    tileSize: 256,
    maxzoom: 15,
  }
  map.addSource('terrain', dem)
  map.addSource('hillshade', dem)
  map.setTerrain({ source: 'terrain', exaggeration: 1.4 })
  const firstLabel = map.getStyle().layers.find((l) => l.type === 'symbol')?.id
  map.addLayer(
    {
      id: 'hillshade',
      type: 'hillshade',
      source: 'hillshade',
      paint: { 'hillshade-exaggeration': 0.45, 'hillshade-shadow-color': '#4d646b' },
    },
    firstLabel,
  )
}

/** The example trip on a tilted 3D map: routes draw in, then a truck drives the safest one. */
export default function HeroMap({ onReady }: { onReady: () => void }) {
  const container = useRef<HTMLDivElement>(null)
  const [ready, setReady] = useState(false)
  const readyHandler = useRef(onReady)
  useEffect(() => {
    readyHandler.current = onReady
  }, [onReady])

  useEffect(() => {
    const element = container.current!
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    const narrow = element.clientWidth < NARROW_PX
    const pitch = narrow ? 40 : 62
    const routes = plan.routes // Best first.
    const miles = routes.map((r) => r.distance_miles)

    const bounds = new LngLatBounds()
    for (const route of routes) for (const c of route.line.coordinates) bounds.extend(c)

    let map: MapLibreMap
    try {
      map = new MapLibreMap({
        container: element,
        style: STYLE,
        bounds,
        fitBoundsOptions: { padding: 40 },
        interactive: false,
        attributionControl: false,
        maxPitch: 70,
      })
    } catch {
      return // No WebGL: the picture underneath stays.
    }

    let frame = 0
    let readyTimer = 0
    let observer: IntersectionObserver | null = null
    let truck: Marker | null = null
    const stopLoop = () => {
      cancelAnimationFrame(frame)
      frame = 0
    }

    map.on('load', () => {
      if (!narrow) addTerrain(map)

      const heat = new HeatmapCanvas(plan.heatmap, plan.rules, routes)
      heat.draw('risk', 0)
      const [west, south, east, north] = heat.field.bounds
      map.addSource(HEAT, {
        type: 'canvas',
        canvas: heat.canvas,
        animate: false,
        coordinates: [
          [west, north],
          [east, north],
          [east, south],
          [west, south],
        ],
      })
      const firstLabel = map.getStyle().layers.find((l) => l.type === 'symbol')?.id
      map.addLayer(
        {
          id: HEAT,
          type: 'raster',
          source: HEAT,
          paint: { 'raster-opacity': 0.85, 'raster-fade-duration': 0 },
        },
        firstLabel,
      )

      addRouteLayers(map)
      for (const id of ['selected-casing', 'selected-route']) {
        map.setFilter(id, ['==', ['get', 'route'], routes[0].id])
      }
      // Fit the trip flat, then tilt: the near half fills the frame and the far half recedes.
      const camera = map.cameraForBounds(bounds, {
        padding: Math.min(70, element.clientWidth * 0.08), // Room for the truck at the ends.
        bearing: -20,
      })
      map.jumpTo({ ...camera, zoom: (camera?.zoom ?? 5) + 0.25, pitch, bearing: -20 })
      map.setSky({ 'sky-color': '#bfe0e6', 'horizon-color': '#eef4f5', 'sky-horizon-blend': 0.6 })

      const turn = document.createElement('div') // Turned each frame; MapLibre moves the outer one.
      turn.innerHTML = TRUCK_SVG
      const outer = document.createElement('div')
      outer.className = 'pointer-events-none'
      outer.append(turn)
      truck = new Marker({ element: outer, anchor: 'center' })
        .setLngLat(routes[0].line.coordinates[0])
        .addTo(map)

      const routeSource = map.getSource<GeoJSONSource>('routes')!
      const heatSource = map.getSource<CanvasSource>(HEAT)!
      let elapsed = 0
      let last = 0
      let lastHeat = -Infinity
      let drawing = true
      let facingLeft = false

      const step = (now: number) => {
        elapsed += last ? now - last : 0
        last = now
        const f = heroFrame(elapsed, miles, still)
        if (drawing) {
          routeSource.setData(
            collection(routes.flatMap((r, i) => drawnRouteFeatures(r, f.drawnMiles[i]))),
          )
          drawing = f.drawnMiles.some((m, i) => m < miles[i])
        }
        const here = positionAt(routes[0].line, routes[0].line.miles, f.truckMile)
        truck!.setLngLat(here)
        // No turning on bends: only face left or right, by where the road heads next.
        const ahead = positionAt(
          routes[0].line,
          routes[0].line.miles,
          f.truckMile + LOOK_AHEAD_MILES,
        )
        facingLeft = truckFacesLeft(map.project(ahead).x - map.project(here).x, facingLeft)
        turn.style.transform = facingLeft ? 'scaleX(-1)' : ''
        map.setBearing(f.bearing)
        if (elapsed - lastHeat >= HEAT_FRAME_MS) {
          lastHeat = elapsed
          heat.draw('risk', f.hour)
          heatSource.play()
          heatSource.pause() // Upload the new picture once.
          map.triggerRepaint()
        }
        // With motion off, one frame draws the finished picture.
        frame = still ? 0 : requestAnimationFrame(step)
      }
      const startLoop = () => {
        if (frame || document.hidden) return
        last = 0
        frame = requestAnimationFrame(step)
      }

      const show = () => {
        clearTimeout(readyTimer)
        if (!element.isConnected) return
        setReady(true)
        readyHandler.current()
        observer = new IntersectionObserver(([entry]) => {
          if (entry.isIntersecting) startLoop()
          else stopLoop()
        })
        observer.observe(element)
        document.addEventListener('visibilitychange', onVisibility)
      }
      const onVisibility = () => (document.hidden ? stopLoop() : startLoop())
      cleanupVisibility = () => document.removeEventListener('visibilitychange', onVisibility)
      map.once('idle', show)
      readyTimer = window.setTimeout(() => {
        map.off('idle', show)
        show()
      }, READY_AFTER_MS)
    })
    let cleanupVisibility = () => {}

    return () => {
      stopLoop()
      clearTimeout(readyTimer)
      observer?.disconnect()
      cleanupVisibility()
      truck?.remove()
      map.remove()
    }
  }, [])

  return (
    <div
      ref={container}
      className="h-full w-full"
      data-testid="hero-map"
      data-ready={ready}
      aria-hidden
    />
  )
}
