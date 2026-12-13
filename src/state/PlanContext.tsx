import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import type { DayPlan, PlanState } from '../types'

interface PlanContextValue {
  plan: PlanState
  /** True when the plan differs from the last version loaded or saved. */
  dirty: boolean
  /** Apply a change to a copy of the plan. */
  update: (recipe: (draft: PlanState) => void) => void
  updateDay: (day: number, recipe: (draft: DayPlan) => void) => void
  /** Record that this exact plan object is what the database now holds. */
  markSaved: (saved: PlanState) => void
}

const PlanContext = createContext<PlanContextValue | null>(null)

export function PlanProvider({ initial, children }: { initial: PlanState; children: ReactNode }) {
  const [plan, setPlan] = useState(initial)
  const [saved, setSaved] = useState(initial)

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

  // Every edit makes a new plan object, so identity tells us whether anything changed
  // since the copy that was saved (edits made while a save is in flight stay unsaved).
  const dirty = plan !== saved

  const value = useMemo(
    () => ({ plan, dirty, update, updateDay, markSaved: setSaved }),
    [plan, dirty, update, updateDay],
  )
  return <PlanContext.Provider value={value}>{children}</PlanContext.Provider>
}

export function usePlan() {
  const ctx = useContext(PlanContext)
  if (!ctx) throw new Error('usePlan must be used inside PlanProvider')
  return ctx
}
