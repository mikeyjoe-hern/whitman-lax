import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { BookOpen, CalendarClock, Check, History, LogOut, MoreHorizontal } from 'lucide-react'
import { usePlan } from '../state/PlanContext'
import { useToast } from '../state/ToastContext'
import { useConfirm } from '../state/ConfirmContext'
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
import PastPracticesModal from './PastPracticesModal'
import { copyDayInto, moveToNextWeek } from '../lib/week'
import type { DayPlan } from '../types'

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
  'items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium whitespace-nowrap lg:px-3 text-neutral-300 transition-colors duration-150 hover:bg-white/10 hover:text-white'
const bannerButton = 'rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition-colors duration-150'
const menuItem = 'flex w-full items-center gap-2.5 px-4 py-3 text-left text-sm text-ink hover:bg-paper'

function shortDay(iso: string): string {
  const [y, m, d] = iso.split('-').map(Number)
  if (!y || !m || !d) return ''
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'numeric', day: 'numeric' })
}

/** True while the screen is at least `px` wide. */
function useWide(px: number) {
  const query = `(min-width: ${px}px)`
  const [wide, setWide] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const mq = window.matchMedia(query)
    const on = () => setWide(mq.matches)
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [query])
  return wide
}

export default function PlanApp({ open }: { open: OpenPlan }) {
  const { plan, replace } = usePlan()
  const toast = useToast()
  const confirm = useConfirm()
  const { state, dirty, lastSave, saveNow, resolveConflict, stop } = useSync(open)
  const [activeDay, setActiveDay] = useState(0)
  // Wide screens can show all three days side by side.
  const [showAll, setShowAll] = useState(false)
  const wide = useWide(1024) // day beside the depth chart
  const roomy = useWide(1280) // room for all three days side by side
  const allDays = showAll && roomy
  const stickyRef = useRef<HTMLDivElement>(null)
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([])
  const [bar, setBar] = useState({ left: 0, width: 0 })
  const [libraryForDay, setLibraryForDay] = useState<number | null>(null)
  const [historyOpen, setHistoryOpen] = useState(false)
  // Past practices: 'all' from the header, or a day number when opened from that day's Copy button.
  const [pastFor, setPastFor] = useState<'all' | number | null>(null)
  const [justSaved, setJustSaved] = useState(false)
  const [menuOpen, setMenuOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  // The day tabs' underline slides to whichever tab is selected.
  useLayoutEffect(() => {
    const measure = () => {
      const el = tabRefs.current[allDays ? plan.days.length : activeDay]
      if (el) setBar({ left: el.offsetLeft, width: el.offsetWidth })
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [activeDay, allDays, plan.days.length, wide, roomy])

  // Let the side column stick just under the header, whatever its height.
  useLayoutEffect(() => {
    const el = stickyRef.current
    if (!el) return
    const ro = new ResizeObserver(() => document.documentElement.style.setProperty('--sticky-h', `${el.offsetHeight}px`))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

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
    if (
      dirty &&
      !(await confirm({
        title: 'Sign out with unsaved changes?',
        message: 'Some changes haven’t saved yet. Signing out now throws them away.',
        confirmLabel: 'Sign out',
        cancelLabel: 'Stay',
        danger: true,
      }))
    )
      return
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

  function copyInto(source: DayPlan, into: number, label: string) {
    const before = plan
    replace({ ...plan, days: plan.days.map((d, i) => (i === into ? copyDayInto(d, source) : d)) })
    setPastFor(null)
    setActiveDay(into)
    toast(`Copied ${label} into Day ${into + 1}`, { label: 'Undo', onClick: () => replace(before) })
  }

  async function nextWeek() {
    if (!plan.days.some((d) => d.dateValue)) {
      toast('Set a date on the days first')
      return
    }
    const ok = await confirm({
      title: 'Start next week?',
      message: 'Every day moves 7 days ahead. Drills stay, overall notes are cleared, and this week is kept in Past practices. You can undo right after.',
      confirmLabel: 'Move to next week',
    })
    if (!ok) return
    const before = plan
    replace(moveToNextWeek(plan))
    setPastFor(null)
    toast('Moved to next week', { label: 'Undo', onClick: () => replace(before) })
  }

  const status = describeSync(state, lastSave)
  const saving = state.kind === 'saving'

  return (
    <div className="animate-fade-in flex min-h-screen flex-col">
      <div ref={stickyRef} className="sticky top-0 z-[100]">
        <header className="flex items-center gap-1.5 border-t-4 border-brand bg-ink px-3.5 py-2 sm:gap-2 sm:px-6 sm:py-2.5">
          <h1 className="mr-auto min-w-0 text-[1.35em] font-extrabold tracking-tight whitespace-nowrap text-brand uppercase sm:text-[1.6em]">
            Whitman{' '}
            <span className="text-[.62em] font-medium tracking-normal text-white normal-case">
              <span className="hidden sm:inline">LAX </span>Practice Plan
            </span>
          </h1>
          <span
            role="status"
            title={status}
            className={`flex items-center gap-1.5 text-xs whitespace-nowrap sm:mr-1 lg:mr-2 ${state.kind === 'saved' ? 'text-neutral-400' : 'text-neutral-200'}`}
          >
            {dotColor[state.kind] && (
              <span
                key={state.kind}
                className={`animate-dot-in size-2 rounded-full ${dotColor[state.kind]} ${saving ? 'animate-breathe' : ''}`}
                aria-hidden
              />
            )}
            <span className="sr-only lg:not-sr-only">{status}</span>
          </span>
          <a href={`${import.meta.env.BASE_URL}playbook/`} aria-label="Playbook" title="Playbook" className={`hidden sm:inline-flex ${headerButton}`}>
            <BookOpen size={15} aria-hidden />
            <span className="hidden lg:inline">Playbook</span>
          </a>
          <button onClick={() => setPastFor('all')} aria-label="Past practices" title="Past practices and next week" className={`hidden sm:inline-flex ${headerButton}`}>
            <CalendarClock size={15} aria-hidden />
            <span className="hidden lg:inline">Past</span>
          </button>
          <button onClick={() => setHistoryOpen(true)} aria-label="Version history" title="Version history" className={`hidden sm:inline-flex ${headerButton}`}>
            <History size={15} aria-hidden />
            <span className="hidden lg:inline">History</span>
          </button>
          <button onClick={signOut} aria-label="Sign out" title="Sign out" className={`hidden sm:inline-flex ${headerButton}`}>
            <LogOut size={15} aria-hidden />
            <span className="hidden lg:inline">Sign out</span>
          </button>
          <button
            id="save-button"
            onClick={save}
            disabled={saving}
            title="Save now (Ctrl+S). Changes also save on their own."
            className="ml-1 flex min-w-[4.5rem] items-center justify-center gap-1.5 rounded-lg bg-brand-ink px-3.5 py-1.5 text-[13px] font-semibold text-white transition-colors duration-150 hover:bg-brand-ink-hover disabled:opacity-80 sm:min-w-[5.25rem]"
          >
            {saving ? (
              <>
                <span className="size-3 animate-spin rounded-full border-2 border-white/40 border-t-white" aria-hidden />
                Saving
              </>
            ) : justSaved ? (
              <span className="animate-fade-in flex items-center gap-1">
                <Check size={15} aria-hidden />
                Saved
              </span>
            ) : (
              'Save'
            )}
          </button>

          {/* Phones: Playbook, History, Sign out and the save details live in a menu. */}
          <div ref={menuRef} className="relative sm:hidden">
            <button
              onClick={() => setMenuOpen((o) => !o)}
              aria-label="More"
              aria-expanded={menuOpen}
              aria-haspopup="menu"
              className="-mr-1.5 flex size-10 items-center justify-center rounded-lg text-neutral-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              <MoreHorizontal size={22} aria-hidden />
            </button>
            {menuOpen && (
              <div
                role="menu"
                className="animate-menu-in absolute top-full right-0 z-10 mt-2 w-60 origin-top-right overflow-hidden rounded-xl bg-white py-1 shadow-[0_12px_32px_rgba(0,0,0,.25)]"
              >
                <p className="border-b border-line px-4 py-2.5 text-xs text-neutral-500">{status || 'Not saved yet'}</p>
                <a role="menuitem" href={`${import.meta.env.BASE_URL}playbook/`} className={menuItem}>
                  <BookOpen size={17} className="text-neutral-500" aria-hidden />
                  Playbook
                </a>
                <button
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false)
                    setPastFor('all')
                  }}
                  className={menuItem}
                >
                  <CalendarClock size={17} className="text-neutral-500" aria-hidden />
                  Past practices &amp; next week
                </button>
                <button
                  role="menuitem"
                  onClick={() => {
                    setMenuOpen(false)
                    setHistoryOpen(true)
                  }}
                  className={menuItem}
                >
                  <History size={17} className="text-neutral-500" aria-hidden />
                  Version history
                </button>
                <button role="menuitem" onClick={signOut} className={menuItem}>
                  <LogOut size={17} className="text-neutral-500" aria-hidden />
                  Sign out
                </button>
              </div>
            )}
          </div>
        </header>

        {/* Day switcher. Wide screens also get "All days". */}
        <nav className="relative flex justify-center border-b border-white/10 bg-ink lg:px-6" aria-label="Days">
          <div className="relative flex w-full max-w-[1280px]">
            {plan.days.map((day, d) => (
              <button
                key={d}
                ref={(el) => void (tabRefs.current[d] = el)}
                onClick={() => {
                  setActiveDay(d)
                  setShowAll(false)
                }}
                aria-current={!allDays && activeDay === d}
                className={`flex flex-1 flex-col items-center py-2 transition-colors duration-200 lg:flex-none lg:px-5 ${
                  !allDays && activeDay === d ? 'text-white' : 'text-neutral-400 hover:text-neutral-200'
                }`}
              >
                <span className="text-[13px] font-semibold">Day {d + 1}</span>
                <span className="text-xs tabular-nums opacity-70">{shortDay(day.dateValue)}</span>
              </button>
            ))}
            <button
              ref={(el) => void (tabRefs.current[plan.days.length] = el)}
              onClick={() => setShowAll(true)}
              aria-current={allDays}
              className={`hidden items-center px-5 text-[13px] font-semibold transition-colors duration-200 xl:flex ${
                allDays ? 'text-white' : 'text-neutral-400 hover:text-neutral-200'
              }`}
            >
              All days
            </button>
            <span
              aria-hidden
              className="absolute bottom-0 h-0.5 rounded-full bg-brand transition-[left,width] duration-200 ease-out"
              style={{ left: bar.left, width: bar.width }}
            />
          </div>
        </nav>
      </div>

      {state.kind === 'conflict' && (
        <div role="alert" className="flex flex-wrap items-center gap-3 border-b border-[#f3c5be] bg-[#fff3f1] px-3.5 py-2.5 text-sm text-brick sm:px-6">
          <span className="min-w-[14rem] flex-1">
            <strong>{state.by}</strong> also changed {state.sections.map(sectionLabel).join(' and ')} while you were editing.
            Everything else was combined. Which version of {state.sections.length > 1 ? 'those' : 'that'} should stay?
          </span>
          <button onClick={() => resolveConflict('mine')} className={`bg-brick text-white hover:bg-brick-light ${bannerButton}`}>
            Keep mine
          </button>
          <button
            onClick={() => resolveConflict('theirs')}
            className={`border border-brick bg-white text-brick hover:bg-brick hover:text-white ${bannerButton}`}
          >
            Use theirs
          </button>
        </div>
      )}
      {state.kind === 'retrying' && (
        <div role="status" className="border-b border-amber-200 bg-amber-50 px-3.5 py-2 text-sm text-amber-900 sm:px-6">
          {state.offline ? 'You’re offline.' : 'Can’t reach the database right now.'} Your changes are kept on this device
          and will save automatically.
        </div>
      )}
      {state.kind === 'blocked' && (
        <div role="alert" className="flex flex-wrap items-center gap-3 border-b border-[#f3c5be] bg-[#fff3f1] px-3.5 py-2.5 text-sm text-brick sm:px-6">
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

      <main
        className={`mx-auto w-full flex-1 px-3 py-4 sm:px-5 ${
          allDays ? 'max-w-[1600px]' : 'max-w-2xl lg:grid lg:max-w-[1280px] lg:grid-cols-[minmax(0,1fr)_minmax(300px,380px)] lg:items-start lg:gap-5'
        }`}
      >
        <div className={allDays ? 'grid grid-cols-3 items-start gap-4' : 'min-w-0'}>
          {plan.days.map((_, d) => (
            <div key={d} className={`animate-row-in min-w-0 ${allDays || activeDay === d ? 'block' : 'hidden'}`}>
              <DayPanel day={d} onAddDrill={() => setLibraryForDay(d)} onCopyFrom={() => setPastFor(d)} />
            </div>
          ))}
        </div>

        <aside
          className={
            allDays
              ? 'mt-5'
              : 'mt-5 lg:sticky lg:top-[calc(var(--sticky-h,100px)+16px)] lg:mt-0 lg:max-h-[calc(100vh-var(--sticky-h,100px)-32px)] lg:overflow-y-auto lg:rounded-xl'
          }
        >
          <DepthChart layout={allDays || !wide ? 'wide' : 'side'} />
        </aside>
      </main>

      <footer className="flex flex-wrap justify-between gap-1.5 bg-ink px-3.5 py-3 text-xs text-neutral-400 sm:px-6">
        <div>
          Walt Whitman High School · <span className="text-brand-light">Lacrosse</span>
        </div>
        <div>
          Practice <span className="text-white tabular-nums">{formatShortDate(plan.days[0].dateValue)}</span>
        </div>
      </footer>

      {libraryForDay !== null && <DrillLibraryModal day={libraryForDay} onClose={() => setLibraryForDay(null)} />}
      {historyOpen && <HistoryModal onClose={() => setHistoryOpen(false)} onRestore={restore} />}
      {pastFor !== null && (
        <PastPracticesModal target={pastFor === 'all' ? null : pastFor} onClose={() => setPastFor(null)} onCopy={copyInto} onNextWeek={nextWeek} />
      )}
    </div>
  )
}
