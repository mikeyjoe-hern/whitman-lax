import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { BookOpen, CalendarClock, CalendarCog, CalendarDays, Check, Clock, ChevronDown, ChevronLeft, ChevronRight, Copy, History, LogOut, MoreHorizontal, Trophy } from 'lucide-react'
import { usePlan } from '../state/PlanContext'
import { useToast } from '../state/ToastContext'
import { useConfirm } from '../state/ConfirmContext'
import { useSync, type SyncState } from '../state/useSync'
import { loadPastPractices, supabase, type PastPractice, type SaveInfo } from '../lib/supabase'
import { clearDeviceCopy } from '../lib/draft'
import { sectionLabel } from '../lib/merge'
import type { OpenPlan } from '../App'
import DayPanel from './DayPanel'
import { slideIn, useSwipe } from '../hooks/useSwipe'
import DepthChart from './DepthChart'
import DrillLibraryModal from './DrillLibraryModal'
import HistoryModal from './HistoryModal'
import PastPracticesModal from './PastPracticesModal'
import WeekOverview from './WeekOverview'
import CopyWeekModal from './CopyWeekModal'
import SeasonModal from './SeasonModal'
import CalendarModal from './CalendarModal'
import { gameStatus } from '../lib/countdown'
import {
  WEEKDAYS,
  WEEKDAYS_SHORT,
  copyDayInto,
  mondayOf,
  recordLabel,
  seasonRecord,
  seasonWeeks,
  shortDate,
  todayIndex,
  todayIso,
  weekRangeLabel,
  weekdayIndex,
} from '../lib/week'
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
const weekBarIcon =
  'flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors hover:bg-white/10 hover:text-white disabled:pointer-events-none disabled:opacity-30 pointer-coarse:size-10'
const weekBarButton =
  'flex h-8 shrink-0 items-center gap-1.5 rounded-lg px-2 whitespace-nowrap transition-colors hover:bg-white/10 hover:text-white pointer-coarse:h-10 pointer-coarse:px-2.5'
const menuItem = 'flex w-full items-center gap-2.5 px-4 py-3 text-left text-sm text-ink hover:bg-paper'

