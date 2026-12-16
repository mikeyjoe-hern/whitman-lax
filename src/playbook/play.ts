// A play is a starting formation plus steps. Each step says where every piece ends
// up and, optionally, the bend points of the route it takes to get there from the
// step before. Pure functions only, so they're easy to test.

import type { ArrowPath, TokenType } from './types'

export type Pt = [number, number]

export interface Piece {
  id: string
  type: TokenType
  label: string
  customColor?: string
}

export interface Step {
  /** Where each piece is at the end of this step. */
  positions: Record<string, Pt>
  /** Bend points between the previous step's spot and this one (step 1 has none). */
  routes: Record<string, Pt[]>
  /** Notes drawn on this step (pass lines, "shot here"). */
  arrows: ArrowPath[]
  note: string
  /** The player who has the ball at the end of this step, if anyone. */
  ball?: string
}

export interface Play {
  name: string
  pieces: Piece[]
  steps: Step[]
}

const FORMATION: (Piece & { at: Pt })[] = [
  { id: 'g1', type: 'goalie', label: 'G', at: [168, 300] },
  { id: 'd1', type: 'defense', label: 'D', at: [290, 170] },
  { id: 'd2', type: 'defense', label: 'D', at: [290, 300] },
  { id: 'd3', type: 'defense', label: 'D', at: [290, 430] },
  { id: 'm1', type: 'midfield', label: 'M', at: [490, 200] },
  { id: 'm2', type: 'midfield', label: 'M', at: [490, 300] },
  { id: 'm3', type: 'midfield', label: 'M', at: [490, 400] },
  { id: 'a1', type: 'attack', label: 'A', at: [760, 200] },
  { id: 'a2', type: 'attack', label: 'A', at: [820, 300] },
  { id: 'a3', type: 'attack', label: 'A', at: [760, 400] },
]

export const emptyStep = (positions: Record<string, Pt>): Step => ({ positions: { ...positions }, routes: {}, arrows: [], note: '' })

export function defaultPlay(name = 'Untitled play'): Play {
  return {
    name,
    pieces: FORMATION.map(({ at: _at, ...p }) => p),
    steps: [emptyStep(Object.fromEntries(FORMATION.map((p) => [p.id, p.at])))],
  }
}

/** Default spots, for Reset. */
export const homeOf = (id: string): Pt | undefined => FORMATION.find((p) => p.id === id)?.at

const same = (a: Pt, b: Pt) => Math.abs(a[0] - b[0]) < 0.5 && Math.abs(a[1] - b[1]) < 0.5
const dist = (a: Pt, b: Pt) => Math.hypot(b[0] - a[0], b[1] - a[1])

/** The full route a piece takes during step `k` (k ≥ 1): previous spot, bends, new spot. */
export function routeOf(play: Play, k: number, id: string): Pt[] {
  const from = play.steps[k - 1]?.positions[id]
  const to = play.steps[k]?.positions[id]
  if (!from || !to) return []
  return [from, ...(play.steps[k].routes[id] ?? []), to]
}

/** True when the piece goes somewhere (or takes a detour) during step k. */
export function moves(play: Play, k: number, id: string): boolean {
  const r = routeOf(play, k, id)
  return r.length > 2 || (r.length === 2 && !same(r[0], r[1]))
}

/** The point a fraction `t` (0–1) of the way along a polyline, by distance. */
export function pointAlong(points: Pt[], t: number): Pt {
  if (points.length === 0) return [0, 0]
  if (points.length === 1 || t <= 0) return points[0]
  const lengths = points.slice(1).map((p, i) => dist(points[i], p))
  const total = lengths.reduce((a, b) => a + b, 0)
  if (total === 0 || t >= 1) return points[points.length - 1]
  let left = t * total
  for (let i = 0; i < lengths.length; i++) {
    if (left <= lengths[i]) {
      const f = lengths[i] ? left / lengths[i] : 0
      const [a, b] = [points[i], points[i + 1]]
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]
    }
    left -= lengths[i]
  }
  return points[points.length - 1]
}

/** Gentle start and stop, so players accelerate and settle like people do. */
export const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2)

/**
 * Where every piece is at `playhead`: a whole number is a step; 1.5 is halfway
 * along the routes from step 2 to step 3 (steps are 0-based here).
 */
export function positionsAt(play: Play, playhead: number): Record<string, Pt> {
  const last = play.steps.length - 1
  const h = Math.max(0, Math.min(last, playhead))
  const k = Math.floor(h)
  const f = h - k
  if (f === 0 || k >= last) return play.steps[Math.round(h)].positions
  const t = ease(f)
  const out: Record<string, Pt> = {}
  for (const p of play.pieces) {
    const r = routeOf(play, k + 1, p.id)
    out[p.id] = r.length ? pointAlong(r, t) : play.steps[k].positions[p.id]
  }
  return out
}

// ── Editing ──────────────────────────────────────────────────────────────────

const mapStep = (play: Play, k: number, fn: (s: Step) => Step): Play => ({
  ...play,
  steps: play.steps.map((s, i) => (i === k ? fn(s) : s)),
})

/**
 * Move a piece in step k. Later steps where it was simply standing in the same
 * spot (no route of its own) move with it, so fixing step 1 doesn't strand it.
 */
export function movePiece(play: Play, k: number, id: string, to: Pt): Play {
  const was = play.steps[k].positions[id]
  let following = !!was
  return {
    ...play,
    steps: play.steps.map((s, i) => {
      if (i < k) return s
      if (i === k) return { ...s, positions: { ...s.positions, [id]: to } }
      // Follow along only while it was just standing there, with no route of its own.
      if (following && !s.routes[id]?.length && same(s.positions[id], was)) {
        return { ...s, positions: { ...s.positions, [id]: to } }
      }
      following = false
      return s
    }),
  }
}

