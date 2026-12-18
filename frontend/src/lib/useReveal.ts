import { useCallback } from 'react'

let observer: IntersectionObserver | null = null

/** One observer for the whole page: marks each element `revealed` the first time it scrolls into view. */
function shared() {
  observer ??= new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue
        entry.target.classList.add('revealed')
        observer!.unobserve(entry.target)
      }
    },
    { rootMargin: '0px 0px -10% 0px' },
  )
  return observer
}

/** Ref for an element with the `reveal` class, so it rises in when scrolled to. */
export function useReveal() {
  return useCallback((element: HTMLElement | null) => {
    if (!element) return
    shared().observe(element)
    return () => shared().unobserve(element)
  }, [])
}
