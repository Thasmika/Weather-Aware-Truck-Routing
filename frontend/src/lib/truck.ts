/** A small lorry facing right: white trailer with the safe route's green stripe, dark cab. */
const truckSvg = (width: number) => `<svg class="truck-shadow block" width="${width}" height="${Math.round((width * 22) / 38)}" viewBox="0 0 38 22" aria-hidden="true">
  <rect x="1.5" y="2.5" width="22" height="12" rx="2" fill="#fff" stroke="#10272d" stroke-width="1.5"/>
  <rect x="2.5" y="10" width="20" height="1.8" fill="#2c8c63"/>
  <path d="M24.5 5.5h6.2l4.3 4.4v4.6H24.5z" fill="#063f4c" stroke="#fff" stroke-width="1"/>
  <path d="M26.5 7.2h3.4l2.6 2.7h-6z" fill="#bfe0e6"/>
  <circle cx="7" cy="16.5" r="2.7" fill="#10272d" stroke="#fff" stroke-width="1"/>
  <circle cx="18" cy="16.5" r="2.7" fill="#10272d" stroke="#fff" stroke-width="1"/>
  <circle cx="30" cy="16.5" r="2.7" fill="#10272d" stroke="#fff" stroke-width="1"/>
</svg>`

/** Screen pixels the road must run the other way before the truck turns round. */
const TURN_ROUND_PX = 20

/**
 * Whether the truck, drawn facing right, should face left. `dx` is how far the road ahead runs
 * across the screen. Small wiggles keep the current facing, so the truck does not flicker.
 */
export function truckFacesLeft(dx: number, facingLeft: boolean): boolean {
  if (dx <= -TURN_ROUND_PX) return true
  if (dx >= TURN_ROUND_PX) return false
  return facingLeft
}

/** A truck for a map marker. `face` turns the drawing only, so a label stays readable. */
export function createTruck(width: number, label?: string) {
  const element = document.createElement('div') // The map moves this one.
  element.className = 'pointer-events-none'
  const turn = document.createElement('div')
  turn.innerHTML = truckSvg(width)
  element.append(turn)
  if (label) {
    const tag = document.createElement('span')
    tag.className =
      'absolute bottom-full left-1/2 -translate-x-1/2 rounded-sm border border-white bg-ink px-1 text-xs leading-4 font-bold whitespace-nowrap text-white shadow-md'
    tag.textContent = label
    element.append(tag)
  }
  let facingLeft = false
  return {
    element,
    face(dx: number) {
      facingLeft = truckFacesLeft(dx, facingLeft)
      turn.style.transform = facingLeft ? 'scaleX(-1)' : ''
    },
  }
}
