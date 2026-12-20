import { describe, expect, it } from 'vitest'
import { applyImport, importChange, parseIcs } from '../ics'
import { normalizePlan } from '../plan'

// Shaped like the school schedule site's export (times in UTC, commas escaped).
const ICS = [
  'BEGIN:VCALENDAR',
  'VERSION:2.0',
  'BEGIN:VEVENT',
  'DTSTART:20270412T231500Z',
  'DURATION:PT2H0M0S',
  'SUMMARY:Boys Varsity Lacrosse vs. Winston Churchill High School',
  'STATUS:CONFIRMED',
  'LOCATION:Walt Whitman High School\\, 7100 WHITTIER Blvd\\, BETHESDA\\, MD 20817',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTART:20270322T231500Z',
  'SUMMARY:Boys Varsity Lacrosse vs. Richard Montgomery High ',
  ' School',
  'LOCATION:Walt Whitman High School',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTART:20270506T213000Z',
  'SUMMARY:Boys Varsity Lacrosse @ Poolesville High School',
  'LOCATION:Poolesville HS\\, 17501 W Willard Rd\\, Poolesville\\, MD 20837',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTART:20270310T000000Z', // before daylight saving time: 7:00 PM on Mar 9
  'SUMMARY:Boys Varsity Lacrosse @ Thomas S Wootton High School',
  'END:VEVENT',
  'BEGIN:VEVENT',
  'DTSTART:20270415T231500Z',
  'SUMMARY:Boys Varsity Lacrosse vs. Rained Out',
  'STATUS:CANCELLED',
  'END:VEVENT',
  'END:VCALENDAR',
].join('\r\n')

describe('parseIcs', () => {
  const games = parseIcs(ICS)

  it('reads every game in date order, skipping cancelled ones', () => {
    expect(games.map((g) => g.date)).toEqual(['2027-03-09', '2027-03-22', '2027-04-12', '2027-05-06'])
  })
  it('turns UTC times into Eastern time, with daylight saving', () => {
    expect(games.map((g) => `${g.startTime} ${g.startAmPm}`)).toEqual(['7:00 PM', '7:15 PM', '7:15 PM', '5:30 PM'])
  })
  it('reads the opponent and home or away from the title', () => {
    expect(games[1]).toMatchObject({ opponent: 'Richard Montgomery', homeAway: 'home' }) // folded line joined
    expect(games[2]).toMatchObject({ opponent: 'Winston Churchill', homeAway: 'home' })
    expect(games[3]).toMatchObject({ opponent: 'Poolesville', homeAway: 'away' })
    expect(games[0]).toMatchObject({ opponent: 'Thomas S Wootton', homeAway: 'away', location: '' })
  })
  it('unescapes the location', () => {
    expect(games[2].location).toBe('Walt Whitman High School, 7100 WHITTIER Blvd, BETHESDA, MD 20817')
  })
  it('finds nothing in a file that isn’t a calendar', () => {
    expect(parseIcs('hello')).toEqual([])
  })
})

describe('applyImport', () => {
  const games = parseIcs(ICS)

  it('makes each date a game day with the time and details', () => {
    const out = applyImport(normalizePlan({}), games)
    const d = out.days['2027-04-12']
    expect(d.kind).toBe('game')
    expect(d.dateDisplay).toBe('Monday, April 12, 2027')
    expect(`${d.startTime} ${d.startAmPm}`).toBe('7:15 PM')
    expect(d.game).toMatchObject({ opponent: 'Winston Churchill', homeAway: 'home', us: null, them: null })
  })

  it('importing again updates details but keeps scores and notes', () => {
    const plan = normalizePlan({
      days: {
        '2027-04-12': { kind: 'game', startTime: '4:00', game: { opponent: 'Churchill', us: 12, them: 8, notes: 'Great D' } },
      },
    })
    expect(importChange(plan, games[2])).toBe('update')
    const out = applyImport(plan, games)
    expect(out.days['2027-04-12'].startTime).toBe('7:15')
    expect(out.days['2027-04-12'].game).toMatchObject({ opponent: 'Winston Churchill', us: 12, them: 8, notes: 'Great D' })
    expect(importChange(out, games[2])).toBe('same')
  })

  it('flags a planned practice, and keeps its drills under the game', () => {
    const plan = normalizePlan({ days: { '2027-03-22': { drills: [{ id: 1, dur: 10, name: 'Warm Up' }] } } })
    expect(importChange(plan, games[1])).toBe('over-practice')
    expect(importChange(plan, games[2])).toBe('new')
    const out = applyImport(plan, games)
    expect(out.days['2027-03-22'].kind).toBe('game')
    expect(out.days['2027-03-22'].drills).toHaveLength(1)
  })
})
