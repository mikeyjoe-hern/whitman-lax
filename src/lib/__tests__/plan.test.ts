import { describe, expect, it } from 'vitest'
import { normalizePlan, serializePlan } from '../plan'
import { storedWeek } from './fixtures'

describe('normalizePlan', () => {
  it('fills in a well-formed plan from nothing: the week of March 1, 2027, Sunday off', () => {
    const p = normalizePlan(null)
    expect(p.weekStart).toBe('2027-03-01')
    expect(p.days).toHaveLength(7)
    expect(p.days.map((d) => d.dateValue)).toEqual(['2027-03-01', '2027-03-02', '2027-03-03', '2027-03-04', '2027-03-05', '2027-03-06', '2027-03-07'])
    expect(p.days[0].dateDisplay).toBe('Monday, March 1, 2027')
    expect(p.days.map((d) => d.kind)).toEqual(['practice', 'practice', 'practice', 'practice', 'practice', 'practice', 'off'])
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
    expect(p.days[0].drills.map((d) => d.dur)).toEqual([10, 1])
  })

  it('starts old three-day saves (May 2026) on the 2027 week, keeping the roster and library', () => {
    const p = normalizePlan({
      days: [{ dateValue: '2026-05-06', drills: [{ id: 1, dur: 10, name: 'Warm Up' }] }, {}, {}],
      depthData: { ATTACK: { cls: 'a', players: ['Sam'] } },
      drillLibrary: [{ lid: 1, name: 'Star', dur: 8 }],
    })
    expect(p.weekStart).toBe('2027-03-01')
    expect(p.days.every((d) => d.drills.length === 0)).toBe(true)
    expect(p.depthData.ATTACK.players[0].name).toBe('Sam')
    expect(p.drillLibrary).toHaveLength(1)
  })

  it('keeps a saved week, snaps its start to Monday, and dates each day from it', () => {
    const p = normalizePlan(storedWeek([{ kind: 'game', game: { opponent: 'Churchill', us: '12', them: 8, homeAway: 'home' } }], { weekStart: '2027-03-10' }))
    expect(p.weekStart).toBe('2027-03-08')
    expect(p.days[0].dateValue).toBe('2027-03-08')
    expect(p.days[0].kind).toBe('game')
    expect(p.days[0].game).toMatchObject({ opponent: 'Churchill', us: 12, them: 8, homeAway: 'home' })
  })

  it('repairs bad game data', () => {
    const p = normalizePlan(storedWeek([{ kind: 'scrimmage', game: { us: -3, them: 'x', homeAway: 'neutral' } }]))
    expect(p.days[0].kind).toBe('practice')
    expect(p.days[0].game).toMatchObject({ us: null, them: null, homeAway: '' })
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
})
