import type { DayPlan, Game, PlanState, Season } from '../types'
import { formatLongDate } from './time'

/** The 2027 season: Monday, March 1 to Saturday, May 15. Coaches can change it. */
export const DEFAULT_SEASON: Season = { start: '2027-03-01', end: '2027-05-15' }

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

/** "Mar 1 – 7, 2027", or "Mar 29 – Apr 4, 2027" across months. Without the year when `year` is false. */
export function weekRangeLabel(weekStart: string, year = true): string {
  const a = parse(weekStart)
  const b = parse(shiftDate(weekStart, 6))
  if (!a || !b) return ''
  const mon = (d: Date) => d.toLocaleDateString('en-US', { month: 'short' })
  if (a.getFullYear() !== b.getFullYear())
    return `${mon(a)} ${a.getDate()}, ${a.getFullYear()} – ${mon(b)} ${b.getDate()}, ${b.getFullYear()}`
  const end = a.getMonth() === b.getMonth() ? `${b.getDate()}` : `${mon(b)} ${b.getDate()}`
  return `${mon(a)} ${a.getDate()} – ${end}${year ? `, ${b.getFullYear()}` : ''}`
}

/** 0 = Monday … 6 = Sunday. */
export function weekdayIndex(isoDate: string): number {
  const date = parse(isoDate)
  return date ? (date.getDay() + 6) % 7 : 0
}

/** "Tuesday 3/2" */
export function dayLabel(isoDate: string): string {
  const [, m, d] = isoDate.split('-').map(Number)
  return `${WEEKDAYS[weekdayIndex(isoDate)]} ${m}/${d}`
}

/** "Mar 1" */
export function shortDate(isoDate: string): string {
  const date = parse(isoDate)
  return date ? date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : ''
}

/** A season with both dates valid and in order, or the default. */
export function normalizeSeason(raw: unknown): Season {
  const r = (raw ?? {}) as Record<string, unknown>
  if (isIsoDate(r.start) && isIsoDate(r.end) && r.start <= r.end) return { start: r.start, end: r.end }
  return { ...DEFAULT_SEASON }
}

/** The Monday of every week that has a day in the season, first to last. */
export function seasonWeeks(season: Season): string[] {
  const first = mondayOf(season.start)
  const last = mondayOf(season.end)
  const out: string[] = []
  for (let w = first; w && w <= last && out.length < 60; w = shiftDate(w, 7)) out.push(w)
  return out
}

/** The nearest season week to `weekStart`. */
export function clampWeek(season: Season, weekStart: string): string {
  const weeks = seasonWeeks(season)
  if (!weeks.length) return mondayOf(season.start)
  if (weekStart < weeks[0]) return weeks[0]
  if (weekStart > weeks[weeks.length - 1]) return weeks[weeks.length - 1]
  return mondayOf(weekStart)
}

/** Week to open on: this week during the season, otherwise the nearest end of it. */
export const openingWeek = (season: Season, today = todayIso()) => clampWeek(season, mondayOf(today))

export const emptyGame = (): Game => ({ opponent: '', homeAway: '', location: '', us: null, them: null, notes: '' })

/** A day nobody has planned yet. Sundays start as off. */
export function blankDay(date: string): DayPlan {
  const i = weekdayIndex(date)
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

/** The plan for a date: what's been planned, or a blank day. */
export const dayOn = (plan: PlanState, date: string): DayPlan => plan.days[date] ?? blankDay(date)

/** Monday through Sunday of the week starting `weekStart`. */
export const weekOf = (plan: PlanState, weekStart: string): DayPlan[] =>
  Array.from({ length: 7 }, (_, i) => dayOn(plan, shiftDate(weekStart, i)))

/** True when a day has something worth copying: drills, or it's an off day. */
const hasPractice = (d: DayPlan) => (d.kind === 'practice' && d.drills.length > 0) || d.kind === 'off'

export interface WeekSummary {
  practices: number
  games: number
  off: number
}

/** How many practices (with drills), games and off days a week holds. */
export function summarizeWeek(days: DayPlan[]): WeekSummary {
  return {
    practices: days.filter((d) => d.kind === 'practice' && d.drills.length > 0).length,
    games: days.filter((d) => d.kind === 'game').length,
    off: days.filter((d) => d.kind === 'off').length,
  }
}

/**
 * Copy the week starting `from` into the week starting `to`, Monday to Monday.
 * Practices (with drills) and off days are copied; games are fixed by the schedule,
 * so a game day on either side is left alone, and an empty day never wipes one
 * that has drills. Returns the new plan and how many days changed.
 */
export function copyWeekInto(plan: PlanState, from: string, to: string): { plan: PlanState; changed: number } {
  const days = { ...plan.days }
  let changed = 0
  for (let i = 0; i < 7; i++) {
    const src = dayOn(plan, shiftDate(from, i))
    const date = shiftDate(to, i)
    const tgt = dayOn(plan, date)
    if (tgt.kind === 'game' || src.kind === 'game' || !hasPractice(src)) continue
    const next: DayPlan = src.kind === 'off' ? { ...tgt, kind: 'off', coachNotes: src.coachNotes } : copyDayInto(tgt, src)
    if (JSON.stringify(next) === JSON.stringify(tgt)) continue // e.g. an off Sunday onto an off Sunday
    days[date] = next
    changed++
  }
  return { plan: { ...plan, days }, changed }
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
 * Season record for the season's year: every scored game in the plan, plus any kept
 * in Past practices for a date the plan doesn't have. A date in the plan always uses
 * the plan's version, so a game changed or removed there isn't counted twice.
 */
export function seasonRecord(plan: PlanState, past: { date: string; day: DayPlan }[]): Record3 {
  const year = plan.season.start.slice(0, 4)
  const games = new Map<string, Game>()
  for (const p of past) {
    if (p.date.slice(0, 4) === year && p.day.kind === 'game' && !plan.days[p.date]) games.set(p.date, p.day.game)
  }
  for (const [date, d] of Object.entries(plan.days)) {
    if (d.kind === 'game' && date.slice(0, 4) === year) games.set(date, d.game)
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
