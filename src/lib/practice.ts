import type { DayPlan } from '../types'
import { startMinutes } from './time'

export type PracticePhase = 'before' | 'during' | 'after'

export interface PracticeNow {
  phase: PracticePhase
  /** The drill running now (during), the first drill (before), or -1 (after / no drills). */
  index: number
  /** Seconds left in the current drill, or until practice starts. */
  secondsLeft: number
  /** Length of the current drill in seconds. */
  drillSeconds: number
  /** Scheduled start and end of the current drill, in seconds after midnight. */
  startsAt: number
  endsAt: number
  /** Seconds since practice started (0 before, total after). */
  elapsed: number
  total: number
}

export const secondsOfDay = (d: Date) => d.getHours() * 3600 + d.getMinutes() * 60 + d.getSeconds()

/**
 * Where the schedule stands at `t` seconds after midnight. `extra[i]` is time (in
 * seconds) added to drill i while practice is running.
 */
export function practiceAt(day: DayPlan, t: number, extra: readonly number[] = []): PracticeNow {
  const start = startMinutes(day) * 60
  const lengths = day.drills.map((d, i) => Math.max(0, (Number(d.dur) || 0) * 60 + (extra[i] ?? 0)))
  const total = lengths.reduce((a, b) => a + b, 0)
  const since = t - start
  const base = { total, drillSeconds: 0, startsAt: start, endsAt: start }

  if (!lengths.length || since >= total) {
    return { ...base, phase: 'after', index: -1, secondsLeft: 0, elapsed: total }
  }
  if (since < 0) {
    return { ...base, phase: 'before', index: 0, secondsLeft: -since, elapsed: 0, drillSeconds: lengths[0], endsAt: start + lengths[0] }
  }
  let cursor = 0
  for (let i = 0; i < lengths.length; i++) {
    if (since < cursor + lengths[i]) {
      return {
        phase: 'during',
        index: i,
        secondsLeft: cursor + lengths[i] - since,
        drillSeconds: lengths[i],
        startsAt: start + cursor,
        endsAt: start + cursor + lengths[i],
        elapsed: since,
        total,
      }
    }
    cursor += lengths[i]
  }
  return { ...base, phase: 'after', index: -1, secondsLeft: 0, elapsed: total }
}

/** "4:05" or "1:02:05" for a number of seconds. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.round(seconds))
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sec = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${sec}` : `${m}:${sec}`
}

export function isToday(iso: string, now = new Date()): boolean {
  const [y, m, d] = iso.split('-').map(Number)
  return y === now.getFullYear() && m === now.getMonth() + 1 && d === now.getDate()
}
