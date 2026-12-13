import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { PlanState } from '../types'
import { normalizePlan, serializePlan } from './plan'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null

export class NoAccessError extends Error {}

export interface SaveInfo {
  at: string | null
  by: string | null
}

export interface LoadedPlan {
  plan: PlanState
  version: number
  lastSave: SaveInfo
}

export async function loadPlan(): Promise<LoadedPlan> {
  if (!supabase) throw new Error('Supabase is not configured')
  const { data, error } = await supabase
    .from('team_state')
    .select('data, version, updated_at, updated_by')
    .eq('id', 1)
    .maybeSingle()
  if (error) throw error
  // Row-level security hides the row from anyone not on the coaches list.
  if (!data) throw new NoAccessError()
  return {
    plan: normalizePlan(data.data),
    version: data.version as number,
    lastSave: { at: data.updated_at ?? null, by: data.updated_by ?? null },
  }
}

export type SaveResult =
  | { ok: true; version: number }
  | { ok: false; reason: 'conflict' | 'forbidden' | 'expired' | 'failed'; message: string }

export async function savePlan(plan: PlanState, expectedVersion: number): Promise<SaveResult> {
  if (!supabase) return { ok: false, reason: 'failed', message: 'Saving is not set up yet' }
  const { data, error } = await supabase.rpc('save_plan', {
    expected_version: expectedVersion,
    new_data: serializePlan(plan),
  })
  if (!error) return { ok: true, version: data as number }
  if (error.code === '40001')
    return {
      ok: false,
      reason: 'conflict',
      message: 'Another coach saved since you opened this. Reload to get their changes before saving.',
    }
  if (error.code === '42501') return { ok: false, reason: 'forbidden', message: 'Your account is not allowed to save.' }
  if (error.code === 'PGRST301' || /JWT/i.test(error.message))
    return { ok: false, reason: 'expired', message: 'Your sign-in expired. Sign in again to save.' }
  console.error(error)
  return { ok: false, reason: 'failed', message: 'Save failed. Check your connection and try again.' }
}
