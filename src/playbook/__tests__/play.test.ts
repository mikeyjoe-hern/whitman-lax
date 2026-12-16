import { describe, expect, it } from 'vitest'
import {
  addBend, addPiece, defaultPlay, giveBall, deleteStep, insertStep, moveBend, movePiece, moves,
  normalizePlay, pointAlong, positionsAt, removeBend, removePiece, resetStep, routeOf,
} from '../play'

describe('pointAlong', () => {
  it('walks a bent route by distance', () => {
    const route: [number, number][] = [[0, 0], [100, 0], [100, 100]]
    expect(pointAlong(route, 0)).toEqual([0, 0])
    expect(pointAlong(route, 0.5)).toEqual([100, 0])
    expect(pointAlong(route, 0.75)).toEqual([100, 50])
    expect(pointAlong(route, 1)).toEqual([100, 100])
  })
})

describe('steps and routes', () => {
  const two = () => movePiece(insertStep(defaultPlay(), 0), 1, 'a1', [700, 300])

  it('a new step starts where the last one ended', () => {
    const p = insertStep(defaultPlay(), 0)
    expect(p.steps).toHaveLength(2)
    expect(p.steps[1].positions).toEqual(p.steps[0].positions)
    expect(moves(p, 1, 'a1')).toBe(false)
  })

  it('moving a piece in a step gives it a straight route from the step before', () => {
    const p = two()
    expect(routeOf(p, 1, 'a1')).toEqual([[760, 200], [700, 300]])
    expect(moves(p, 1, 'a1')).toBe(true)
  })

  it('animates along the route between steps', () => {
    const p = two()
    expect(positionsAt(p, 0).a1).toEqual([760, 200])
    expect(positionsAt(p, 1).a1).toEqual([700, 300])
    expect(positionsAt(p, 0.5).a1).toEqual([730, 250]) // eased halfway is still halfway
    expect(positionsAt(p, 0.5).m1).toEqual([490, 200]) // pieces that don't move stay put
  })

  it('bend points shape the route and can be moved and removed', () => {
    let p = addBend(two(), 1, 'a1', [760, 300])
    expect(routeOf(p, 1, 'a1')).toEqual([[760, 200], [760, 300], [700, 300]])
    p = addBend(p, 1, 'a1', [730, 300]) // lands on the second leg, after the first bend
    expect(p.steps[1].routes.a1).toEqual([[760, 300], [730, 300]])
    p = moveBend(p, 1, 'a1', 0, [770, 310])
    expect(p.steps[1].routes.a1[0]).toEqual([770, 310])
    p = removeBend(removeBend(p, 1, 'a1', 0), 1, 'a1', 0)
    expect(p.steps[1].routes.a1).toBeUndefined()
  })

  it('moving a piece earlier carries it forward while it was standing still', () => {
    let p = insertStep(insertStep(defaultPlay(), 0), 1) // 3 steps, nobody moves
    p = movePiece(p, 2, 'a2', [900, 300]) // a2 runs in step 3
    p = movePiece(p, 0, 'm1', [500, 150]) // fix m1's start
    expect(p.steps[1].positions.m1).toEqual([500, 150])
    expect(p.steps[2].positions.m1).toEqual([500, 150])
    p = movePiece(p, 0, 'a2', [830, 310]) // a2 follows in step 2, but keeps its own run in step 3
    expect(p.steps[1].positions.a2).toEqual([830, 310])
    expect(p.steps[2].positions.a2).toEqual([900, 300])
  })

  it('deleting a step joins the routes around it; the last step stays', () => {
    const p = deleteStep(two(), 1)
    expect(p.steps).toHaveLength(1)
    expect(deleteStep(p, 0).steps).toHaveLength(1)
  })

  it('new pieces stand in every step; removed ones leave every step', () => {
    let p = addPiece(two(), { id: 'x', type: 'ball', label: '' }, [550, 300])
    expect(p.steps.every((s) => s.positions.x)).toBe(true)
    p = removePiece(p, 'a1')
    expect(p.steps.some((s) => 'a1' in s.positions || 'a1' in s.routes)).toBe(false)
  })

  it('reset puts a step back where the previous one ended', () => {
    const p = resetStep(two(), 1)
    expect(p.steps[1].positions.a1).toEqual([760, 200])
  })

  it('reads damaged saves without crashing', () => {
    expect(normalizePlay(null).steps).toHaveLength(1)
    expect(normalizePlay({ name: 'Zone', steps: [{ positions: {} }] }).steps[0].routes).toEqual({})
  })
})

describe('the ball', () => {
  it('a new step keeps the ball with whoever had it', () => {
    const p = insertStep(giveBall(defaultPlay(), 0, 'a2'), 0)
    expect(p.steps[1].ball).toBe('a2')
  })

  it('a pass in a later step leaves earlier steps alone', () => {
    let p = insertStep(insertStep(giveBall(defaultPlay(), 0, 'a2'), 0), 1)
    p = giveBall(p, 1, 'a1')
    expect(p.steps.map((s) => s.ball)).toEqual(['a2', 'a1', 'a1'])
  })

  it('changing the start carries forward until the next pass', () => {
    let p = insertStep(insertStep(giveBall(defaultPlay(), 0, 'a2'), 0), 1)
    p = giveBall(p, 2, 'a3') // pass in step 2
    p = giveBall(p, 0, 'm1') // start with a middie instead
    expect(p.steps.map((s) => s.ball)).toEqual(['m1', 'm1', 'a3'])
  })

  it('taking it away clears it, and removing the carrier drops it', () => {
    let p = insertStep(giveBall(defaultPlay(), 0, 'a2'), 0)
    expect(giveBall(p, 0, null).steps.map((s) => s.ball)).toEqual([undefined, undefined])
    p = removePiece(p, 'a2')
    expect(p.steps.every((s) => s.ball === undefined)).toBe(true)
  })

  it('a saved play keeps the ball only if that player exists', () => {
    const ok = normalizePlay({ ...defaultPlay(), steps: [{ ...defaultPlay().steps[0], ball: 'a1' }] })
    const bad = normalizePlay({ ...defaultPlay(), steps: [{ ...defaultPlay().steps[0], ball: 'nobody' }] })
    expect(ok.steps[0].ball).toBe('a1')
    expect(bad.steps[0].ball).toBeUndefined()
  })
})
