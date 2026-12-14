import { describe, expect, it } from 'vitest'
import {
  copyDayInto,
  gameResult,
  mondayOf,
  moveToNextWeek,
  opponentLabel,
  recordLabel,
  seasonRecord,
  shiftDate,
  todayIndex,
  weekRangeLabel,
} from '../week'
import { normalizeDayPlan, normalizePlan } from '../plan'
import { storedWeek } from './fixtures'

describe('dates', () => {
  it('moves across months and years', () => {
    expect(shiftDate('2026-12-28', 7)).toBe('2027-01-04')
    expect(shiftDate('2026-02-25', 7)).toBe('2026-03-04')
  })
  it('leaves blank dates blank', () => {
    expect(shiftDate('', 7)).toBe('')
  })
  it('finds the Monday of any day', () => {
    expect(mondayOf('2027-03-01')).toBe('2027-03-01')
    expect(mondayOf('2027-03-07')).toBe('2027-03-01') // Sunday belongs to the week before it
    expect(mondayOf('2027-03-03')).toBe('2027-03-01')
  })
  it('labels the week', () => {
    expect(weekRangeLabel('2027-03-01')).toBe('Mar 1 – 7, 2027')
    expect(weekRangeLabel('2027-03-29')).toBe('Mar 29 – Apr 4, 2027')
    expect(weekRangeLabel('2027-12-27')).toBe('Dec 27, 2027 – Jan 2, 2028')
  })
  it('finds today in the week', () => {
    expect(todayIndex('2027-03-01', '2027-03-03')).toBe(2)
    expect(todayIndex('2027-03-01', '2027-03-08')).toBe(-1)
  })
})

describe('moveToNextWeek', () => {
  const plan = normalizePlan(
    storedWeek([
      { overallNote: 'Beckett leaves at 4:45', drills: [{ id: 1, dur: 10, name: 'Warm Up', notes: '' }] },
      { kind: 'game', game: { opponent: 'Churchill', us: 12, them: 8 }, coachNotes: 'Bus at 5' },
      {},
      {},
      {},
      {},
      { kind: 'off' },
    ]),
  )
  const next = moveToNextWeek(plan)

  it('moves the week ahead and redates every day', () => {
    expect(next.weekStart).toBe('2027-03-08')
    expect(next.days[0].dateValue).toBe('2027-03-08')
    expect(next.days[0].dateDisplay).toBe('Monday, March 8, 2027')
    expect(next.days[6].dateValue).toBe('2027-03-14')
  })
  it('keeps practices, clears the one-off note', () => {
    expect(next.days[0].drills.map((d) => d.name)).toEqual(['Warm Up'])
    expect(next.days[0].overallNote).toBe('')
  })
  it('turns game days back into practice days with the game cleared', () => {
    expect(next.days[1].kind).toBe('practice')
    expect(next.days[1].game).toMatchObject({ opponent: '', us: null, them: null })
    expect(next.days[6].kind).toBe('off') // Sunday stays off
  })
  it('leaves the original alone', () => {
    expect(plan.weekStart).toBe('2027-03-01')
    expect(plan.days[1].game.opponent).toBe('Churchill')
  })
})

describe('copyDayInto', () => {
  it('copies the practice but keeps the target date and gives drills fresh ids', () => {
    const target = normalizeDayPlan({ dateValue: '2027-03-09', nextId: 50, drills: [] })
    const source = normalizeDayPlan({
      dateValue: '2026-05-06',
      focusText: 'Ground balls',
      drills: [
        { id: 1, dur: 10, name: 'A', notes: '' },
        { id: 2, dur: 15, name: 'B', notes: '' },
      ],
    })
    const out = copyDayInto(target, source)
    expect(out.dateValue).toBe('2027-03-09')
    expect(out.kind).toBe('practice')
    expect(out.focusText).toBe('Ground balls')
    expect(out.drills.map((d) => d.id)).toEqual([50, 51])
    expect(out.nextId).toBe(52)
  })
})

describe('games', () => {
  it('scores W, L, T only once both scores are in', () => {
    expect(gameResult({ us: 12, them: 8 })).toBe('W')
    expect(gameResult({ us: 5, them: 9 })).toBe('L')
    expect(gameResult({ us: 7, them: 7 })).toBe('T')
    expect(gameResult({ us: 0, them: 0 })).toBe('T')
    expect(gameResult({ us: 12, them: null })).toBeNull()
  })

  it('labels home and away', () => {
    const g = normalizeDayPlan({ game: { opponent: 'Churchill', homeAway: 'away' } }).game
    expect(opponentLabel(g)).toBe('at Churchill')
    expect(opponentLabel({ ...g, homeAway: 'home' })).toBe('vs. Churchill')
  })

  it('counts the season from this week and past weeks, this week winning for its own dates', () => {
    const plan = normalizePlan(
      storedWeek(
        [
          { kind: 'game', game: { opponent: 'B-CC', us: 10, them: 4 } }, // Mar 8: W
          {},
          { kind: 'game', game: { opponent: 'Wootton', us: 6, them: 6 } }, // Mar 10: T
        ],
        { weekStart: '2027-03-08' },
      ),
    )
    const game = (date: string, us: number | null, them: number | null) => ({
      date,
      day: normalizeDayPlan({ kind: 'game', dateValue: date, game: { opponent: 'X', us, them } }),
    })
    const past = [
      game('2027-03-02', 12, 8), // W
      game('2027-03-04', 3, 9), // L
      game('2027-03-06', null, null), // not played yet: not counted
      game('2027-03-08', 1, 20), // old version of this week's Monday: replaced by this week's W
      game('2027-03-09', 15, 2), // this week's Tuesday is a practice now: not counted
      game('2026-05-01', 9, 1), // last season: not counted
    ]
    const r = seasonRecord(plan, past)
    expect(r).toEqual({ w: 2, l: 1, t: 1 })
    expect(recordLabel(r)).toBe('2–1–1')
    expect(recordLabel({ w: 5, l: 2, t: 0 })).toBe('5–2')
  })
})
