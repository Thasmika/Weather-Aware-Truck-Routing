import type { Checkpoint } from '../../api/types'
import { formatTime } from '../../lib/format'
import { LEVEL_COLOR, LEVEL_NAME } from '../../lib/levels'

/** MapLibre popups live outside React, so this builds plain elements. */
export function checkpointPopup(point: Checkpoint): HTMLElement {
  const add = (parent: HTMLElement, tag: string, className: string, text = '') => {
    const element = document.createElement(tag)
    element.className = className
    element.textContent = text
    parent.append(element)
    return element
  }
  const root = document.createElement('div')
  root.className = 'min-w-48 font-sans text-sm text-ink'
  const title = add(root, 'p', 'flex items-center gap-2 pr-6 text-base font-bold')
  add(title, 'span', 'size-3 rounded-full').style.background = LEVEL_COLOR[point.level]
  add(title, 'span', '', `${LEVEL_NAME[point.level]} risk`)
  add(root, 'p', '', point.reason)
  const arrival = formatTime(point.eta, point.timezone)
  add(root, 'p', 'mt-1 text-muted', `Mile ${Math.round(point.mile)}, arriving ${arrival}`)
  const list = add(root, 'dl', 'mt-2 grid grid-cols-[auto_1fr] gap-x-3')
  for (const [name, value] of [
    ['Wind', `${point.wind_mph.toFixed(0)} mph, gusts ${point.gust_mph.toFixed(0)}`],
    ['Rain', `${point.rain_in_hr.toFixed(2)} in/hr`],
    ['Snow', `${point.snow_in_hr.toFixed(1)} in/hr`],
  ]) {
    add(list, 'dt', 'text-muted', name)
    add(list, 'dd', 'font-semibold', value)
  }
  return root
}
