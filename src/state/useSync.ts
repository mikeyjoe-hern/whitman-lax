import { useCallback, useEffect, useRef, useState } from 'react'
import type { PlanState } from '../types'
import { usePlan } from './PlanContext'
import { useToast } from './ToastContext'
import { loadPlan, savePlan, type SaveInfo } from '../lib/supabase'
import { mergePlans, samePlan, sectionLabel, takeSections, type SectionId } from '../lib/merge'
import { writeDeviceCopy } from '../lib/draft'

export type SyncState =
  | { kind: 'saved' }
  | { kind: 'pending' }
  | { kind: 'saving' }
  | { kind: 'retrying'; offline: boolean }
  | { kind: 'conflict'; sections: SectionId[]; by: string }
  | { kind: 'blocked'; reason: 'expired' | 'forbidden'; message: string }

const AUTOSAVE_MS = 1200
const RETRY_MS = [3000, 6000, 15000, 30000]

const shortName = (email: string | null) => email?.split('@')[0] ?? 'Another coach'
const listSections = (ids: SectionId[]) => ids.map(sectionLabel).join(', ').replace(/, ([^,]*)$/, ' and $1')

interface Options {
  owner: string
  /** The copy the database last confirmed. */
  base: PlanState
  baseVersion: number
  lastSave: SaveInfo
}

/**
 * Keeps the plan saved without anyone pressing Save: every edit is copied to this
 * device right away and saved to the database a moment after typing stops. Failed
 * saves retry on their own, and a save that collides with another coach's is merged
 * section by section, asking only when both changed the same section.
 */
