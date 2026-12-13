import { useEffect, useRef, useState } from 'react'
import { usePlan } from '../state/PlanContext'
import { useToast } from '../state/ToastContext'
import { useSync, type SyncState } from '../state/useSync'
import { supabase, type SaveInfo } from '../lib/supabase'
import { clearDeviceCopy } from '../lib/draft'
import { sectionLabel } from '../lib/merge'
import { formatShortDate } from '../lib/time'
import type { OpenPlan } from '../App'
import DayPanel from './DayPanel'
import DepthChart from './DepthChart'
import DrillLibraryModal from './DrillLibraryModal'
import HistoryModal from './HistoryModal'

// Set when the coach has chosen to leave and lose unsaved changes.
let leaving = false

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

function describeSync(state: SyncState, lastSave: SaveInfo): string {
  switch (state.kind) {
    case 'saved':
      return describeSave(lastSave)
    case 'pending':
      return 'Unsaved'
    case 'saving':
      return 'Saving…'
    case 'retrying':
      return state.offline ? 'Offline · kept on this device' : 'Retrying save…'
    case 'conflict':
      return 'Needs your choice'
    case 'blocked':
      return 'Not saving'
  }
}

const dotColor: Partial<Record<SyncState['kind'], string>> = {
  pending: 'bg-brand-light',
  saving: 'bg-brand-light',
  retrying: 'bg-amber-400',
  conflict: 'bg-brick-light',
  blocked: 'bg-brick-light',
}

const headerButton =
  'border border-neutral-600 bg-slate px-4.5 py-[7px] text-xs tracking-[.12em] text-white uppercase transition-colors duration-150 hover:bg-black'
const bannerButton = 'px-4 py-1.5 text-xs font-bold tracking-widest uppercase transition-colors duration-150'

