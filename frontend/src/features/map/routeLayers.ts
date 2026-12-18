import type { Feature } from 'geojson'
import type { ExpressionSpecification, Map as MapLibreMap } from 'maplibre-gl'
import type { RouteOption } from '../../api/types'
import { LEVEL_COLOR } from '../../lib/levels'
import { riskStretches, sliceLine } from '../../lib/line'

export const collection = (features: Feature[]) => ({
  type: 'FeatureCollection' as const,
  features,
})

/** One line per stretch of equal risk. */
export function routeFeatures(route: RouteOption): Feature[] {
  return riskStretches(route.checkpoints).map((s) => ({
    type: 'Feature',
    properties: { route: route.id, level: s.level },
    geometry: { type: 'LineString', coordinates: sliceLine(route.line, s.from, s.to) },
  }))
}

/** Like routeFeatures, but only the first `upToMile` miles, for drawing a route in. */
export function drawnRouteFeatures(route: RouteOption, upToMile: number): Feature[] {
  return riskStretches(route.checkpoints)
    .filter((s) => s.from < upToMile)
    .map((s) => ({
      type: 'Feature',
      properties: { route: route.id, level: s.level },
      geometry: {
        type: 'LineString',
        coordinates: sliceLine(route.line, s.from, Math.min(s.to, upToMile)),
      },
    }))
}

export function checkpointFeatures(route: RouteOption): Feature[] {
  return route.checkpoints.map((c, index) => ({
    type: 'Feature',
    properties: { index, level: c.level },
    geometry: { type: 'Point', coordinates: [c.lon, c.lat] },
  }))
}

const levelColor = [
  'match',
  ['get', 'level'],
  ...Object.entries(LEVEL_COLOR).flat(),
  '#888888',
] as unknown as ExpressionSpecification

export function addRouteLayers(map: MapLibreMap) {
  map.addSource('routes', { type: 'geojson', data: collection([]) })
  map.addSource('checkpoints', { type: 'geojson', data: collection([]) })

  const line = (id: string, color: string | ExpressionSpecification, width: number, opacity = 1) =>
    map.addLayer({
      id,
      type: 'line',
      source: 'routes',
      layout: { 'line-cap': 'round', 'line-join': 'round' },
      paint: { 'line-color': color, 'line-width': width, 'line-opacity': opacity },
    })
  line('other-casing', '#ffffff', 7)
  line('other-routes', levelColor, 3.5)
  line('selected-casing', '#10272d', 10)
  line('selected-route', levelColor, 6)
  for (const id of ['selected-casing', 'selected-route']) {
    map.setFilter(id, ['==', ['get', 'route'], ''])
  }
  // Wide and invisible, so lines are easy to click or tap.
  line('route-hit', '#000000', 22, 0)

  map.addLayer({
    id: 'checkpoints',
    type: 'circle',
    source: 'checkpoints',
    paint: {
      'circle-color': levelColor,
      'circle-radius': ['interpolate', ['linear'], ['zoom'], 4, 3.5, 8, 7],
      'circle-stroke-color': '#ffffff',
      'circle-stroke-width': 1.5,
    },
  })
}
