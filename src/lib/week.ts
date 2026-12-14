import type { DayPlan, PlanState } from '../types'
import { formatLongDate } from './time'

/** Move an ISO date (yyyy-mm-dd) by whole days. Returns '' for a blank or bad date. */
export function shiftDate(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number)
  if (!y || !m || !d) return ''
  const date = new Date(y, m - 1, d + days)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

/**
 * Every day a week later, drills kept, so next week starts from this week's plan.
 * The one-off overall note is cleared; days without a date are left alone.
 */
export function moveToNextWeek(plan: PlanState): PlanState {
  return {
    ...plan,
    days: plan.days.map((d) => {
      const next = shiftDate(d.dateValue, 7)
      if (!next) return d
      return { ...d, dateValue: next, dateDisplay: formatLongDate(next), overallNote: '' }
    }),
  }
}

/** `target` with the practice content of `source`, keeping the target's own date. */
export function copyDayInto(target: DayPlan, source: DayPlan): DayPlan {
  let id = target.nextId
  return {
    ...source,
    drills: source.drills.map((dr) => ({ ...dr, id: id++ })),
    nextId: id,
    dateValue: target.dateValue,
    dateDisplay: target.dateDisplay,
  }
}
