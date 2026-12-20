import type { AmPm, DayKind, DayPlan, Game, PlanState, Player } from '../types'
import { formatLongDate } from './time'
import { emptyGame, isIsoDate, mondayOf, normalizeSeason, shiftDate, weekdayIndex } from './week'

let keySeq = 0
export const newKey = () => `p${++keySeq}`

// The database stores the plan as jsonb, which doesn't keep object key order,
// so position groups are put back in field order here.
const GROUP_ORDER = ['ATTACK', 'MIDFIELD', 'DEFENSE — CD', 'DEFENSE — DM', 'DEFENSE — LSM', 'GOALIE', 'FACE-OFF']

function sortGroups<T>(entries: [string, T][]): [string, T][] {
  const rank = (g: string) => {
    const i = GROUP_ORDER.indexOf(g)
    return i < 0 ? GROUP_ORDER.length : i
  }
  return [...entries].sort(([a], [b]) => rank(a) - rank(b))
}

const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback)
const num = (v: unknown, fallback: number) => (typeof v === 'number' && Number.isFinite(v) ? v : fallback)

const score = (v: unknown): number | null => {
  const n = typeof v === 'string' && v.trim() !== '' ? Number(v) : v
  return typeof n === 'number' && Number.isFinite(n) && n >= 0 ? Math.round(n) : null
}

function normalizeGame(raw: unknown): Game {
  if (!raw || typeof raw !== 'object') return emptyGame()
  const g = raw as Record<string, unknown>
  return {
    opponent: str(g.opponent),
    homeAway: g.homeAway === 'home' || g.homeAway === 'away' ? g.homeAway : '',
    location: str(g.location),
    us: score(g.us),
    them: score(g.them),
    notes: str(g.notes),
  }
}

const KINDS: DayKind[] = ['practice', 'game', 'off']

function normalizeDay(raw: Record<string, unknown> | undefined, index: number): DayPlan {
  const r = raw ?? {}
  const drills = Array.isArray(r.drills) ? r.drills : []
  return {
    kind: KINDS.includes(r.kind as DayKind) ? (r.kind as DayKind) : 'practice',
    game: normalizeGame(r.game),
    drills: drills.map((d: Record<string, unknown>, i: number) => ({
      id: num(d.id, index * 100 + i + 1),
      dur: Math.max(1, Math.round(num(Number(d.dur), 10))),
      name: str(d.name),
      notes: str(d.notes),
    })),
    nextId: num(r.nextId, (index + 1) * 100),
    // Practices are in the afternoon unless a plan says otherwise.
    startAmPm: (r.startAmPm === 'AM' ? 'AM' : 'PM') as AmPm,
    startTime: str(r.startTime, '4:00'),
    dateValue: str(r.dateValue),
    dateDisplay: str(r.dateDisplay),
    coachNotes: str(r.coachNotes),
    overallNote: str(r.overallNote),
    focusText: str(r.focusText),
    pquote: str(r.pquote),
  }
}

/** One day on its own (past practices are stored a day at a time). */
export const normalizeDayPlan = (raw: unknown): DayPlan => normalizeDay(raw as Record<string, unknown>, 0)

/** A day put on its date: the date it's stored under always wins. */
function onDate(raw: unknown, date: string): DayPlan {
  return { ...normalizeDay(raw as Record<string, unknown>, weekdayIndex(date)), dateValue: date, dateDisplay: formatLongDate(date) }
}

/** Days keyed by date, in date order. */
function sortedDays(days: Record<string, DayPlan>): Record<string, DayPlan> {
  return Object.fromEntries(Object.entries(days).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)))
}

/** Turn whatever is stored into a well-formed PlanState (handles older saves). */
export function normalizePlan(raw: unknown): PlanState {
  const r = (raw ?? {}) as Record<string, unknown>
  const days: Record<string, DayPlan> = {}
  if (r.days && typeof r.days === 'object' && !Array.isArray(r.days)) {
    // The season plan: one entry per planned date.
    for (const [date, d] of Object.entries(r.days as Record<string, unknown>)) {
      if (isIsoDate(date)) days[date] = onDate(d, date)
    }
  } else if (Array.isArray(r.days) && r.days.length === 7 && isIsoDate(r.weekStart)) {
    // December 2026: one Monday–Sunday week. Each day moves to its date.
    const monday = mondayOf(r.weekStart)
    r.days.forEach((d, i) => {
      const date = shiftDate(monday, i)
      days[date] = onDate(d, date)
    })
  }
  // Older saves had three numbered days (May 2026); those are kept in Past practices,
  // and the plan starts the season fresh.

  const depthData: PlanState['depthData'] = {}
  const rawDepth = (r.depthData ?? {}) as Record<string, { cls?: unknown; players?: unknown[] }>
  for (const [group, g] of sortGroups(Object.entries(rawDepth))) {
    if (group === 'INJURED') continue // legacy group, removed in March
    depthData[group] = {
      cls: str(g?.cls, 'def'),
      players: (Array.isArray(g?.players) ? g.players : []).map((p): Player => {
        if (typeof p === 'string') return { name: p, injured: false, key: newKey() }
        const o = (p ?? {}) as Record<string, unknown>
        return { name: str(o.name), injured: o.injured === true, ...(o.starter === true && { starter: true }), key: newKey() }
      }),
    }
  }

  const lib = Array.isArray(r.drillLibrary) ? r.drillLibrary : []
  const drillLibrary = lib.map((d: Record<string, unknown>, i: number) => ({
    lid: num(d.lid, i + 1),
    name: str(d.name),
    dur: Math.max(1, num(Number(d.dur), 10)),
    type: str(d.type, 'Other'),
  }))
  const maxLid = drillLibrary.reduce((m, d) => Math.max(m, d.lid), 0)

  return {
    season: normalizeSeason(r.season),
    days: sortedDays(days),
    depthData,
    drillLibrary,
    nextLid: Math.max(num(r.nextLid, 1), maxLid + 1),
  }
}

/** The document to save: same shape as before, without client-only keys. */
export function serializePlan(plan: PlanState): PlanState {
  const depthData: PlanState['depthData'] = {}
  for (const [group, g] of Object.entries(plan.depthData)) {
    depthData[group] = { cls: g.cls, players: g.players.map(({ name, injured, starter }) => ({ name, injured, ...(starter && { starter: true }) })) }
  }
  return { ...plan, days: sortedDays(plan.days), depthData }
}
