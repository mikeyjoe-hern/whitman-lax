import { describe, expect, it } from 'vitest'
import { normalizePlan, serializePlan } from '../plan'

describe('normalizePlan', () => {
  it('fills in a well-formed plan from nothing', () => {
    const p = normalizePlan(null)
    expect(p.days).toHaveLength(3)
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
    const p = normalizePlan({ days: [{ drills: [{ id: 1, dur: 'abc', name: 'x' }, { id: 2, dur: 0, name: 'y' }] }] })
    expect(p.days[0].drills.map((d) => d.dur)).toEqual([10, 1])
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