export default function PlanApp({ open }: { open: OpenPlan }) {
  const { plan, replace } = usePlan()
  const toast = useToast()
  const { state, dirty, lastSave, saveNow, resolveConflict, stop } = useSync(open)
  const [activeDay, setActiveDay] = useState(0)
  const [libraryForDay, setLibraryForDay] = useState<number | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [justSaved, setJustSaved] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  // Say once if this session picked up changes kept on the device.
  useEffect(() => {
    if (open.notice) toast(open.notice)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // Phone menu closes on a tap outside it or Escape.
  useEffect(() => {
    if (!menuOpen) return
    const onDown = (e: PointerEvent) => {
      if (!menuRef.current?.contains(e.target as Node)) setMenuOpen(false)
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMenuOpen(false)
    document.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [menuOpen])

  async function save() {
    if (state.kind === 'conflict') return
    if (!dirty) {
      toast('Everything is saved')
      return
    }
    if (await saveNow()) {
      setJustSaved(true)
      setTimeout(() => setJustSaved(false), 1600)
    }
  }

  // Ctrl+S / Cmd+S saves now.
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

  // Changes are kept on this device, but still say so before closing with unsaved work.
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
    if (dirty && !confirm('Some changes haven’t saved yet. Sign out and lose them?')) return
    leaving = true
    stop()
    clearDeviceCopy()
    await supabase?.auth.signOut()
    location.reload()
  }

  // Sign-in expired: sign in again; unsaved changes stay on this device and come back.
  async function signInAgain() {
    leaving = true
    await supabase?.auth.signOut()
    location.reload()
  }

  function restore(version: typeof plan, label: string) {
    const before = plan
    replace(version)
    setHistoryOpen(false)
    toast(`Restored the version from ${label}`, { label: 'Undo', onClick: () => replace(before) })
  }

  const status = describeSync(state, lastSave)
  const saving = state.kind === 'saving'

  return (
    <div className="animate-fade-in flex min-h-screen flex-col">
      <div className="sticky top-0 z-[100]">
        <header className="flex items-center gap-2 border-t-4 border-brand bg-ink px-3.5 py-2 sm:px-6 sm:py-3">
          <h1 className="mr-auto min-w-0 text-[1.3em] font-bold tracking-wide whitespace-nowrap text-brand uppercase sm:text-[1.7em]">
            Whitman{' '}
            <span className="text-[.52em] font-light text-white">
              <span className="hidden sm:inline">LAX </span>Practice Plan
            </span>
          </h1>
          <a href={`${import.meta.env.BASE_URL}playbook/`} className={`hidden sm:inline-block ${headerButton}`}>
            Playbook
          </a>
          <span
            role="status"
            className={`flex items-center gap-1.5 text-[10px] tracking-widest uppercase sm:px-2 ${
              state.kind === 'saved' ? 'text-neutral-400' : 'text-neutral-200'
            }`}
          >
            {dotColor[state.kind] && (
              <span
                key={state.kind}
                className={`animate-dot-in size-2 rounded-full ${dotColor[state.kind]} ${saving ? 'animate-breathe' : ''}`}
                aria-hidden
              />
            )}
            <span className="sr-only sm:not-sr-only">{status}</span>
          </span>
          <button
            id="save-button"
            onClick={save}
            disabled={saving}
            title="Save (Ctrl+S)"
            className="flex min-w-[4.75rem] items-center justify-center gap-1.5 bg-brand px-3 py-1.5 sm:min-w-[5.5rem] text-xs tracking-[.12em] text-white uppercase transition-colors duration-150 hover:bg-brand-light disabled:opacity-80 sm:px-4.5 sm:py-[7px]"
          >
            {saving ? (
              <>
                <span className="size-3 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden />
                Saving
              </>
            ) : justSaved ? (
              <span className="animate-fade-in">✓ Saved</span>
            ) : (
              'Save'
            )}
          </button>
          <button onClick={() => setHistoryOpen(true)} className={`hidden sm:inline-block ${headerButton}`}>
            History
          </button>
          <button onClick={signOut} className={`hidden sm:inline-block ${headerButton}`}>
            Sign out
          </button>

          {/* Phones: Playbook, Sign out and the save details live in a menu. */}
          <div ref={menuRef} className="relative sm:hidden">
            <button
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="More"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="-mr-1.5 flex size-9 items-center justify-center text-xl leading-none text-neutral-300 transition-colors hover:text-white"
            >
              ⋯
            </button>
            {menuOpen && (
              <div
                role="menu"
                className="animate-menu-in absolute top-full right-0 z-10 mt-2 w-56 origin-top-right bg-white py-1 text-ink shadow-[0_12px_32px_rgba(0,0,0,.25)]"
              >
                <p className="border-b border-line px-4 py-2.5 text-[10px] tracking-widest text-neutral-400 uppercase">
                  {status || 'Not saved yet'}
                </p>
                <a
                  role="menuitem"
                  href={`${import.meta.env.BASE_URL}playbook/`}
                  className="block px-4 py-3 text-xs tracking-widest uppercase hover:bg-paper"
                >
                  Playbook
                </a>
                <button
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false)
                    setHistoryOpen(true)
                  }}
                  className="block w-full px-4 py-3 text-left text-xs tracking-widest uppercase hover:bg-paper"
                >
                  History
                </button>
                <button
                  role="menuitem"
                  onClick={signOut}
                  className="block w-full px-4 py-3 text-left text-xs tracking-widest uppercase hover:bg-paper"
                >
                  Sign out
                </button>
              </div>
            )}
          </div>
        </header>
        {/* Day tabs: phones only */}
        <nav className="relative flex border-b border-white/10 bg-ink min-[701px]:hidden" aria-label="Days">
          {plan.days.map((_, d) => (
            <button
              key={d}
              onClick={() => setActiveDay(d)}
              aria-current={activeDay === d}
              className={`flex-1 py-2.5 text-[11px] font-bold tracking-widest uppercase transition-colors duration-200 ${
                activeDay === d ? 'text-brand' : 'text-neutral-500 hover:text-neutral-300'
              }`}
            >
              Day {d + 1}
            </button>
          ))}
          <span
            aria-hidden
            className="absolute bottom-0 left-0 h-0.5 bg-brand transition-transform duration-200 ease-out"
            style={{ width: `${100 / plan.days.length}%`, transform: `translateX(${activeDay * 100}%)` }}
          />
        </nav>
      </div>

      {state.kind === 'conflict' && (
        <div role="alert" className="flex flex-wrap items-center gap-3 border-b-2 border-brick bg-[#fff0ee] px-3.5 py-2.5 text-sm text-brick sm:px-6">
          <span className="min-w-[14rem] flex-1">
            <strong>{state.by}</strong> also changed {state.sections.map(sectionLabel).join(' and ')} while you were editing.
            Everything else was combined. Which version of {state.sections.length > 1 ? 'those' : 'that'} should stay?
          </span>
          <button onClick={() => resolveConflict('mine')} className={`bg-brick text-white hover:bg-brick-light ${bannerButton}`}>
            Keep mine
          </button>
          <button
            onClick={() => resolveConflict('theirs')}
            className={`border border-brick text-brick hover:bg-brick hover:text-white ${bannerButton}`}
          >
            Use theirs
          </button>
        </div>
      )}
      {state.kind === 'retrying' && (
        <div role="status" className="border-b border-amber-300 bg-amber-50 px-3.5 py-2 text-[13px] text-amber-900 sm:px-6">
          {state.offline ? 'You’re offline.' : 'Can’t reach the database right now.'} Your changes are kept on this device
          and will save automatically.
        </div>
      )}
      {state.kind === 'blocked' && (
        <div role="alert" className="flex flex-wrap items-center gap-3 border-b-2 border-brick bg-[#fff0ee] px-3.5 py-2.5 text-sm text-brick sm:px-6">
          <span className="flex-1">
            {state.message}
            {state.reason === 'expired' && ' Your changes are kept on this device.'}
          </span>
          {state.reason === 'expired' && (
            <button onClick={signInAgain} className={`bg-brick text-white hover:bg-brick-light ${bannerButton}`}>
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
              className={`animate-row-in min-w-0 px-3.5 py-3 min-[701px]:block min-[701px]:px-5.5 min-[701px]:py-4 min-[701px]:not-last:border-r-2 min-[701px]:not-last:border-line ${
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
      {historyOpen && <HistoryModal onClose={() => setHistoryOpen(false)} onRestore={restore} />}
    </div>
  )
}
