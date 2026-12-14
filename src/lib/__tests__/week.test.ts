import { describe, expect, it } from 'vitest'
import { copyDayInto, moveToNextWeek, shiftDate } from '../week'
import { normalizeDayPlan, normalizePlan } from '../plan'

describe('shiftDate', () => {
  it('moves across months and years', () => {
    expect(shiftDate('2026-12-28', 7)).toBe('2027-01-04')
    expect(shiftDate('2026-02-25', 7)).toBe('2026-03-04')
  })
  it('leaves blank dates blank', () => {
    expect(shiftDate('', 7)).toBe('')
  })
})

describe('moveToNextWeek', () => {
  it('moves dated days a week ahead, keeps drills, clears the one-off note', () => {
    const plan = normalizePlan({
      days: [
        { dateValue: '2026-05-06', overallNote: 'Beckett leaves at 4:45', drills: [{ id: 1, dur: 10, name: 'Warm Up', notes: '' }] },
        { dateValue: '', drills: [] },
      ],
    })
    const next = moveToNextWeek(plan)
    expect(next.days[0].dateValue).toBe('2026-05-13')
    expect(next.days[0].dateDisplay).toBe('Wednesday, May 13, 2026')
    expect(next.days[0].overallNote).toBe('')
    expect(next.days[0].drills.map((d) => d.name)).toEqual(['Warm Up'])
    expect(next.days[1].dateValue).toBe('')
    expect(plan.days[0].dateValue).toBe('2026-05-06') // the original is untouched
  })
})

describe('copyDayInto', () => {
  it('copies the practice but keeps the target date and gives drills fresh ids', () => {
    const target = normalizeDayPlan({ dateValue: '2026-05-13', nextId: 50, drills: [] })
    const source = normalizeDayPlan({
      dateValue: '2026-05-06',
      focusText: 'Ground balls',
      drills: [
        { id: 1, dur: 10, name: 'A', notes: '' },
        { id: 2, dur: 15, name: 'B', notes: '' },
      ],
    })
    const out = copyDayInto(target, source)
    expect(out.dateValue).toBe('2026-05-13')
    expect(out.focusText).toBe('Ground balls')
    expect(out.drills.map((d) => d.id)).toEqual([50, 51])
    expect(out.nextId).toBe(52)
  })
})
