import { lazy, Suspense, useEffect, useState } from 'react'
import type { PlannedTrip } from './api/types'
import { usePath } from './lib/PageLink'
import { saveTrip } from './features/history/store'
import HomePage from './pages/HomePage'

const loadPlanPage = () => import('./pages/PlanPage')
const PlanPage = lazy(loadPlanPage)
const HistoryPage = lazy(() => import('./pages/HistoryPage'))

const TITLES: Record<string, string> = {
  '/plan': 'Plan a trip | Weather-Aware Truck Routing',
  '/history': 'History | Weather-Aware Truck Routing',
}

/** Keeps each trip the visitor plans in History. Examples from the home page are not kept. */
function remember(planned: PlannedTrip) {
  if (planned.isExample) return
  saveTrip(planned.trip, planned.plan).catch(() => {
    // History is a convenience: if the browser cannot store it, planning still works.
  })
}

export default function App() {
  const path = usePath().replace(/\/$/, '')
  const planning = path === '/plan'
  // Lives here so the trip survives going back to the home page.
  const [planned, setPlanned] = useState<PlannedTrip | null>(null)

  useEffect(() => {
    document.title = TITLES[path] ?? 'Weather-Aware Truck Routing'
    // Fetch the planner while the visitor reads, so the button responds at once.
    if (!planning) void loadPlanPage()
  }, [path, planning])

  if (path === '/history') {
    return (
      <Suspense fallback={<div className="h-full bg-wash" />}>
        <HistoryPage onOpen={setPlanned} />
      </Suspense>
    )
  }
  if (!planning) return <HomePage planned={planned} />
  return (
    <Suspense fallback={<div className="h-full bg-wash" />}>
      <PlanPage
        planned={planned}
        onPlanned={(next) => {
          setPlanned(next)
          remember(next)
        }}
      />
    </Suspense>
  )
}
