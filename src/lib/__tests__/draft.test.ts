import { describe, expect, it } from 'vitest'
import { normalizePlan } from '../plan'
import { clearDeviceCopy, readDeviceCopy, writeDeviceCopy } from '../draft'
import { storedWeek } from './fixtures'

function memoryStorage() {
  const m = new Map<string, string>()
  return {
    getItem: (k: string) => m.get(k) ?? null,
    setItem: (k: string, v: string) => void m.set(k, v),
    removeItem: (k: string) => void m.delete(k),
  }
}

const plan = normalizePlan(storedWeek([{ coachNotes: 'hello' }]))

describe('device copy', () => {
  it('saves and reads back for the same coach', () => {
    const s = memoryStorage()
    writeDeviceCopy({ owner: 'a@x.com', baseVersion: 7, base: plan, local: plan }, s)
    const c = readDeviceCopy('a@x.com', s)
    expect(c?.baseVersion).toBe(7)
    expect(c?.local.days['2027-03-01'].coachNotes).toBe('hello')
  })

  it('never hands one coach another coach’s copy', () => {
    const s = memoryStorage()
    writeDeviceCopy({ owner: 'a@x.com', baseVersion: 1, base: plan, local: plan }, s)
    expect(readDeviceCopy('b@x.com', s)).toBeNull()
  })

  it('survives broken or missing storage', () => {
    const broken = {
      getItem: () => '{not json',
      setItem: () => {
        throw new Error('full')
      },
      removeItem: () => {},
    }
    expect(readDeviceCopy('a@x.com', broken)).toBeNull()
    expect(writeDeviceCopy({ owner: 'a', baseVersion: 1, base: plan, local: plan }, broken)).toBe(false)
    expect(readDeviceCopy('a@x.com', null)).toBeNull()
  })

  it('clears', () => {
    const s = memoryStorage()
    writeDeviceCopy({ owner: 'a@x.com', baseVersion: 1, base: plan, local: plan }, s)
    clearDeviceCopy(s)
    expect(readDeviceCopy('a@x.com', s)).toBeNull()
  })
})
