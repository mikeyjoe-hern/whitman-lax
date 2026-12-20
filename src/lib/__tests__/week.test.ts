import { describe, expect, it } from 'vitest'
import {
  clampWeek,
  copyDayInto,
  copyWeekInto,
  dayOn,
  gameResult,
  mondayOf,
  openingWeek,
  opponentLabel,
  recordLabel,
  seasonRecord,
  seasonWeeks,
  shiftDate,
  todayIndex,
  weekOf,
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
    expect(weekRangeLabel('2027-03-29', false)).toBe('Mar 29 – Apr 4')
  })
  it('finds today in the week', () => {
    expect(todayIndex('2027-03-01', '2027-03-03')).toBe(2)
    expect(todayIndex('2027-03-01', '2027-03-08')).toBe(-1)
  })
})

describe('season weeks', () => {
  const season = { start: '2027-03-01', end: '2027-05-15' }

  it('lists every week with a season day, Monday first', () => {
    const weeks = seasonWeeks(season)
    expect(weeks[0]).toBe('2027-03-01')
    expect(weeks[weeks.length - 1]).toBe('2027-05-10') // Saturday May 15 is in the week of May 10
    expect(weeks).toHaveLength(11)
    expect(seasonWeeks({ start: '2027-03-03', end: '2027-03-04' })).toEqual(['2027-03-01'])
  })

  it('keeps the week on screen inside the season', () => {
    expect(clampWeek(season, '2026-12-14')).toBe('2027-03-01')
    expect(clampWeek(season, '2027-08-02')).toBe('2027-05-10')
    expect(clampWeek(season, '2027-04-14')).toBe('2027-04-12') // snaps to Monday
  })

  it('opens on this week during the season, otherwise the nearest end', () => {
    expect(openingWeek(season, '2027-04-14')).toBe('2027-04-12')
    expect(openingWeek(season, '2026-12-20')).toBe('2027-03-01')
    expect(openingWeek(season, '2027-06-01')).toBe('2027-05-10')
  })

  it('gives a blank day for any date nobody has planned, Sundays off', () => {
    const plan = normalizePlan({})
    const week = weekOf(plan, '2027-04-12')
    expect(week.map((d) => d.dateValue)).toEqual(['2027-04-12', '2027-04-13', '2027-04-14', '2027-04-15', '2027-04-16', '2027-04-17', '2027-04-18'])
    expect(week.map((d) => d.kind)).toEqual(['practice', 'practice', 'practice', 'practice', 'practice', 'practice', 'off'])
    expect(week[0].dateDisplay).toBe('Monday, April 12, 2027')
    expect(plan.days).toEqual({}) // looking doesn't plan anything
  })
})

describe('copyWeekInto', () => {
  const drill = (name: string) => ({ id: 1, dur: 10, name, notes: '' })
  const plan = normalizePlan({
    days: {
      // Week of Mar 1: the source
      '2027-03-01': { drills: [drill('Warm Up')], focusText: 'GBs' },
      '2027-03-02': { kind: 'game', game: { opponent: 'B-CC' } },
      '2027-03-03': { drills: [drill('Clears')] },
      '2027-03-06': { kind: 'off', coachNotes: 'Rest' },
      // Week of Mar 8: the target
      '2027-03-09': { drills: [drill('Old')] },
      '2027-03-10': { kind: 'game', game: { opponent: 'Churchill' } },
      '2027-03-11': { drills: [drill('Keep me')] },
    },
  })
  const { plan: out, changed } = copyWeekInto(plan, '2027-03-01', '2027-03-08')

  it('copies practices onto the same weekday, on the new date', () => {
    const mon = dayOn(out, '2027-03-08')
    expect(mon.drills.map((d) => d.name)).toEqual(['Warm Up'])
    expect(mon.focusText).toBe('GBs')
    expect(mon.dateValue).toBe('2027-03-08')
  })
  it('leaves games alone on both sides', () => {
    expect(dayOn(out, '2027-03-09').drills.map((d) => d.name)).toEqual(['Old']) // source Tuesday was a game
    expect(dayOn(out, '2027-03-10').kind).toBe('game') // target Wednesday is a game
    expect(dayOn(out, '2027-03-10').game.opponent).toBe('Churchill')
  })
  it('never wipes a day with an empty one, and copies off days', () => {
    expect(dayOn(out, '2027-03-11').drills.map((d) => d.name)).toEqual(['Keep me'])
    expect(dayOn(out, '2027-03-13').kind).toBe('off')
    expect(dayOn(out, '2027-03-13').coachNotes).toBe('Rest')
  })
  it('counts the days it changed and leaves the source alone', () => {
    expect(changed).toBe(2) // Mon and Sat; the off Sunday was already off
    expect(out.days['2027-03-14']).toBeUndefined()
    expect(dayOn(out, '2027-03-01').drills.map((d) => d.name)).toEqual(['Warm Up'])
    expect(plan.days['2027-03-08']).toBeUndefined()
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

  it('counts the season from the plan and past practices, the plan winning for its own dates', () => {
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
    plan.days['2026-04-10'] = normalizeDayPlan({ kind: 'game', game: { opponent: 'Old', us: 9, them: 1 } }) // last season: not counted
    const game = (date: string, us: number | null, them: number | null) => ({
      date,
      day: normalizeDayPlan({ kind: 'game', dateValue: date, game: { opponent: 'X', us, them } }),
    })
    const past = [
      game('2027-03-02', 12, 8), // W
      game('2027-03-04', 3, 9), // L
      game('2027-03-06', null, null), // not played yet: not counted
      game('2027-03-08', 1, 20), // old version of a planned Monday: the plan's W counts instead
      game('2027-03-09', 15, 2), // that Tuesday is a practice in the plan now: not counted
      game('2026-05-01', 9, 1), // last season: not counted
    ]
    const r = seasonRecord(plan, past)
    expect(r).toEqual({ w: 2, l: 1, t: 1 })
    expect(recordLabel(r)).toBe('2–1–1')
    expect(recordLabel({ w: 5, l: 2, t: 0 })).toBe('5–2')
  })
})