export function useSync({ owner, base: initialBase, baseVersion, lastSave: initialLastSave }: Options) {
  const { plan, replace } = usePlan()
  const toast = useToast()

  const planRef = useRef(plan)
  planRef.current = plan
  const base = useRef(initialBase)
  const version = useRef(baseVersion)
  // The plan object whose content matches `base`; anything else is unsaved.
  const [savedPlan, setSavedPlanState] = useState(initialBase)
  const savedRef = useRef(initialBase)
  const setSavedPlan = (p: PlanState) => {
    savedRef.current = p
    setSavedPlanState(p)
  }

  const [state, setStateValue] = useState<SyncState>(plan === initialBase ? { kind: 'saved' } : { kind: 'pending' })
  const stateRef = useRef(state)
  const setState = (s: SyncState) => {
    stateRef.current = s
    setStateValue(s)
  }
  const [lastSave, setLastSave] = useState(initialLastSave)

  const timer = useRef<number | undefined>(undefined)
  const inFlight = useRef(false)
  const retries = useRef(0)
  const conflict = useRef<{ theirs: PlanState; sections: SectionId[] } | null>(null)
  // Set on sign-out, so nothing is written back to this device after it's cleared.
  const stopped = useRef(false)

  const keepOnDevice = () => {
    if (stopped.current) return
    writeDeviceCopy({ owner, baseVersion: version.current, base: base.current, local: planRef.current })
  }

  const schedule = (ms: number) => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => void api.current.save(), ms)
  }

  const retryLater = () => {
    const delay = RETRY_MS[Math.min(retries.current, RETRY_MS.length - 1)]
    retries.current++
    setState({ kind: 'retrying', offline: navigator.onLine === false })
    schedule(delay)
  }

  /** Another coach saved first: take their version and fold ours into it. */
  async function absorbTheirs() {
    let server
    try {
      server = await loadPlan()
    } catch {
      retryLater()
      return
    }
    const result = mergePlans(base.current, planRef.current, server.plan)
    base.current = server.plan
    version.current = server.version
    setLastSave(server.lastSave)
    const who =
      server.lastSave.by?.toLowerCase() === owner ? 'You (in another tab or device)' : shortName(server.lastSave.by)

    if (result.conflicts.length) {
      conflict.current = { theirs: server.plan, sections: result.conflicts }
      setSavedPlan(server.plan)
      replace(result.plan)
      keepOnDevice()
      setState({ kind: 'conflict', sections: result.conflicts, by: who })
      return
    }
    if (result.merged.length) toast(`Added ${who}'s changes to ${listSections(result.merged)}`)
    if (samePlan(result.plan, server.plan)) {
      setSavedPlan(result.plan)
      setState({ kind: 'saved' })
    } else {
      setSavedPlan(server.plan)
      setState({ kind: 'pending' })
      schedule(300)
    }
    replace(result.plan)
  }

  async function save(): Promise<boolean> {
    window.clearTimeout(timer.current)
    if (stopped.current || inFlight.current || conflict.current || stateRef.current.kind === 'blocked') return false
    const snapshot = planRef.current
    if (snapshot === savedRef.current || samePlan(snapshot, base.current)) {
      // Edits were undone back to what's saved: nothing to send.
      setSavedPlan(snapshot)
      setState({ kind: 'saved' })
      keepOnDevice()
      return true
    }

    inFlight.current = true
    setState({ kind: 'saving' })
    const res = await savePlan(snapshot, version.current)
    try {
      if (res.ok) {
        retries.current = 0
        base.current = snapshot
        version.current = res.version
        setSavedPlan(snapshot)
        setLastSave({ at: new Date().toISOString(), by: owner })
        keepOnDevice()
        // Edits made while saving get their own save (the effect below schedules it).
        setState(planRef.current === snapshot ? { kind: 'saved' } : { kind: 'pending' })
        return true
      }
      if (res.reason === 'conflict') await absorbTheirs()
      else if (res.reason === 'failed') retryLater()
      else setState({ kind: 'blocked', reason: res.reason, message: res.message })
      return false
    } finally {
      inFlight.current = false
    }
  }

  /** Settle a conflict: keep this coach's sections, or take the other coach's. */
  function resolve(choice: 'mine' | 'theirs') {
    const c = conflict.current
    if (!c) return
    conflict.current = null
    if (choice === 'theirs') {
      const next = takeSections(planRef.current, c.theirs, c.sections)
      replace(next)
      if (samePlan(next, base.current)) {
        setSavedPlan(next)
        setState({ kind: 'saved' })
        keepOnDevice()
        return
      }
    }
    setState({ kind: 'pending' })
    schedule(300)
  }

  const api = useRef({ save, resolve })
  api.current = { save, resolve }

  // Every edit: keep a copy on this device now, save to the database once typing pauses.
  useEffect(() => {
    if (plan === savedPlan) {
      // Undo brought the plan back to exactly what's saved: nothing left to send,
      // and the copy on this device must stop holding the undone edit.
      const s = stateRef.current.kind
      if ((s === 'pending' || s === 'retrying') && !inFlight.current) {
        window.clearTimeout(timer.current)
        retries.current = 0
        setState({ kind: 'saved' })
        keepOnDevice()
      }
      return
    }
    const t = window.setTimeout(keepOnDevice, 250)
    const s = stateRef.current.kind
    if (s === 'saved' || s === 'pending') {
      setState({ kind: 'pending' })
      if (!inFlight.current) schedule(AUTOSAVE_MS)
    }
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [plan, savedPlan])

  // Back online, or the app is being put away: save right now.
  useEffect(() => {
    const onOnline = () => {
      retries.current = 0
      void api.current.save()
    }
    const onHide = () => {
      if (document.visibilityState !== 'hidden') return
      keepOnDevice()
      void api.current.save()
    }
    window.addEventListener('online', onOnline)
    document.addEventListener('visibilitychange', onHide)
    return () => {
      window.removeEventListener('online', onOnline)
      document.removeEventListener('visibilitychange', onHide)
      window.clearTimeout(timer.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const saveNow = useCallback(() => api.current.save(), [])
  const resolveConflict = useCallback((c: 'mine' | 'theirs') => api.current.resolve(c), [])
  const stop = useCallback(() => {
    stopped.current = true
    window.clearTimeout(timer.current)
  }, [])

  return { state, dirty: plan !== savedPlan, lastSave, saveNow, resolveConflict, stop }
}
