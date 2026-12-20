import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react'
import type { DayPlan, PlanState } from '../types'
import { blankDay, clampWeek, openingWeek, shiftDate, weekOf } from '../lib/week'

interface PlanContextValue {
  plan: PlanState
  /** Apply a change to a copy of the plan. */
  update: (recipe: (draft: PlanState) => void) => void
  /** Swap in a whole plan (merges, restores, conflict choices). */
  replace: (next: PlanState | ((prev: PlanState) => PlanState)) => void
  /** Monday of the week on screen. Each coach moves through the season on their own. */
  weekStart: string
  setWeekStart: (weekStart: string) => void
  /** Monday through Sunday of the week on screen. */
  week: DayPlan[]
  /** The date of a day (0 = Monday) in the week on screen. */
  dateOf: (day: number) => string
  /** Change a day (0 = Monday) of the week on screen; a blank day is planned on first edit. */
  updateDay: (day: number, recipe: (draft: DayPlan) => void) => void
}

const PlanContext = createContext<PlanContextValue | null>(null)

export function PlanProvider({ initial, children }: { initial: PlanState; children: ReactNode }) {
  const [plan, setPlan] = useState(initial)
  const [chosenWeek, setWeekStart] = useState(() => openingWeek(initial.season))
  // Always a week of the season, also right after the season dates change.
  const weekStart = clampWeek(plan.season, chosenWeek)

  // Every edit makes a new plan object, so identity tells the saver whether anything changed.
  const update = useCallback((recipe: (draft: PlanState) => void) => {
    setPlan((prev) => {
      const next = structuredClone(prev)
      recipe(next)
      return next
    })
  }, [])

  const dateOf = useCallback((day: number) => shiftDate(weekStart, day), [weekStart])

  const updateDay = useCallback(
    (day: number, recipe: (draft: DayPlan) => void) => {
      const date = shiftDate(weekStart, day)
      update((p) => {
        const d = p.days[date] ?? blankDay(date)
        recipe(d)
        p.days[date] = d
      })
    },
    [update, weekStart],
  )

  const week = useMemo(() => weekOf(plan, weekStart), [plan, weekStart])

  const value = useMemo(
    () => ({ plan, update, replace: setPlan, weekStart, setWeekStart, week, dateOf, updateDay }),
    [plan, update, weekStart, setWeekStart, week, dateOf, updateDay],
  )
  return <PlanContext.Provider value={value}>{children}</PlanContext.Provider>
}

export function usePlan() {
  const ctx = useContext(PlanContext)
  if (!ctx) throw new Error('usePlan must be used inside PlanProvider')
  return ctx
}
