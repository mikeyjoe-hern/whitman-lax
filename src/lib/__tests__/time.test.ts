import { describe, expect, it } from 'vitest'
import { drillSlots, durationLabel, parseStartInput, startMinutes, to12h, totalMinutes } from '../time'
import type { DayPlan } from '../../types'
import { emptyGame } from '../week'

const day = (startTime: string, startAmPm: 'AM' | 'PM', durs: number[]): DayPlan => ({
  kind: 'practice',
  game: emptyGame(),
  drills: durs.map((dur, i) => ({ id: i + 1, dur, name: `D${i}`, notes: '' })),
  nextId: 100,
  startAmPm,
  startTime,
  dateValue: '',
  dateDisplay: '',
  coachNotes: '',
  overallNote: '',
  focusText: '',
  pquote: '',
})

describe('parseStartInput', () => {
  it.each([
    ['4', { time: '4:00', ampm: undefined }],
    ['4:30', { time: '4:30', ampm: undefined }],
    ['430', { time: '4:30', ampm: undefined }],
    ['4:30pm', { time: '4:30', ampm: 'PM' }],
    ['4:30 p.m.', { time: '4:30', ampm: 'PM' }],
    ['9a', { time: '9:00', ampm: 'AM' }],
    ['16:30', { time: '4:30', ampm: 'PM' }],
    ['0:15', { time: '12:15', ampm: 'AM' }],
  ])('reads %s', (input, expected) => {
    expect(parseStartInput(input)).toEqual(expected)
  })

  it.each(['25:99', '4:75', 'abc', '', '16:30am', '0pm'])('rejects %s', (input) => {
    expect(parseStartInput(input)).toBeNull()
  })
})

describe('start and slot times', () => {
  it('handles noon and midnight', () => {
    expect(startMinutes(day('12:00', 'PM', []))).toBe(720)
    expect(startMinutes(day('12:00', 'AM', []))).toBe(0)
  })

  it('lays drills end to end', () => {
    const slots = drillSlots(day('4:00', 'PM', [10, 15, 5]))
    expect(slots).toEqual([
      { start: '4:00 PM', end: '4:10 PM' },
      { start: '4:10 PM', end: '4:25 PM' },
      { start: '4:25 PM', end: '4:30 PM' },
    ])
  })

  it('wraps past midnight to AM', () => {
    expect(to12h(23 * 60 + 30 + 120)).toBe('1:30 AM')
  })

  it('totals and labels durations', () => {
    const d = day('4:00', 'PM', [60, 59])
    expect(totalMinutes(d)).toBe(119)
    expect(durationLabel(119)).toBe('1h 59m')
    expect(durationLabel(60)).toBe('1h')
    expect(durationLabel(45)).toBe('45 min')
  })
})
