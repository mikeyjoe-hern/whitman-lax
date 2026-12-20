import { describe, expect, it } from 'vitest'
import { gameStatus } from '../countdown'
import { normalizePlan } from '../plan'

const game = (opponent: string, startTime = '7:15', extra = {}) => ({ kind: 'game', startTime, startAmPm: 'PM', game: { opponent, homeAway: 'home', ...extra } })

const plan = normalizePlan({
  days: {
    '2027-03-22': game('Richard Montgomery'),
    '2027-03-24': game('Northwest'),
    '2027-04-06': { ...game('Urbana', '7:00'), game: { opponent: 'Urbana', homeAway: 'away' } },
  },
})
const at = (y: number, m: number, d: number, h = 12, min = 0) => new Date(y, m - 1, d, h, min)

describe('gameStatus', () => {
  it('counts down the days before the season', () => {
    expect(gameStatus(plan, at(2026, 12, 20))).toEqual({ kind: 'upcoming', date: '2027-03-22', text: 'vs. Richard Montgomery', when: 'Mon 3/22 · in 92 days' })
  })
  it('says tomorrow, then hours and minutes on game day', () => {
    expect(gameStatus(plan, at(2027, 3, 21, 20)).kind === 'upcoming' && gameStatus(plan, at(2027, 3, 21, 20))).toMatchObject({ when: 'Tomorrow 7:15 PM' })
    expect(gameStatus(plan, at(2027, 3, 22, 16, 3))).toMatchObject({ when: 'Today 7:15 PM · in 3h 12m' })
    expect(gameStatus(plan, at(2027, 3, 22, 19, 30))).toMatchObject({ kind: 'upcoming', when: 'Now' })
  })
  it('asks for the score once a game is over, then moves on when it’s in', () => {
    expect(gameStatus(plan, at(2027, 3, 22, 22))).toEqual({ kind: 'score', date: '2027-03-22', text: 'Enter the score vs. Richard Montgomery' })
    const scored = structuredClone(plan)
    scored.days['2027-03-22'].game.us = 12
    scored.days['2027-03-22'].game.them = 8
    expect(gameStatus(scored, at(2027, 3, 22, 22))).toMatchObject({ kind: 'upcoming', text: 'vs. Northwest' })
  })
  it('stops asking for an old score after a week', () => {
    expect(gameStatus(plan, at(2027, 4, 1))).toMatchObject({ kind: 'upcoming', text: 'at Urbana' })
  })
  it('gives the record once every game is played, and nothing without games', () => {
    expect(gameStatus(plan, at(2027, 6, 1), { w: 9, l: 3, t: 0 })).toEqual({ kind: 'over', text: 'Season over · 9–3' })
    expect(gameStatus(normalizePlan({}), at(2027, 3, 1))).toEqual({ kind: 'none' })
  })
})
