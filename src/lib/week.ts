import type { DayPlan, Game, PlanState } from '../types'
import { formatLongDate } from './time'

/** The first week of the plan: the 2027 season starts Monday, March 1. */
export const FIRST_WEEK = '2027-03-01'

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const
export const WEEKDAYS_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const

const pad = (n: number) => String(n).padStart(2, '0')
const iso = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`

function parse(isoDate: string): Date | null {
  const [y, m, d] = (isoDate ?? '').split('-').map(Number)
  if (!y || !m || !d) return null
  const date = new Date(y, m - 1, d)
  return Number.isNaN(date.getTime()) ? null : date
}

export const isIsoDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) && parse(v) !== null

/** Move an ISO date (yyyy-mm-dd) by whole days. Returns '' for a blank or bad date. */
export function shiftDate(isoDate: string, days: number): string {
  const date = parse(isoDate)
  if (!date) return ''
  date.setDate(date.getDate() + days)
  return iso(date)
}

/** The Monday on or before a date. */
export function mondayOf(isoDate: string): string {
  const date = parse(isoDate)
  if (!date) return ''
  const back = (date.getDay() + 6) % 7 // Monday 0 … Sunday 6
  return shiftDate(iso(date), -back)
}

export const todayIso = () => iso(new Date())

/** Index (0 = Monday) of today in the week starting `weekStart`, or -1. */
export function todayIndex(weekStart: string, today = todayIso()): number {
  for (let i = 0; i < 7; i++) if (shiftDate(weekStart, i) === today) return i
  return -1
}

/** "Mar 1 – 7, 2027", or "Mar 29 – Apr 4, 2027" across months. */
export function weekRangeLabel(weekStart: string): string {
  const a = parse(weekStart)
  const b = parse(shiftDate(weekStart, 6))
  if (!a || !b) return ''
  const mon = (d: Date) => d.toLocaleDateString('en-US', { month: 'short' })
  if (a.getFullYear() !== b.getFullYear())
    return `${mon(a)} ${a.getDate()}, ${a.getFullYear()} – ${mon(b)} ${b.getDate()}, ${b.getFullYear()}`
  const end = a.getMonth() === b.getMonth() ? `${b.getDate()}` : `${mon(b)} ${b.getDate()}`
  return `${mon(a)} ${a.getDate()} – ${end}, ${b.getFullYear()}`
}

export const emptyGame = (): Game => ({ opponent: '', homeAway: '', location: '', us: null, them: null, notes: '' })

/** A blank day of the given week. Sundays start as off. */
export function blankDay(weekStart: string, i: number): DayPlan {
  const date = shiftDate(weekStart, i)
  return {
    kind: i === 6 ? 'off' : 'practice',
    game: emptyGame(),
    drills: [],
    nextId: (i + 1) * 100,
    startAmPm: 'PM',
    startTime: '4:00',
    dateValue: date,
    dateDisplay: formatLongDate(date),
    coachNotes: '',
    overallNote: '',
    focusText: '',
    pquote: '',
  }
}

/** Put each day on its date in the week starting `weekStart` (a Monday). */
export function withWeek(plan: PlanState, weekStart: string): PlanState {
  return {
    ...plan,
    weekStart,
    days: plan.days.map((d, i) => {
      const date = shiftDate(weekStart, i)
      return { ...d, dateValue: date, dateDisplay: formatLongDate(date) }
    }),
  }
}

/**
 * Next week, starting from this week's plan: practices keep their drills, one-off
 * notes are cleared, and game days go back to practice days with the game cleared
 * (this week's games are kept in Past practices).
 */
export function moveToNextWeek(plan: PlanState): PlanState {
  const moved = withWeek(plan, shiftDate(plan.weekStart, 7))
  return {
    ...moved,
    days: moved.days.map((d) => ({
      ...d,
      overallNote: '',
      ...(d.kind === 'game' ? { kind: 'practice' as const, game: emptyGame(), coachNotes: '' } : {}),
    })),
  }
}

/** `target` with the practice content of `source`, keeping the target's own date and type. */
export function copyDayInto(target: DayPlan, source: DayPlan): DayPlan {
  let id = target.nextId
  return {
    ...source,
    kind: 'practice',
    game: target.game,
    drills: source.drills.map((dr) => ({ ...dr, id: id++ })),
    nextId: id,
    dateValue: target.dateValue,
    dateDisplay: target.dateDisplay,
  }
}

export type Result = 'W' | 'L' | 'T'

/** W, L or T once both scores are in. */
export function gameResult(g: Pick<Game, 'us' | 'them'>): Result | null {
  if (g.us === null || g.them === null) return null
  return g.us > g.them ? 'W' : g.us < g.them ? 'L' : 'T'
}

export interface Record3 {
  w: number
  l: number
  t: number
}

/**
 * Season record for the season (calendar year) of `weekStart`: every scored game,
 * from this week's plan and from past weeks. A date in this week always uses this
 * week's version, so a game changed or removed here isn't counted twice.
 */
export function seasonRecord(plan: PlanState, past: { date: string; day: DayPlan }[]): Record3 {
  const year = plan.weekStart.slice(0, 4)
  const games = new Map<string, Game>()
  for (const p of past) {
    if (p.date.slice(0, 4) === year && p.day.kind === 'game') games.set(p.date, p.day.game)
  }
  for (const d of plan.days) {
    games.delete(d.dateValue)
    if (d.kind === 'game' && d.dateValue.slice(0, 4) === year) games.set(d.dateValue, d.game)
  }
  const rec = { w: 0, l: 0, t: 0 }
  for (const g of games.values()) {
    const r = gameResult(g)
    if (r === 'W') rec.w++
    else if (r === 'L') rec.l++
    else if (r === 'T') rec.t++
  }
  return rec
}

export const recordLabel = (r: Record3) => (r.t ? `${r.w}–${r.l}–${r.t}` : `${r.w}–${r.l}`)

/** "vs. Churchill" at home, "at Churchill" away. */
export function opponentLabel(g: Game): string {
  const name = g.opponent.trim() || 'Opponent'
  return g.homeAway === 'away' ? `at ${name}` : `vs. ${name}`
}
