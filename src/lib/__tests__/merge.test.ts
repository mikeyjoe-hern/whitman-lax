import { describe, expect, it } from 'vitest'
import { normalizePlan } from '../plan'
import { mergePlans, samePlan, takeSections } from '../merge'
import type { PlanState } from '../../types'
import { storedWeek } from './fixtures'

const base = () =>
  normalizePlan(
    storedWeek(
      [
        { drills: [{ id: 1, dur: 10, name: 'Warm Up' }], coachNotes: 'a' },
        { drills: [{ id: 1, dur: 10, name: 'Warm Up' }], coachNotes: 'b' },
        { drills: [], coachNotes: 'c' },
      ],
      {
        depthData: { ATTACK: { cls: 'a', players: [{ name: 'Sam', injured: false }] } },
        drillLibrary: [{ lid: 1, name: 'Star', dur: 8, type: 'Passing' }],
        nextLid: 2,
      },
    ),
  )

const edit = (p: PlanState, recipe: (d: PlanState) => void) => {
  const next = structuredClone(p)
  recipe(next)
  return next
}

describe('mergePlans', () => {
  it('combines changes to different sections without asking', () => {
    const b = base()
    const mine = edit(b, (p) => void (p.days[0].coachNotes = 'mine'))
    const theirs = edit(normalizePlan(b), (p) => {
      p.days[1].coachNotes = 'theirs'
      p.depthData.ATTACK.players.push({ name: 'Lee', injured: false })
    })
    const r = mergePlans(b, mine, theirs)
    expect(r.conflicts).toEqual([])
    expect(r.merged).toEqual(['day:1', 'depth'])
    expect(r.plan.days[0].coachNotes).toBe('mine')
    expect(r.plan.days[1].coachNotes).toBe('theirs')
    expect(r.plan.depthData.ATTACK.players.map((x) => x.name)).toEqual(['Sam', 'Lee'])
  })

  it('reports a conflict when both changed the same section, keeping mine for now', () => {
    const b = base()
    const mine = edit(b, (p) => void (p.days[2].coachNotes = 'mine'))
    const theirs = edit(b, (p) => {
      p.days[2].coachNotes = 'theirs'
      p.drillLibrary.push({ lid: 2, name: 'New', dur: 5, type: 'Other' })
      p.nextLid = 3
    })
    const r = mergePlans(b, mine, theirs)
    expect(r.conflicts).toEqual(['day:2'])
    expect(r.merged).toEqual(['library'])
    expect(r.plan.days[2].coachNotes).toBe('mine')
    expect(r.plan.drillLibrary).toHaveLength(2)
    expect(r.plan.nextLid).toBe(3)
  })

  it('treats identical edits on both sides as no conflict', () => {
    const b = base()
    const mine = edit(b, (p) => void (p.days[0].drills[0].dur = 15))
    const theirs = edit(b, (p) => void (p.days[0].drills[0].dur = 15))
    expect(mergePlans(b, mine, theirs).conflicts).toEqual([])
  })

  it('ignores player keys when comparing', () => {
    const b = base()
    expect(samePlan(b, normalizePlan(JSON.parse(JSON.stringify(b))))).toBe(true)
    expect(mergePlans(b, b, normalizePlan(JSON.parse(JSON.stringify(b)))).merged).toEqual([])
  })

  it('"use theirs" takes just the conflicting sections', () => {
    const b = base()
    const mine = edit(b, (p) => {
      p.days[0].coachNotes = 'mine 0'
      p.days[1].coachNotes = 'mine 1'
    })
    const theirs = edit(b, (p) => void (p.days[0].coachNotes = 'theirs 0'))
    const out = takeSections(mine, theirs, ['day:0'])
    expect(out.days[0].coachNotes).toBe('theirs 0')
    expect(out.days[1].coachNotes).toBe('mine 1')
  })
})
