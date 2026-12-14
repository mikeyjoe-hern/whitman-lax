import { useEffect, useRef, useState } from 'react'
import { WEEKDAYS } from '../lib/week'
import { createPortal } from 'react-dom'
import { AlertTriangle, ChevronRight, Play, Plus, Target, X } from 'lucide-react'
import { usePlan } from '../state/PlanContext'
import { clock, isToday, practiceAt, secondsOfDay } from '../lib/practice'
import { startMinutes, to12h } from '../lib/time'

/**
 * Full-screen, read-only view for running practice: the drill on now, a countdown,
 * and what's next. Follows the clock on practice day; otherwise "Start now" runs
 * the schedule from this moment. Next / +1 min nudge it when practice runs ahead
 * or behind. The screen stays on while it's open.
 */
export default function PracticeMode({ day, onClose }: { day: number; onClose: () => void }) {
  const { plan } = usePlan()
  const d = plan.days[day]
  const [now, setNow] = useState(() => new Date())
  // How far (in seconds) practice is running behind the written schedule. null = not started.
  const [shift, setShift] = useState<number | null>(() => (isToday(d.dateValue) ? 0 : null))
  // Seconds added to each drill with "+1 min".
  const [extra, setExtra] = useState<number[]>([])

  const closeRef = useRef(onClose)
  closeRef.current = onClose

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(t)
  }, [])

  // Keep the phone's screen on while running practice.
  useEffect(() => {
    let lock: { release: () => Promise<void> } | null = null
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }
    const request = async () => {
      try {
        lock = (await nav.wakeLock?.request('screen')) ?? null
      } catch {
        /* not supported or not allowed: the screen just follows its normal timeout */
      }
    }
    void request()
    const onVisible = () => document.visibilityState === 'visible' && void request()
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && closeRef.current()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('keydown', onKey)
      void lock?.release().catch(() => {})
    }
  }, [])

  const nowSec = secondsOfDay(now)
  const state = shift === null ? null : practiceAt(d, nowSec - shift, extra)
  const current = state && state.index >= 0 ? d.drills[state.index] : undefined
  const upcoming = state?.phase === 'during' ? d.drills.slice(state.index + 1) : state?.phase === 'before' ? d.drills.slice(1) : []

  // A short buzz when the drill changes (phones that support it).
  const lastIndex = useRef<number | null>(null)
  useEffect(() => {
    const i = state?.phase === 'during' ? state.index : null
    if (i !== null && lastIndex.current !== null && i !== lastIndex.current) navigator.vibrate?.([120, 60, 120])
    lastIndex.current = i
  }, [state?.phase, state?.index])

  const startNow = () => {
    setExtra([])
    setShift(nowSec - startMinutes(d) * 60)
  }
  const nextDrill = () => state && setShift(nowSec - state.endsAt)
  const addMinute = () => {
    if (state?.phase !== 'during') return
    const i = state.index
    setExtra((e) => {
      const next = [...e]
      next[i] = (next[i] ?? 0) + 60
      return next
    })
  }

  // Clock times for later drills, moved by however far practice is running behind.
  const timeAt = (scheduledSec: number) => to12h(Math.floor((scheduledSec + (shift ?? 0)) / 60))
  let cursor = state ? state.endsAt : startMinutes(d) * 60

  const bigButton =
    'flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3.5 text-base font-semibold transition-colors duration-150'

  // Rendered on <body> so it covers the whole screen, header included.
  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Practice mode, ${WEEKDAYS[day]}`}
      className="animate-fade-in fixed inset-0 z-[600] flex flex-col overflow-y-auto bg-ink text-white"
    >
      {/* Whole-practice progress */}
      <div className="h-1 shrink-0 bg-white/10">
        <div
          className="h-full bg-brand transition-[width] duration-1000 ease-linear"
          style={{ width: state && state.total ? `${(state.elapsed / state.total) * 100}%` : '0%' }}
        />
      </div>

      <div className="mx-auto flex w-full max-w-xl flex-1 flex-col px-5 pt-4 pb-6">
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="text-xs font-semibold tracking-wider text-brand-light uppercase">Practice · {WEEKDAYS[day]}</div>
            <div className="text-lg font-semibold">{d.dateDisplay || 'No date set'}</div>
          </div>
          <span className="pt-1 text-sm text-neutral-400 tabular-nums">{to12h(Math.floor(nowSec / 60))}</span>
          <button onClick={onClose} aria-label="Close practice mode" className="-mr-2 flex rounded-lg p-2 text-neutral-300 hover:bg-white/10 hover:text-white">
            <X size={22} aria-hidden />
          </button>
        </div>

        {(d.overallNote.trim() || d.focusText.trim()) && (
          <div className="mt-3 flex flex-col gap-2">
            {d.overallNote.trim() && (
              <div className="flex items-start gap-2 rounded-xl bg-brick/25 px-3.5 py-2.5 text-[15px] font-semibold text-[#ffb4a8]">
                <AlertTriangle size={17} className="mt-0.5 shrink-0" aria-hidden />
                {d.overallNote}
              </div>
            )}
            {d.focusText.trim() && (
              <div className="flex items-center gap-2 text-[15px] text-neutral-300">
                <Target size={16} className="text-brand-light" aria-hidden />
                Focus: <span className="font-semibold text-white">{d.focusText}</span>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-1 flex-col justify-center py-8" aria-live="polite">
          {!d.drills.length ? (
            <p className="text-center text-lg text-neutral-300">There are no drills on this day yet.</p>
          ) : state === null ? (
            <div className="text-center">
              <p className="text-lg text-neutral-300">
                {d.dateValue ? 'This plan isn’t for today.' : 'This day has no date.'} Run it from now?
              </p>
              <p className="mt-1 text-sm text-neutral-400">
                {d.drills.length} drills, ends about {to12h(Math.floor(nowSec / 60) + Math.round((practiceAt(d, 0).total || 0) / 60))}
              </p>
              <button onClick={startNow} className={`${bigButton} mx-auto mt-6 max-w-xs bg-brand-ink hover:bg-brand-ink-hover`}>
                <Play size={18} aria-hidden />
                Start practice now
              </button>
            </div>
          ) : state.phase === 'after' ? (
            <div className="text-center">
              <div className="text-3xl font-bold">That’s practice.</div>
              <p className="mt-2 text-neutral-300">{d.drills.length} drills done.</p>
              <button onClick={onClose} className={`${bigButton} mx-auto mt-6 max-w-xs bg-white/10 hover:bg-white/15`}>
                Close
              </button>
            </div>
          ) : (
            <>
              <div className="text-sm font-semibold tracking-wider text-neutral-400 uppercase">
                {state.phase === 'before' ? 'Starts in' : `Now · Drill ${state.index + 1} of ${d.drills.length}`}
              </div>
              {state.phase === 'before' ? (
                <div className="mt-1 text-7xl font-bold tracking-tight tabular-nums sm:text-8xl">{clock(state.secondsLeft)}</div>
              ) : (
                <>
                  <h2 className="mt-1 text-4xl leading-tight font-bold tracking-tight break-words sm:text-5xl">{current?.name || 'Untitled drill'}</h2>
                  {current?.notes && <p className="mt-2 text-lg whitespace-pre-line text-neutral-300">{current.notes}</p>}
                  <div className="mt-6 flex items-end justify-between gap-3">
                    <div className="text-7xl font-bold tracking-tight tabular-nums sm:text-8xl">{clock(state.secondsLeft)}</div>
                    <div className="pb-2 text-right text-sm text-neutral-400 tabular-nums">
                      {timeAt(state.startsAt)} – {timeAt(state.endsAt)}
                    </div>
                  </div>
                  <div className="mt-3 h-2 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-brand transition-[width] duration-1000 ease-linear"
                      style={{ width: `${((state.drillSeconds - state.secondsLeft) / state.drillSeconds) * 100}%` }}
                    />
                  </div>
                </>
              )}
            </>
          )}
        </div>

        {state && state.phase !== 'after' && d.drills.length > 0 && (
          <>
            <div className="flex gap-3">
              {state.phase === 'before' ? (
                <button onClick={startNow} className={`${bigButton} bg-brand-ink hover:bg-brand-ink-hover`}>
                  <Play size={18} aria-hidden />
                  Start now
                </button>
              ) : (
                <>
                  <button onClick={addMinute} className={`${bigButton} bg-white/10 hover:bg-white/15`}>
                    <Plus size={18} aria-hidden />1 min
                  </button>
                  <button onClick={nextDrill} className={`${bigButton} bg-brand-ink hover:bg-brand-ink-hover`}>
                    Next drill
                    <ChevronRight size={18} aria-hidden />
                  </button>
                </>
              )}
            </div>

            {(state.phase === 'before' ? d.drills : upcoming).length > 0 && (
              <div className="mt-6">
                <div className="mb-1 text-xs font-semibold tracking-wider text-neutral-400 uppercase">
                  {state.phase === 'before' ? 'Schedule' : 'Up next'}
                </div>
                <ul className="divide-y divide-white/10">
                  {(state.phase === 'before' ? d.drills : upcoming).map((dr, i) => {
                    const startsAt = state.phase === 'before' && i === 0 ? state.startsAt : cursor
                    if (!(state.phase === 'before' && i === 0)) cursor += Math.max(0, dr.dur) * 60
                    const first = state.phase === 'during' && i === 0
                    return (
                      <li key={dr.id} className={`flex items-baseline gap-3 py-2.5 ${first ? 'text-white' : 'text-neutral-300'}`}>
                        <span className="w-[4.5rem] shrink-0 text-sm text-neutral-400 tabular-nums">{timeAt(startsAt)}</span>
                        <span className={`flex-1 ${first ? 'text-lg font-semibold' : 'text-[15px]'}`}>{dr.name || 'Untitled drill'}</span>
                        <span className="text-sm text-neutral-400 tabular-nums">{dr.dur} min</span>
                      </li>
                    )
                  })}
                </ul>
              </div>
            )}
          </>
        )}
      </div>
    </div>,
    document.body,
  )
}
