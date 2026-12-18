import type { PointerEvent } from 'react'

const MAX_TILT_DEG = 10

/** Only a mouse or pen tilts cards, and only when the visitor has not turned motion off. */
const canTilt = () =>
  matchMedia('(hover: hover) and (pointer: fine)').matches &&
  !matchMedia('(prefers-reduced-motion: reduce)').matches

/** Pointer handlers for an element with the `tilt` class: it leans toward the pointer. */
export const tiltHandlers = {
  onPointerMove(event: PointerEvent<HTMLElement>) {
    if (!canTilt()) return
    const card = event.currentTarget
    const box = card.getBoundingClientRect()
    const x = (event.clientX - box.left) / box.width // 0 at the left edge, 1 at the right
    const y = (event.clientY - box.top) / box.height
    card.style.setProperty('--ry', `${((x - 0.5) * 2 * MAX_TILT_DEG).toFixed(2)}deg`)
    card.style.setProperty('--rx', `${((0.5 - y) * 2 * MAX_TILT_DEG).toFixed(2)}deg`)
    card.style.setProperty('--gx', `${(x * 100).toFixed(1)}%`)
    card.style.setProperty('--gy', `${(y * 100).toFixed(1)}%`)
    card.classList.add('tilting')
  },
  onPointerLeave(event: PointerEvent<HTMLElement>) {
    const card = event.currentTarget
    card.style.setProperty('--rx', '0deg')
    card.style.setProperty('--ry', '0deg')
    card.classList.remove('tilting')
  },
}
