import type { PlanState } from '../types'
import { normalizePlan, serializePlan } from './plan'

/**
 * A copy of the plan kept on this device, so nothing typed is lost to a closed tab,
 * a dead battery or no signal at the field. `base` is the last copy the database
 * confirmed, which lets a later save merge cleanly with other coaches' changes.
 */
export interface DeviceCopy {
  owner: string
  baseVersion: number
  base: PlanState
  local: PlanState
  at: string
}

type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>

const KEY = 'wlax:device-copy:v1'

const defaultStorage = (): Storage | null => {
  try {
    return globalThis.localStorage ?? null
  } catch {
    return null // storage blocked (private mode on some browsers)
  }
}

export function readDeviceCopy(owner: string, storage = defaultStorage()): DeviceCopy | null {
  try {
    const raw = storage?.getItem(KEY)
    if (!raw) return null
    const d = JSON.parse(raw)
    if (d?.owner !== owner || typeof d.baseVersion !== 'number') return null
    return { ...d, base: normalizePlan(d.base), local: normalizePlan(d.local) }
  } catch {
    return null
  }
}

export function writeDeviceCopy(
  copy: { owner: string; baseVersion: number; base: PlanState; local: PlanState },
  storage = defaultStorage(),
): boolean {
  try {
    storage?.setItem(
      KEY,
      JSON.stringify({
        owner: copy.owner,
        baseVersion: copy.baseVersion,
        base: serializePlan(copy.base),
        local: serializePlan(copy.local),
        at: new Date().toISOString(),
      }),
    )
    return !!storage
  } catch {
    return false // storage full
  }
}

export function clearDeviceCopy(storage = defaultStorage()) {
  try {
    storage?.removeItem(KEY)
  } catch {
    /* nothing to clear */
  }
}
