import { describe, expect, it } from 'vitest'
import { clock, isToday, practiceAt } from '../practice'
import { normalizeDayPlan } from '../plan'

// 4:00 PM practice: 10, 20, 5 minute drills (ends 4:35 PM).
const day = normalizeDayPlan({
  startTime: '4:00',
  startAmPm: 'PM',
  drills: [
    { id: 1, dur: 10, name: 'Warm Up', notes: '' },
    { id: 2, dur: 20, name: '6v6', notes: '' },
    { id: 3, dur: 5, name: 'Sprints', notes: '' },
  ],
})
const at = (h: number, m: number, s = 0) => h * 3600 + m * 60 + s

describe('practiceAt', () => {
  it('counts down to the start before practice', () => {
    const p = practiceAt(day, at(15, 58, 30))
    expect(p.phase).toBe('before')
    expect(p.index).toBe(0)
    expect(p.secondsLeft).toBe(90)
  })

  it('finds the drill running now and the time left in it', () => {
    const p = practiceAt(day, at(16, 12))
    expect(p.phase).toBe('during')
    expect(p.index).toBe(1)
    expect(p.secondsLeft).toBe(18 * 60)
    expect(p.startsAt).toBe(at(16, 10))
    expect(p.endsAt).toBe(at(16, 30))
  })

  it('moves to the next drill exactly when one ends', () => {
    expect(practiceAt(day, at(16, 10)).index).toBe(1)
    expect(practiceAt(day, at(16, 9, 59)).index).toBe(0)
  })

  it('is over after the last drill', () => {
    expect(practiceAt(day, at(16, 35)).phase).toBe('after')
  })

  it('adds extra time to a drill without going back to the one before', () => {
    // 30 seconds into drill 2, two extra minutes on drill 2.
    const p = practiceAt(day, at(16, 10, 30), [0, 120])
    expect(p.index).toBe(1)
    expect(p.secondsLeft).toBe(21 * 60 + 30)
    expect(practiceAt(day, at(16, 31), [0, 120]).index).toBe(1)
    expect(practiceAt(day, at(16, 32), [0, 120]).index).toBe(2)
  })

  it('handles a day with no drills', () => {
    expect(practiceAt({ ...day, drills: [] }, at(16, 0)).phase).toBe('after')
  })
})

describe('clock', () => {
  it('formats minutes and hours', () => {
    expect(clock(65)).toBe('1:05')
    expect(clock(3725)).toBe('1:02:05')
    expect(clock(-3)).toBe('0:00')
  })
})

describe('isToday', () => {
  it('compares a plan date with today', () => {
    const now = new Date(2026, 11, 13, 16)
    expect(isToday('2026-12-13', now)).toBe(true)
    expect(isToday('2026-12-14', now)).toBe(false)
    expect(isToday('', now)).toBe(false)
  })
})
