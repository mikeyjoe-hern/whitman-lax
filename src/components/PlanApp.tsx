import { useCallback, useEffect, useRef, useState } from 'react'
import { usePlan } from '../state/PlanContext'
import { useToast } from '../state/ToastContext'
import { savePlan, supabase, type SaveInfo } from '../lib/supabase'
import { formatShortDate } from '../lib/time'
import DayPanel from './DayPanel'
import DepthChart from './DepthChart'
import DrillLibraryModal from './DrillLibraryModal'

// Set when the coach has chosen to leave and lose unsaved changes.
let leaving = false

type Problem = { kind: 'conflict' | 'expired' | 'forbidden'; message: string } | null

function describeSave(info: SaveInfo): string {
  if (!info.at) return ''
  const at = new Date(info.at)
  const sameDay = at.toDateString() === new Date().toDateString()
  const when = sameDay
    ? at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
    : at.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
  const who = info.by ? ` by ${info.by.split('@')[0]}` : ''
  return `Saved ${when}${who}`
}

export default function PlanApp({ initialVersion, initialLastSave }: { initialVersion: number; initialLastSave: SaveInfo }) {
  const { plan, dirty, markSaved } = usePlan()
  const toast = useToast()
  const version = useRef(initialVersion)
  const [saving, setSaving] = useState(false)
  const [lastSave, setLastSave] = useState(initialLastSave)
  const [problem, setProblem] = useState<Problem>(null)
  const [activeDay, setActiveDay] = useState(0)
  const [libraryForDay, setLibraryForDay] = useState<number | null>(null)

  const save = useCallback(async () => {
    if (saving || problem?.kind === 'conflict') return
    if (!dirty) {
      toast('No changes to save')
      return
    }
    setSaving(true)
    const snapshot = plan
    const result = await savePlan(snapshot, version.current)
    setSaving(false)
    if (result.ok) {
      version.current = result.version
      markSaved(snapshot)
      setLastSave({ at: new Date().toISOString(), by: null })
      setProblem(null)
      toast('Saved')
    } else if (result.reason === 'failed') {
      toast(result.message)
    } else {
      setProblem({ kind: result.reason, message: result.message })
    }
  }, [saving, problem, dirty, plan, markSaved, toast])

  // Ctrl+S / Cmd+S saves.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
        e.preventDefault()
        ;(document.activeElement as HTMLElement | null)?.blur?.()
        // Let a field's blur commit before saving.
        setTimeout(() => document.getElementById('save-button')?.click(), 0)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  // Warn before leaving with unsaved changes.
  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (leaving) return
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty])

  async function signOut() {
    if (dirty && !confirm('You have unsaved changes. Sign out and lose them?')) return
    leaving = true
    await supabase?.auth.signOut()
    location.reload()
  }

  const status = saving ? 'Saving…' : dirty ? 'Unsaved changes' : describeSave(lastSave)

  return (
    <div className="animate-fade-in flex min-h-screen flex-col">
      <div className="sticky top-0 z-[100]">
      <header className="flex flex-wrap items-center gap-x-2 gap-y-1.5 border-t-[6px] border-b-[5px] border-brand bg-ink px-3.5 py-2 sm:px-6 sm:py-3">
        {/* Phones: title + Save on the first row, status + links on the second. */}
        <h1 className="order-1 flex-1 text-[1.45em] font-bold tracking-wide text-brand uppercase sm:mr-auto sm:flex-none sm:text-[1.7em]">
          Whitman <span className="text-[.52em] font-light text-white">LAX Practice Plan</span>
        </h1>
        <button
          id="save-button"
          onClick={save}
          disabled={saving}
          title="Save (Ctrl+S)"
          className="order-2 bg-brand px-3.5 py-1.5 text-xs tracking-[.12em] text-white uppercase transition-colors hover:bg-brand-light disabled:opacity-60 sm:order-4 sm:px-4.5 sm:py-[7px]"
        >
          💾 Save
        </button>
        <div className="order-3 basis-full sm:hidden" aria-hidden />
        <span
          role="status"
          className={`order-4 flex flex-1 items-center gap-1.5 text-[10px] tracking-widest uppercase sm:order-3 sm:flex-none ${
            dirty ? 'text-brand-light' : 'text-neutral-400'
          }`}
        >
          {dirty && !saving && <span className="size-1.5 rounded-full bg-brand-light" aria-hidden />}
          {status}
        </span>
        <a
          href={`${import.meta.env.BASE_URL}playbook/`}
          className="order-5 text-[10px] tracking-[.12em] text-neutral-300 uppercase hover:text-white sm:order-2 sm:border sm:border-neutral-600 sm:bg-slate sm:px-4.5 sm:py-[7px] sm:text-xs sm:text-white sm:hover:bg-black"
        >
          Playbook
        </a>
        <button
          onClick={signOut}
          className="order-6 text-[10px] tracking-[.12em] text-neutral-300 uppercase hover:text-white sm:order-5 sm:border sm:border-neutral-600 sm:bg-slate sm:px-4.5 sm:py-[7px] sm:text-xs sm:text-white sm:hover:bg-black"
        >
          Sign out
        </button>
      </header>
        {/* Day tabs: phones only */}
        <nav className="flex border-b-2 border-brand bg-ink min-[701px]:hidden" aria-label="Days">
          {plan.days.map((_, d) => (
            <button
              key={d}
              onClick={() => setActiveDay(d)}
              aria-current={activeDay === d}
              className={`flex-1 py-2.5 text-[11px] font-bold tracking-widest uppercase transition-colors ${
                activeDay === d ? 'text-brand shadow-[inset_0_-2px_0_var(--color-brand)]' : 'text-neutral-500'
              }`}
            >
              Day {d + 1}
            </button>
          ))}
        </nav>
      </div>

      {problem && (
        <div role="alert" className="flex flex-wrap items-center gap-3 border-b-2 border-brick bg-[#fff0ee] px-3.5 py-2.5 text-sm text-brick sm:px-6">
          <span className="flex-1">
            {problem.message}
            {problem.kind === 'conflict' && dirty && ' Your unsaved changes here will be lost when you reload.'}
          </span>
          {problem.kind === 'conflict' && (
            <button
              onClick={() => {
                leaving = true
                location.reload()
              }}
              className="bg-brick px-4 py-1.5 text-xs font-bold tracking-widest text-white uppercase hover:bg-brick-light"
            >
              Reload
            </button>
          )}
          {problem.kind === 'expired' && (
            <button onClick={signOut} className="bg-brick px-4 py-1.5 text-xs font-bold tracking-widest text-white uppercase hover:bg-brick-light">
              Sign in again
            </button>
          )}
        </div>
      )}

      <main className="flex w-full flex-1 flex-col">

        <div className="w-full min-[701px]:grid min-[701px]:grid-cols-3">
          {plan.days.map((_, d) => (
            <div
              key={d}
              className={`min-w-0 px-3.5 py-3 min-[701px]:block min-[701px]:px-5.5 min-[701px]:py-4 min-[701px]:not-last:border-r-2 min-[701px]:not-last:border-line ${
                activeDay === d ? 'block' : 'hidden'
              }`}
            >
              <DayPanel day={d} onAddDrill={() => setLibraryForDay(d)} />
            </div>
          ))}
        </div>

        <DepthChart />
      </main>

      <footer className="flex flex-wrap justify-between gap-1.5 bg-ink px-3.5 py-2.5 text-[11px] tracking-widest text-neutral-400 uppercase sm:px-6">
        <div>
          Walt Whitman High School · <span className="text-brand">Lacrosse</span>
        </div>
        <div>
          Practice <span className="text-white">{formatShortDate(plan.days[0].dateValue)}</span>
        </div>
      </footer>

      {libraryForDay !== null && <DrillLibraryModal day={libraryForDay} onClose={() => setLibraryForDay(null)} />}
    </div>
  )
}
