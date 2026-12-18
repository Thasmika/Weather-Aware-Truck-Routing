import { lazy, Suspense, useEffect, useState } from 'react'
import type { PlannedTrip } from './api/types'
import { usePath } from './lib/PageLink'
import HomePage from './pages/HomePage'

const loadPlanPage = () => import('./pages/PlanPage')
const PlanPage = lazy(loadPlanPage)

export default function App() {
  const planning = usePath().replace(/\/$/, '') === '/plan'
  // Lives here so the trip survives going back to the home page.
  const [planned, setPlanned] = useState<PlannedTrip | null>(null)

  useEffect(() => {
    document.title = planning
      ? 'Plan a trip | Weather-Aware Truck Routing'
      : 'Weather-Aware Truck Routing'
    // Fetch the planner while the visitor reads, so the button responds at once.
    if (!planning) void loadPlanPage()
  }, [planning])

  if (!planning) return <HomePage planned={planned} />
  return (
    <Suspense fallback={<div className="h-full bg-wash" />}>
      <PlanPage planned={planned} onPlanned={setPlanned} />
    </Suspense>
  )
}