function monthDay(iso: string): string {
  const [, m, d] = iso.split('-').map(Number)
  return m && d ? `${m}/${d}` : ''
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
  const { plan, replace, weekStart, setWeekStart, week, dateOf } = usePlan()
  const toast = useToast()
  const confirm = useConfirm()
  const { state, dirty, lastSave, saveNow, resolveConflict, stop } = useSync(open)
  // Open on today when it's in the week on screen.
  const [activeDay, setActiveDay] = useState(() => Math.max(0, todayIndex(weekStart)))
  const weeks = seasonWeeks(plan.season)
  const weekNo = weeks.indexOf(weekStart)
  const todayWeek = mondayOf(todayIso())
  const showToday = weeks.includes(todayWeek) && todayWeek !== weekStart
  const [copyWeekOpen, setCopyWeekOpen] = useState(false)
  const [seasonOpen, setSeasonOpen] = useState(false)
  const [calendarOpen, setCalendarOpen] = useState(false)
  // The countdown updates every half minute.
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(t)
  }, [])
  // The whole week at a glance, on screens wide enough for it.
  const [showAll, setShowAll] = useState(false)
  const wide = useWide(1024) // day beside the depth chart
  const allDays = showAll && wide
  // Past practices and games, for the season record. Refreshed after each save.
  const [past, setPast] = useState<PastPractice[]>([])
  useEffect(() => {
    if (!supabase) return
    const t = window.setTimeout(() => loadPastPractices().then(setPast, () => {}), 800)
    return () => window.clearTimeout(t)
  }, [lastSave.at])
  const record = seasonRecord(plan, past)
  const played = record.w + record.l + record.t
  const games = gameStatus(plan, now, record)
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
      const el = tabRefs.current[allDays ? 7 : activeDay]
      if (el) setBar({ left: el.offsetLeft, width: el.offsetWidth })
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [activeDay, allDays, wide])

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

  // Move to another week of the season. Today is picked when it's in that week.
  function goToWeek(w: string) {
    setWeekStart(w)
    const t = todayIndex(w)
    if (t >= 0) setActiveDay(t)
  }

  // Swiping across the day moves to the next or previous day, crossing into the next or previous week.
  const daysRef = useRef<HTMLDivElement>(null)
  useSwipe(
    daysRef,
    (dir) => {
      const step = dir === 'left' ? 1 : -1
      const to = activeDay + step
      if (to >= 0 && to <= 6) setActiveDay(to)
      else {
        const w = weeks[weekNo + step]
        if (!w) return
        setWeekStart(w)
        setActiveDay(step > 0 ? 0 : 6)
      }
      requestAnimationFrame(() => slideIn(daysRef.current?.querySelector(':scope > .block'), dir === 'left' ? 'right' : 'left'))
    },
    !allDays,
  )

  // Open a date from the calendar or the countdown.
  function openDay(date: string) {
    setWeekStart(mondayOf(date))
    setActiveDay(weekdayIndex(date))
    setShowAll(false)
    setCalendarOpen(false)
    window.scrollTo({ top: 0 })
  }

  function copyInto(source: DayPlan, into: number, label: string) {
    const before = plan
    replace({ ...plan, days: { ...plan.days, [dateOf(into)]: copyDayInto(week[into], source) } })
    setPastFor(null)
    setActiveDay(into)
    setShowAll(false)
    toast(`Copied ${label} into ${WEEKDAYS[into]}`, { label: 'Undo', onClick: () => replace(before) })
  }

  function copiedWeek(before: typeof plan, from: string, changed: number) {
    setCopyWeekOpen(false)
    if (!changed) {
      toast('Nothing to copy: those days are games here, or already the same')
      return
    }
    toast(`Copied ${changed} day${changed === 1 ? '' : 's'} from the week of ${weekRangeLabel(from, false)}`, {
      label: 'Undo',
      onClick: () => replace(before),
    })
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
          <button onClick={() => setPastFor('all')} aria-label="Past practices" title="Past practices and games" className={`hidden sm:inline-flex ${headerButton}`}>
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
                  Past practices &amp; scores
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

        {/* Week bar: moving through the season's weeks, copying a week, season dates and record */}
        <div className="flex justify-center bg-ink lg:px-6">
          <div className="flex w-full max-w-[1280px] items-center gap-1 px-2 pt-0.5 pb-1 text-[13px] text-neutral-300 sm:px-4 lg:px-0">
            <button
              onClick={() => goToWeek(weeks[weekNo - 1])}
              disabled={weekNo <= 0}
              aria-label="Previous week"
              title="Previous week"
              className={weekBarIcon}
            >
              <ChevronLeft size={18} aria-hidden />
            </button>
            <label className="relative flex min-w-0 items-center gap-1 rounded-lg px-1.5 py-1 font-semibold whitespace-nowrap text-white transition-colors focus-within:bg-white/10 hover:bg-white/10">
              {/* Every week's label sits in the same grid cell, so the label is always as wide as the
                  longest one and the ‹ › buttons don't move as you step through the season. */}
              <span className="inline-grid min-w-0 tabular-nums">
                {weeks.map((w, i) => (
                  <span
                    key={w}
                    aria-hidden={w !== weekStart}
                    className={`truncate [grid-area:1/1] ${w === weekStart ? '' : 'invisible'}`}
                  >
                    <span className="font-normal text-neutral-400 max-sm:hidden">Week {i + 1} · </span>
                    <span className="sm:hidden">{weekRangeLabel(w, false)}</span>
                    <span className="max-sm:hidden">{weekRangeLabel(w)}</span>
                  </span>
                ))}
              </span>
              <ChevronDown size={14} className="shrink-0 text-neutral-400" aria-hidden />
              <select
                value={weekStart}
                onChange={(e) => goToWeek(e.target.value)}
                aria-label="Week"
                className="absolute inset-0 cursor-pointer opacity-0"
              >
                {weeks.map((w, i) => (
                  <option key={w} value={w}>
                    Week {i + 1} · {weekRangeLabel(w, false)}
                  </option>
                ))}
              </select>
            </label>
            <button
              onClick={() => goToWeek(weeks[weekNo + 1])}
              disabled={weekNo >= weeks.length - 1}
              aria-label="Next week"
              title="Next week"
              className={weekBarIcon}
            >
              <ChevronRight size={18} aria-hidden />
            </button>
            {showToday && (
              <button
                onClick={() => goToWeek(todayWeek)}
                className="ml-0.5 rounded-lg border border-white/20 px-2 py-0.5 text-xs font-semibold text-white transition-colors hover:bg-white/10 pointer-coarse:py-1.5"
              >
                Today
              </button>
            )}
            <div className="ml-auto flex items-center gap-0.5">
              <button onClick={() => setCalendarOpen(true)} aria-label="Season calendar" title="Season calendar: every game by month" className={weekBarButton}>
                <CalendarDays size={15} aria-hidden />
                <span className="max-md:hidden">Calendar</span>
              </button>
              <button onClick={() => setCopyWeekOpen(true)} aria-label="Copy a week into this week" title="Copy a week into this week" className={weekBarButton}>
                <Copy size={15} aria-hidden />
                <span className="max-md:hidden">Copy week</span>
              </button>
              <button onClick={() => setSeasonOpen(true)} aria-label="Season dates" title="Season dates" className={weekBarButton}>
                <CalendarCog size={15} aria-hidden />
                <span className="max-md:hidden tabular-nums">
                  {shortDate(plan.season.start)} – {shortDate(plan.season.end)}
                </span>
              </button>
              {played > 0 && (
                <span className="ml-1.5 flex items-center gap-1.5 whitespace-nowrap" title="Season record (scored games this season)">
                  <Trophy size={14} className="text-brand-light" aria-hidden />
                  <span className="max-sm:sr-only">Season</span>
                  <span className="font-semibold text-white tabular-nums">{recordLabel(record)}</span>
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Next game: a countdown, or a nudge to enter a score */}
        {games.kind !== 'none' && (
          <div className="flex justify-center bg-ink lg:px-6">
            <button
              onClick={() => (games.kind === 'over' ? setCalendarOpen(true) : openDay(games.date))}
              className={`mx-2 mb-1.5 flex w-full max-w-[1280px] min-w-0 items-center gap-2 rounded-lg px-2.5 py-1 text-left text-xs transition-colors sm:mx-4 lg:mx-0 ${
                games.kind === 'score' ? 'bg-brick/90 text-white hover:bg-brick' : 'bg-white/[.06] text-neutral-300 hover:bg-white/10'
              }`}
            >
              {games.kind === 'score' ? <Trophy size={13} className="shrink-0" aria-hidden /> : <Clock size={13} className="shrink-0 text-brand-light" aria-hidden />}
              {games.kind === 'upcoming' ? (
                <>
                  <span className="shrink-0 text-neutral-400">
                    Next<span className="max-sm:hidden"> game</span>
                  </span>
                  <span className="min-w-0 truncate font-semibold text-white">{games.text}</span>
                  <span className="ml-auto shrink-0 tabular-nums">{games.when}</span>
                </>
              ) : (
                <span className="min-w-0 truncate font-semibold">{games.text}</span>
              )}
            </button>
          </div>
        )}

        {/* Day switcher: Monday to Sunday. Wide screens also get the whole week at a glance. */}
        <nav className="relative flex justify-center border-b border-white/10 bg-ink lg:px-6" aria-label="Days">
          <div className="relative flex w-full max-w-[1280px]">
            {week.map((day, d) => {
              const on = !allDays && activeDay === d
              return (
                <button
                  key={d}
                  ref={(el) => void (tabRefs.current[d] = el)}
                  onClick={() => {
                    setActiveDay(d)
                    setShowAll(false)
                  }}
                  aria-current={on}
                  aria-label={`${WEEKDAYS[d]} ${monthDay(day.dateValue)}${day.kind === 'game' ? ', game' : day.kind === 'off' ? ', off' : ''}`}
                  className={`flex min-w-0 flex-1 flex-col items-center py-2 transition-colors duration-200 lg:flex-none lg:px-4 ${
                    on ? 'text-white' : day.kind === 'off' ? 'text-neutral-500 hover:text-neutral-300' : 'text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  <span className="flex items-center gap-1 text-[13px] font-semibold">
                    {WEEKDAYS_SHORT[d]}
                    {day.kind === 'game' && <span className="size-1.5 rounded-full bg-brick-light" aria-hidden />}
                  </span>
                  <span className="text-xs tabular-nums opacity-70">{day.kind === 'off' ? 'Off' : monthDay(day.dateValue)}</span>
                </button>
              )
            })}
            <button
              ref={(el) => void (tabRefs.current[7] = el)}
              onClick={() => setShowAll(true)}
              aria-current={allDays}
              className={`hidden items-center px-5 text-[13px] font-semibold transition-colors duration-200 lg:ml-auto lg:flex ${
                allDays ? 'text-white' : 'text-neutral-400 hover:text-neutral-200'
              }`}
            >
              Week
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
        {allDays && (
          <WeekOverview
            onOpen={(d) => {
              setActiveDay(d)
              setShowAll(false)
            }}
          />
        )}
        <div ref={daysRef} className={allDays ? 'hidden' : 'min-w-0'}>
          {week.map((_, d) => (
            <div key={dateOf(d)} className={`animate-row-in min-w-0 ${activeDay === d ? 'block' : 'hidden'}`}>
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
          Week of <span className="text-white tabular-nums">{weekRangeLabel(weekStart)}</span>
        </div>
      </footer>

      {libraryForDay !== null && <DrillLibraryModal day={libraryForDay} onClose={() => setLibraryForDay(null)} />}
      {historyOpen && <HistoryModal onClose={() => setHistoryOpen(false)} onRestore={restore} />}
      {pastFor !== null && (
        <PastPracticesModal target={pastFor === 'all' ? null : pastFor} onClose={() => setPastFor(null)} onCopy={copyInto} />
      )}
      {copyWeekOpen && <CopyWeekModal onClose={() => setCopyWeekOpen(false)} onCopied={copiedWeek} />}
      {seasonOpen && <SeasonModal onClose={() => setSeasonOpen(false)} />}
      {calendarOpen && <CalendarModal onClose={() => setCalendarOpen(false)} onOpenDay={openDay} />}
    </div>
  )
}
