import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import type { DayPlan, PlanState } from '../types'
import { normalizeDayPlan, normalizePlan, serializePlan } from './plan'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

// Development only: lets a browser test stand in for the network (window.__devFetch),
// so saving, conflicts and offline can be tried without touching the real plan.
const devOptions = import.meta.env.DEV
  ? {
      global: {
        fetch: (...args: Parameters<typeof fetch>) =>
          ((window as unknown as { __devFetch?: typeof fetch }).__devFetch ?? fetch)(...args),
      },
    }
  : undefined

export const supabase: SupabaseClient | null = url && key ? createClient(url, key, devOptions) : null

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
  if (error.code === '40001') return { ok: false, reason: 'conflict', message: 'Another coach saved first.' }
  if (error.code === '42501') return { ok: false, reason: 'forbidden', message: 'Your account is not allowed to save.' }
  // The database refuses saves from a page older than the plan's shape (see 006_season_calendar.sql).
  if (/out of date/i.test(error.message))
    return { ok: false, reason: 'forbidden', message: 'This page is out of date. Reload the page to keep saving; your changes are kept on this device.' }
  if (error.code === 'PGRST301' || /JWT/i.test(error.message))
    return { ok: false, reason: 'expired', message: 'Your sign-in expired. Sign in again to save.' }
  console.error(error)
  return { ok: false, reason: 'failed', message: 'Not saved yet. Retrying…' }
}

/** A plain-language reason the plan couldn't be loaded. */
export function describeLoadError(e: unknown): string {
  if (typeof navigator !== 'undefined' && navigator.onLine === false)
    return "You're offline. Connect to the internet to load the plan."
  const msg = String((e as { message?: unknown })?.message ?? e)
  if (/fetch|network|load failed|timeout/i.test(msg))
    return "Can't reach the practice plan database. If nobody has opened the plan in over a week, it may be paused: the site owner can restore it at supabase.com/dashboard."
  return 'Could not load the plan. Try again in a minute.'
}

export interface HistoryEntry {
  id: number
  version: number
  savedAt: string
  savedBy: string | null
  firstDate: string | null
}

/** Earlier versions of the plan, newest first (kept by a database trigger). */
export async function loadHistory(): Promise<HistoryEntry[]> {
  if (!supabase) throw new Error('Supabase is not configured')
  const { data, error } = await supabase
    .from('team_state_history')
    .select('id, version, saved_at, saved_by, first_date:data->days->0->>dateDisplay')
    .order('id', { ascending: false })
    .limit(100)
  if (error) throw error
  return (data ?? []).map((r) => ({
    id: r.id as number,
    version: r.version as number,
    savedAt: r.saved_at as string,
    savedBy: (r.saved_by as string | null) ?? null,
    firstDate: (r.first_date as string | null) ?? null,
  }))
}

export async function loadHistoryVersion(id: number): Promise<PlanState> {
  if (!supabase) throw new Error('Supabase is not configured')
  const { data, error } = await supabase.from('team_state_history').select('data').eq('id', id).single()
  if (error) throw error
  return normalizePlan(data.data)
}

export interface PastPractice {
  date: string // yyyy-mm-dd
  slot: number
  day: DayPlan
  savedAt: string
  savedBy: string | null
}

/** Remove one entry from Past practices. Throws a readable error if it wasn't removed. */
export async function deletePastPractice(date: string, slot: number): Promise<void> {
  if (!supabase) throw new Error('Supabase is not configured')
  const { data, error } = await supabase.from('practice_archive').delete().eq('practice_date', date).eq('slot', slot).select('practice_date')
  if (error?.code === '42501' || (!error && !data?.length))
    throw new Error('Deleting isn’t set up yet. Run supabase/migrations/005_week_and_games.sql in Supabase.')
  if (error) throw new Error('Couldn’t delete it. Check your connection and try again.')
}

/** Every dated practice the plan has held, newest first (kept by a database trigger). */
export async function loadPastPractices(): Promise<PastPractice[]> {
  if (!supabase) throw new Error('Supabase is not configured')
  const { data, error } = await supabase
    .from('practice_archive')
    .select('practice_date, slot, data, saved_at, saved_by')
    .order('practice_date', { ascending: false })
    .order('slot')
    .limit(300)
  if (error) throw error
  return (data ?? []).map((r) => ({
    date: r.practice_date as string,
    slot: r.slot as number,
    day: normalizeDayPlan(r.data),
    savedAt: r.saved_at as string,
    savedBy: (r.saved_by as string | null) ?? null,
  }))
}
