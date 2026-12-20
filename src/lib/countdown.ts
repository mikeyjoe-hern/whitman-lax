import type { DayPlan, PlanState } from '../types'
import { WEEKDAYS_SHORT, gameResult, opponentLabel, recordLabel, seasonRecord, weekdayIndex, type Record3 } from './week'
import { startMinutes, to12h } from './time'

export type GameStatus =
  | { kind: 'none' }
  | { kind: 'upcoming'; date: string; text: string; when: string }
  | { kind: 'score'; date: string; text: string }
  | { kind: 'over'; text: string }

const DAY_MS = 86_400_000

/** When the game starts, as a local time. */
function startOf(date: string, d: DayPlan): Date {
  const [y, m, dd] = date.split('-').map(Number)
  const mins = startMinutes(d)
  return new Date(y, m - 1, dd, Math.floor(mins / 60), mins % 60)
}

const midnight = (t: Date) => new Date(t.getFullYear(), t.getMonth(), t.getDate()).getTime()

/** "in 3h 12m", "in 45 min" */
function untilLabel(ms: number): string {
  const mins = Math.max(1, Math.round(ms / 60_000))
  if (mins < 60) return `in ${mins} min`
  const h = Math.floor(mins / 60)
  const m = mins % 60
  return m ? `in ${h}h ${m}m` : `in ${h}h`
}

/**
 * What the header says about games: the next one with a countdown, a reminder to
 * enter the score of one that has finished (within the last week), or the final
 * record once every game is played.
 */
export function gameStatus(plan: PlanState, now = new Date(), record?: Record3): GameStatus {
  const year = plan.season.start.slice(0, 4)
  const games = Object.entries(plan.days)
    .filter(([date, d]) => d.kind === 'game' && date.slice(0, 4) === year)
    .map(([date, d]) => ({ date, d, at: startOf(date, d) }))
    .sort((a, b) => a.at.getTime() - b.at.getTime())
  if (!games.length) return { kind: 'none' }

  // A game is assumed over two hours after it starts.
  const finished = games.filter((g) => now.getTime() >= g.at.getTime() + 2 * 3_600_000)
  const unscored = finished.filter((g) => !gameResult(g.d.game) && now.getTime() - g.at.getTime() < 7 * DAY_MS)
  if (unscored.length) {
    const g = unscored[unscored.length - 1]
    return { kind: 'score', date: g.date, text: `Enter the score ${opponentLabel(g.d.game)}` }
  }

  const next = games.find((g) => now.getTime() < g.at.getTime() + 2 * 3_600_000)
  if (!next) return { kind: 'over', text: `Season over · ${recordLabel(record ?? seasonRecord(plan, []))}` }

  const ms = next.at.getTime() - now.getTime()
  const days = Math.round((midnight(next.at) - midnight(now)) / DAY_MS)
  const time = to12h(startMinutes(next.d))
  const date = `${WEEKDAYS_SHORT[weekdayIndex(next.date)]} ${next.at.getMonth() + 1}/${next.at.getDate()}`
  const when =
    ms <= 0 ? 'Now' : days === 0 ? `Today ${time} · ${untilLabel(ms)}` : days === 1 ? `Tomorrow ${time}` : `${date} · in ${days} days`
  return { kind: 'upcoming', date: next.date, text: opponentLabel(next.d.game), when }
}
