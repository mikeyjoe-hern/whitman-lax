import type { AmPm, DayPlan, PlanState, Player } from '../types'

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

function normalizeDay(raw: Record<string, unknown> | undefined, index: number): DayPlan {
  const r = raw ?? {}
  const drills = Array.isArray(r.drills) ? r.drills : []
  return {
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
  const days = [0, 1, 2].map((i) => normalizeDay(rawDays[i], i))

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

  return { days, depthData, drillLibrary, nextLid: Math.max(num(r.nextLid, 1), maxLid + 1) }
}

/** The document to save: same shape as before, without client-only keys. */
export function serializePlan(plan: PlanState): PlanState {
  const depthData: PlanState['depthData'] = {}
  for (const [group, g] of Object.entries(plan.depthData)) {
    depthData[group] = { cls: g.cls, players: g.players.map(({ name, injured }) => ({ name, injured })) }
  }
  return { ...plan, depthData }
}
