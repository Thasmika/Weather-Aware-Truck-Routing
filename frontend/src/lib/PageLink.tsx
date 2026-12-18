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
export function PageLink({ to, ...props }: { to: string } & React.ComponentProps<'a'>) {
  return (
    <a
      href={to}
      onClick={(event) => {
        // Leave "open in new tab" and similar to the browser.
        if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
        event.preventDefault()
        window.history.pushState(null, '', to)
        window.dispatchEvent(new Event(CHANGED))
        window.scrollTo({ top: 0 })
      }}
      {...props}
    />
  )
}
