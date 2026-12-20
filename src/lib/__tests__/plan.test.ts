import { describe, expect, it } from 'vitest'
import { normalizePlan, serializePlan } from '../plan'
import { storedWeek } from './fixtures'

describe('normalizePlan', () => {
  it('fills in a well-formed plan from nothing: the 2027 season, nothing planned', () => {
    const p = normalizePlan(null)
    expect(p.season).toEqual({ start: '2027-03-01', end: '2027-05-15' })
    expect(p.days).toEqual({})
    expect(p.depthData).toEqual({})
    expect(p.drillLibrary).toEqual([])
  })

  it('puts position groups back in field order (the database scrambles key order)', () => {
    const p = normalizePlan({
      depthData: {
        GOALIE: { cls: 'g', players: [] },
        ATTACK: { cls: 'a', players: [] },
        'FACE-OFF': { cls: 'f', players: [] },
        MIDFIELD: { cls: 'm', players: [] },
      },
    })
    expect(Object.keys(p.depthData)).toEqual(['ATTACK', 'MIDFIELD', 'GOALIE', 'FACE-OFF'])
  })

  it('upgrades old saves: string players and the INJURED group', () => {
    const p = normalizePlan({ depthData: { ATTACK: { cls: 'a', players: ['Sam'] }, INJURED: { cls: 'i', players: ['X'] } } })
    expect(p.depthData.INJURED).toBeUndefined()
    expect(p.depthData.ATTACK.players[0]).toMatchObject({ name: 'Sam', injured: false })
  })

  it('repairs bad numbers', () => {
    const p = normalizePlan(storedWeek([{ drills: [{ id: 1, dur: 'abc', name: 'x' }, { id: 2, dur: 0, name: 'y' }] }]))
    expect(p.days['2027-03-01'].drills.map((d) => d.dur)).toEqual([10, 1])
  })

  it('starts old three-day saves (May 2026) on an empty season, keeping the roster and library', () => {
    const p = normalizePlan({
      days: [{ dateValue: '2026-05-06', drills: [{ id: 1, dur: 10, name: 'Warm Up' }] }, {}, {}],
      depthData: { ATTACK: { cls: 'a', players: ['Sam'] } },
      drillLibrary: [{ lid: 1, name: 'Star', dur: 8 }],
    })
    expect(p.days).toEqual({})
    expect(p.depthData.ATTACK.players[0].name).toBe('Sam')
    expect(p.drillLibrary).toHaveLength(1)
  })

  it('upgrades a saved week (Dec 2026): each day moves to its date, starting from that Monday', () => {
    const p = normalizePlan(storedWeek([{ kind: 'game', game: { opponent: 'Churchill', us: '12', them: 8, homeAway: 'home' } }], { weekStart: '2027-03-10' }))
    expect(Object.keys(p.days)).toEqual(['2027-03-08', '2027-03-09', '2027-03-10', '2027-03-11', '2027-03-12', '2027-03-13', '2027-03-14'])
    const mon = p.days['2027-03-08']
    expect(mon.dateValue).toBe('2027-03-08')
    expect(mon.dateDisplay).toBe('Monday, March 8, 2027')
    expect(mon.kind).toBe('game')
    expect(mon.game).toMatchObject({ opponent: 'Churchill', us: 12, them: 8, homeAway: 'home' })
    expect(p.season).toEqual({ start: '2027-03-01', end: '2027-05-15' })
  })

  it('keeps days stored by date, puts each on its own date, and skips bad dates', () => {
    const p = normalizePlan({
      season: { start: '2027-02-22', end: '2027-05-29' },
      days: {
        '2027-04-12': { kind: 'game', dateValue: '1999-01-01', game: { opponent: 'Churchill' } },
        '2027-03-02': { drills: [{ id: 1, dur: 10, name: 'Warm Up' }] },
        nope: { drills: [] },
      },
    })
    expect(Object.keys(p.days)).toEqual(['2027-03-02', '2027-04-12'])
    expect(p.days['2027-04-12'].dateValue).toBe('2027-04-12')
    expect(p.days['2027-04-12'].dateDisplay).toBe('Monday, April 12, 2027')
    expect(p.season).toEqual({ start: '2027-02-22', end: '2027-05-29' })
  })

  it('falls back to the default season when its dates are bad or backwards', () => {
    expect(normalizePlan({ season: { start: '2027-05-01', end: '2027-03-01' } }).season.start).toBe('2027-03-01')
    expect(normalizePlan({ season: { start: 'soon' } }).season.end).toBe('2027-05-15')
  })

  it('repairs bad game data', () => {
    const p = normalizePlan(storedWeek([{ kind: 'scrimmage', game: { us: -3, them: 'x', homeAway: 'neutral' } }]))
    expect(p.days['2027-03-01'].kind).toBe('practice')
    expect(p.days['2027-03-01'].game).toMatchObject({ us: null, them: null, homeAway: '' })
  })

  it('keeps nextLid above every library id', () => {
    const p = normalizePlan({ drillLibrary: [{ lid: 40, name: 'a' }], nextLid: 3 })
    expect(p.nextLid).toBe(41)
  })
})

describe('serializePlan', () => {
  it('drops client-only player keys and survives a round trip', () => {
    const p = normalizePlan({ depthData: { ATTACK: { cls: 'a', players: [{ name: 'Sam', injured: true }] } } })
    const s = serializePlan(p)
    expect(s.depthData.ATTACK.players[0]).toEqual({ name: 'Sam', injured: true })
    expect(serializePlan(normalizePlan(JSON.parse(JSON.stringify(s))))).toEqual(s)
  })

  it('saves days in date order with the season', () => {
    const p = normalizePlan({ days: { '2027-03-09': {}, '2027-03-02': {} } })
    p.days['2027-03-01'] = { ...p.days['2027-03-02'], dateValue: '2027-03-01' }
    const s = serializePlan(p)
    expect(Object.keys(s.days)).toEqual(['2027-03-01', '2027-03-02', '2027-03-09'])
    expect(s.season).toEqual({ start: '2027-03-01', end: '2027-05-15' })
    expect('weekStart' in s).toBe(false)
  })
})

describe('starters', () => {
  it('keeps the starter mark, and only saves it when set', () => {
    const p = normalizePlan({
      depthData: { ATTACK: { cls: 'a', players: [{ name: 'Sam', injured: false, starter: true }, { name: 'Lee', injured: true }] } },
    })
    expect(p.depthData.ATTACK.players[0].starter).toBe(true)
    expect(p.depthData.ATTACK.players[1].starter).toBeUndefined()
    const s = serializePlan(p)
    expect(s.depthData.ATTACK.players).toEqual([
      { name: 'Sam', injured: false, starter: true },
      { name: 'Lee', injured: true },
    ])
  })
})
