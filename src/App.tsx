import { useCallback, useEffect, useState } from 'react'
import SignIn from './components/SignIn'
import PlanApp from './components/PlanApp'
import { PlanProvider } from './state/PlanContext'
import { loadPlan, NoAccessError, supabase, type LoadedPlan } from './lib/supabase'

type Status =
  | { kind: 'checking' }
  | { kind: 'signedOut'; error?: string }
  | { kind: 'ready'; loaded: LoadedPlan }

export default function App() {
  const [status, setStatus] = useState<Status>(
    supabase ? { kind: 'checking' } : { kind: 'signedOut', error: 'Sign-in is not set up yet (missing Supabase settings).' },
  )

  const open = useCallback(async () => {
    try {
      setStatus({ kind: 'ready', loaded: await loadPlan() })
    } catch (e) {
      if (e instanceof NoAccessError) {
        await supabase?.auth.signOut()
        setStatus({ kind: 'signedOut', error: 'This account is not on the coaches list.' })
      } else {
        console.error(e)
        setStatus({ kind: 'signedOut', error: 'Could not load the plan. Check your connection and try again.' })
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
      <PlanProvider initial={status.loaded.plan}>
        <PlanApp initialVersion={status.loaded.version} initialLastSave={status.loaded.lastSave} />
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
