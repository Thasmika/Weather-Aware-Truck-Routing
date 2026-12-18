import { useSyncExternalStore } from 'react'

const CHANGED = 'pagechange'

function subscribe(update: () => void) {
  window.addEventListener('popstate', update)
  window.addEventListener(CHANGED, update)
  return () => {
    window.removeEventListener('popstate', update)
    window.removeEventListener(CHANGED, update)
  }
}

/** The address's path. Two pages do not need a routing library. */
export const usePath = () => useSyncExternalStore(subscribe, () => window.location.pathname)

/** A normal link that changes page without reloading the app. */
export function PageLink({ to, onClick, ...props }: { to: string } & React.ComponentProps<'a'>) {
  return (
    <a
      href={to}
      onClick={(event) => {
        // Leave "open in new tab" and similar to the browser.
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        onClick?.(event)
        event.preventDefault()
        const url = new URL(to, window.location.href)
        const samePage = url.pathname === window.location.pathname
        window.history.pushState(null, '', to)
        if (!samePage) window.dispatchEvent(new Event(CHANGED))
        if (!url.hash) {
          window.scrollTo({ top: 0, behavior: 'instant' })
          return
        }
        // A section of a page: scroll to it once the page has drawn.
        const smooth = samePage && !matchMedia('(prefers-reduced-motion: reduce)').matches
        requestAnimationFrame(() =>
          document
            .getElementById(url.hash.slice(1))
            ?.scrollIntoView({ behavior: smooth ? 'smooth' : 'instant' }),
        )
      }}
      {...props}
    />
  )
}
