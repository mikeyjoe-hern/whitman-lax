import { useCallback, useEffect, useState } from 'react'
import SignIn from './components/SignIn'
import PlanApp from './components/PlanApp'
import { PlanProvider } from './state/PlanContext'
import { describeLoadError, loadPlan, NoAccessError, supabase, type SaveInfo } from './lib/supabase'
import { readDeviceCopy, writeDeviceCopy } from './lib/draft'
import { samePlan } from './lib/merge'
import type { PlanState } from './types'

export interface OpenPlan {
  owner: string
  base: PlanState
  baseVersion: number
  plan: PlanState
  lastSave: SaveInfo
  notice?: string
}

type Status = { kind: 'checking' } | { kind: 'signedOut'; error?: string } | { kind: 'ready'; open: OpenPlan }

export default function App() {
  const [status, setStatus] = useState<Status>(
    supabase ? { kind: 'checking' } : { kind: 'signedOut', error: 'Sign-in is not set up yet (missing Supabase settings).' },
  )

  const open = useCallback(async () => {
    const { data } = (await supabase?.auth.getSession()) ?? { data: { session: null } }
    const owner = data.session?.user.email?.toLowerCase() ?? ''
    const copy = owner ? readDeviceCopy(owner) : null
    const hasUnsaved = !!copy && !samePlan(copy.local, copy.base)

    try {
      const server = await loadPlan()
      if (copy && hasUnsaved) {
        // Changes from last time never reached the database: pick them back up.
        // If others saved since, the first autosave merges them in.
        setStatus({
          kind: 'ready',
          open: {
            owner,
            base: copy.base,
            baseVersion: copy.baseVersion,
            plan: copy.local,
            lastSave: server.lastSave,
            notice: 'Picked up changes from this device that hadn’t saved yet',
          },
        })
      } else {
        writeDeviceCopy({ owner, baseVersion: server.version, base: server.plan, local: server.plan })
        setStatus({
          kind: 'ready',
          open: { owner, base: server.plan, baseVersion: server.version, plan: server.plan, lastSave: server.lastSave },
        })
      }
    } catch (e) {
      if (e instanceof NoAccessError) {
        await supabase?.auth.signOut()
        setStatus({ kind: 'signedOut', error: 'This account is not on the coaches list.' })
      } else if (copy) {
        // No connection: work from the copy on this device; saving retries on its own.
        console.error(e)
        setStatus({
          kind: 'ready',
          open: {
            owner,
            base: copy.base,
            baseVersion: copy.baseVersion,
            plan: hasUnsaved ? copy.local : copy.base,
            lastSave: { at: copy.at, by: null },
            notice: 'No connection: showing the copy saved on this device',
          },
        })
      } else {
        console.error(e)
        setStatus({ kind: 'signedOut', error: describeLoadError(e) })
      }
    }
  }, [])

  // Already signed in on this device: go straight to the plan.
  useEffect(() => {
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => {
      if (data.session) open()
      else setStatus({ kind: 'signedOut' })
    })
  }, [open])

  if (status.kind === 'ready') {
    return (
      <PlanProvider initial={status.open.plan}>
        <PlanApp open={status.open} />
      </PlanProvider>
    )
  }

  return (
    <SignIn
      checking={status.kind === 'checking'}
      error={status.kind === 'signedOut' ? status.error : undefined}
      disabled={!supabase}
      onSignedIn={open}
    />
  )
}