/** Put a bend point on a piece's route in step k, at the segment nearest `at`. */
export function addBend(play: Play, k: number, id: string, at: Pt): Play {
  const r = routeOf(play, k, id)
  if (r.length < 2) return play
  let best = 0
  let bestD = Infinity
  for (let i = 0; i < r.length - 1; i++) {
    const d = distToSegment(at, r[i], r[i + 1])
    if (d < bestD) [best, bestD] = [i, d]
  }
  const bends = [...(play.steps[k].routes[id] ?? [])]
  bends.splice(best, 0, at) // segment i sits between bends i-1 and i
  return mapStep(play, k, (s) => ({ ...s, routes: { ...s.routes, [id]: bends } }))
}

export function moveBend(play: Play, k: number, id: string, index: number, to: Pt): Play {
  const bends = [...(play.steps[k].routes[id] ?? [])]
  if (!bends[index]) return play
  bends[index] = to
  return mapStep(play, k, (s) => ({ ...s, routes: { ...s.routes, [id]: bends } }))
}

export function removeBend(play: Play, k: number, id: string, index: number): Play {
  const bends = (play.steps[k].routes[id] ?? []).filter((_, i) => i !== index)
  return mapStep(play, k, (s) => {
    const routes = { ...s.routes }
    if (bends.length) routes[id] = bends
    else delete routes[id]
    return { ...s, routes }
  })
}

/** A new step right after step k, starting where step k ends. */
export function insertStep(play: Play, k: number): Play {
  const steps = [...play.steps]
  const next = emptyStep(play.steps[k].positions)
  if (play.steps[k].ball) next.ball = play.steps[k].ball // keeps the ball until passed
  steps.splice(k + 1, 0, next)
  return { ...play, steps }
}

export function deleteStep(play: Play, k: number): Play {
  if (play.steps.length <= 1) return play
  return { ...play, steps: play.steps.filter((_, i) => i !== k) }
}

export function setNote(play: Play, k: number, note: string): Play {
  return mapStep(play, k, (s) => ({ ...s, note }))
}

export function addArrow(play: Play, k: number, arrow: ArrowPath): Play {
  return mapStep(play, k, (s) => ({ ...s, arrows: [...s.arrows, arrow] }))
}

export function clearArrows(play: Play, k: number): Play {
  return mapStep(play, k, (s) => ({ ...s, arrows: [] }))
}

/** A new piece stands at `at` in every step. */
export function addPiece(play: Play, piece: Piece, at: Pt): Play {
  return {
    ...play,
    pieces: [...play.pieces, piece],
    steps: play.steps.map((s) => ({ ...s, positions: { ...s.positions, [piece.id]: at } })),
  }
}

export function removePiece(play: Play, id: string): Play {
  return {
    ...play,
    pieces: play.pieces.filter((p) => p.id !== id),
    steps: play.steps.map((s) => {
      const positions = { ...s.positions }
      const routes = { ...s.routes }
      delete positions[id]
      delete routes[id]
      const { ball, ...rest } = s
      return ball && ball !== id ? { ...rest, ball, positions, routes } : { ...rest, positions, routes }
    }),
  }
}

/**
 * Give the ball to a player in step k (or take it away with null). Later steps
 * that still had it where step k did follow along, like a moved piece does.
 */
export function giveBall(play: Play, k: number, id: string | null): Play {
  const was = play.steps[k].ball
  let following = true
  return {
    ...play,
    steps: play.steps.map((s, i) => {
      if (i < k) return s
      if (i > k && !(following && s.ball === was)) {
        following = false
        return s
      }
      const { ball: _old, ...rest } = s
      return id ? { ...rest, ball: id } : rest
    }),
  }
}

export function recolorPiece(play: Play, id: string, color: string): Play {
  return { ...play, pieces: play.pieces.map((p) => (p.id === id ? { ...p, customColor: color } : p)) }
}

/** Step k back to where the previous step ended (or the default formation for step 1). */
export function resetStep(play: Play, k: number): Play {
  const base = k === 0 ? null : play.steps[k - 1].positions
  return mapStep(play, k, (s) => ({
    ...s,
    routes: {},
    arrows: [],
    positions: Object.fromEntries(play.pieces.map((p) => [p.id, (base ? base[p.id] : homeOf(p.id)) ?? s.positions[p.id]])),
  }))
}

function distToSegment(p: Pt, a: Pt, b: Pt): number {
  const [dx, dy] = [b[0] - a[0], b[1] - a[1]]
  const len2 = dx * dx + dy * dy
  const t = len2 ? Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / len2)) : 0
  return dist(p, [a[0] + t * dx, a[1] + t * dy])
}

/** Reads a stored play, filling gaps so a damaged save still opens. */
export function normalizePlay(raw: unknown): Play {
  const r = (raw ?? {}) as Partial<Play>
  const base = defaultPlay()
  const pieces = Array.isArray(r.pieces) && r.pieces.length ? r.pieces : base.pieces
  const steps = Array.isArray(r.steps) && r.steps.length ? r.steps : base.steps
  return {
    name: typeof r.name === 'string' && r.name.trim() ? r.name : base.name,
    pieces,
    steps: steps.map((s) => ({
      positions: s.positions ?? {},
      routes: s.routes ?? {},
      arrows: Array.isArray(s.arrows) ? s.arrows : [],
      note: typeof s.note === 'string' ? s.note : '',
      ...(typeof s.ball === 'string' && pieces.some((p) => p.id === s.ball) ? { ball: s.ball } : {}),
    })),
  }
}
