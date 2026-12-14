import type { AmPm, DayKind, DayPlan, Game, PlanState, Player } from '../types'
import { FIRST_WEEK, blankDay, emptyGame, isIsoDate, mondayOf, withWeek } from './week'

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

/** Turn whatever is stored into a well-formed PlanState (handles older saves). */
export function normalizePlan(raw: unknown): PlanState {
  const r = (raw ?? {}) as Record<string, unknown>
  const rawDays = Array.isArray(r.days) ? r.days : []
  // A week plan: Monday–Sunday, each day on its date. Older saves had three numbered days
  // (May 2026); those are kept in Past practices, and the plan starts the 2027 season fresh.
  const isWeek = isIsoDate(r.weekStart) && rawDays.length === 7
  const weekStart = isWeek ? mondayOf(r.weekStart as string) : FIRST_WEEK
  const days = Array.from({ length: 7 }, (_, i) => (isWeek ? normalizeDay(rawDays[i], i) : blankDay(weekStart, i)))

  const depthData: PlanState['depthData'] = {}
  const rawDepth = (r.depthData ?? {}) as Record<string, { cls?: unknown; players?: unknown[] }>
  for (const [group, g] of sortGroups(Object.entries(rawDepth))) {
    if (group === 'INJURED') continue // legacy group, removed in March
    depthData[group] = {
      cls: str(g?.cls, 'def'),
      players: (Array.isArray(g?.players) ? g.players : []).map((p): Player => {
        if (typeof p === 'string') return { name: p, injured: false, key: newKey() }
        const o = (p ?? {}) as Record<string, unknown>
        return { name: str(o.name), injured: o.injured === true, key: newKey() }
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

  return withWeek({ weekStart, days, depthData, drillLibrary, nextLid: Math.max(num(r.nextLid, 1), maxLid + 1) }, weekStart)
}

/** The document to save: same shape as before, without client-only keys. */
export function serializePlan(plan: PlanState): PlanState {
  const depthData: PlanState['depthData'] = {}
  for (const [group, g] of Object.entries(plan.depthData)) {
    depthData[group] = { cls: g.cls, players: g.players.map(({ name, injured }) => ({ name, injured })) }
  }
  return { ...plan, depthData }
}
