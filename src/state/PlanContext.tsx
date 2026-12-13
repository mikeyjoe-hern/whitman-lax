import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import type { DayPlan, PlanState } from '../types'

interface PlanContextValue {
  plan: PlanState
  /** Apply a change to a copy of the plan. */
  update: (recipe: (draft: PlanState) => void) => void
  updateDay: (day: number, recipe: (draft: DayPlan) => void) => void
  /** Swap in a whole plan (merges, restores, conflict choices). */
  replace: (next: PlanState | ((prev: PlanState) => PlanState)) => void
}

const PlanContext = createContext<PlanContextValue | null>(null)

export function PlanProvider({ initial, children }: { initial: PlanState; children: ReactNode }) {
  const [plan, setPlan] = useState(initial)

  // Every edit makes a new plan object, so identity tells the saver whether anything changed.
  const update = useCallback((recipe: (draft: PlanState) => void) => {
    setPlan((prev) => {
      const next = structuredClone(prev)
      recipe(next)
      return next
    })
  }, [])

  const updateDay = useCallback(
    (day: number, recipe: (draft: DayPlan) => void) => update((p) => recipe(p.days[day])),
    [update],
  )

  const value = useMemo(() => ({ plan, update, updateDay, replace: setPlan }), [plan, update, updateDay])
  return <PlanContext.Provider value={value}>{children}</PlanContext.Provider>
}

export function usePlan() {
  const ctx = useContext(PlanContext)
  if (!ctx) throw new Error('usePlan must be used inside PlanProvider')
  return ctx
}
