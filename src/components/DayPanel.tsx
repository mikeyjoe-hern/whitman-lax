import { useEffect, useState } from 'react'
import { AlertTriangle, Clock, Copy, Download, Moon, Play, Quote, Target } from 'lucide-react'
import { usePlan } from '../state/PlanContext'
import { useToast } from '../state/ToastContext'
import { drillSlots, durationLabel, parseStartInput, startMinutes, to12h, totalMinutes } from '../lib/time'
import { WEEKDAYS, todayIso } from '../lib/week'
import type { DayKind } from '../types'
import GameCard from './GameCard'
import AutoTextarea from './AutoTextarea'
import DrillTable from './DrillTable'
import QuickAdd from './QuickAdd'
import PracticeMode from './PracticeMode'

const KINDS: [DayKind, string][] = [
  ['practice', 'Practice'],
  ['game', 'Game'],
  ['off', 'Off'],
]

export default function DayPanel({ day, onAddDrill, onCopyFrom }: { day: number; onAddDrill: () => void; onCopyFrom: () => void }) {
  const { plan, updateDay } = usePlan()
  const toast = useToast()
  const d = plan.days[day]
  const slots = drillSlots(d)
  const total = durationLabel(totalMinutes(d))
  const end = slots.length ? slots[slots.length - 1].end : null
  const name = WEEKDAYS[day]
  const isToday = d.dateValue === todayIso()

  const [running, setRunning] = useState(false)

  // Start time is committed on blur / Enter so half-typed times don't jump around.
  const [startDraft, setStartDraft] = useState(d.startTime)
  useEffect(() => setStartDraft(d.startTime), [d.startTime])
  const startValid = parseStartInput(startDraft) !== null
  const commitStart = () => {
    const parsed = parseStartInput(startDraft)
    if (!parsed) {
      setStartDraft(d.startTime)
      if (startDraft.trim() !== d.startTime) toast('Use a start time like 4:00 or 4:30pm')
      return
    }
    setStartDraft(parsed.time)
    updateDay(day, (x) => {
      x.startTime = parsed.time
      if (parsed.ampm) x.startAmPm = parsed.ampm
    })
  }

  async function download() {
    const { downloadDayPdf } = await import('../lib/pdf')
    try {
      await downloadDayPdf(plan, day)
    } catch (e) {
      console.error(e)
      toast('Could not create the PDF')
    }
  }

  return (
    <section aria-label={name} className="flex flex-col gap-3">
      {/* Which day, what kind of day, and when */}
      <div className="card overflow-hidden">
        <div className={`flex items-start gap-3 border-l-4 px-4 pt-3.5 pb-3 ${d.kind === 'game' ? 'border-brick' : d.kind === 'off' ? 'border-neutral-300' : 'border-brand'}`}>
          <div className="min-w-0 flex-1">
            <div className="label flex items-center gap-1.5">
              {name}
              {isToday && <span className="rounded-full bg-brand-wash px-1.5 py-px text-[11px] font-semibold tracking-normal text-brand-ink normal-case">Today</span>}
            </div>
            <h2 className="text-xl leading-tight font-bold tracking-tight text-ink">{d.dateDisplay.replace(/^\w+, /, '')}</h2>
          </div>
          <div className="flex shrink-0 gap-2">
            {d.kind === 'practice' && (
              <button onClick={onCopyFrom} title={`Copy another day or a past practice into ${name}`} aria-label={`Copy into ${name}`} className="btn-quiet">
                <Copy size={15} aria-hidden />
                <span className="hidden sm:inline">Copy</span>
              </button>
            )}
            {d.kind !== 'off' && (
              <button onClick={download} title={`Download ${name} PDF`} aria-label={`Download ${name} PDF`} className="btn-quiet">
                <Download size={15} aria-hidden />
                <span className="max-[400px]:sr-only">PDF</span>
              </button>
            )}
            {d.kind === 'practice' && (
              <button
                onClick={() => setRunning(true)}
                title="Run practice: live drill, countdown and what's next"
                className="inline-flex items-center gap-1.5 rounded-lg bg-brand-ink px-3 py-1.5 text-[13px] font-semibold text-white transition-colors hover:bg-brand-ink-hover pointer-coarse:py-2.5"
              >
                <Play size={15} aria-hidden />
                Run
              </button>
            )}
          </div>
        </div>

        <div className="border-t border-line px-4 py-2.5">
          <div role="radiogroup" aria-label={`What is ${name}?`} className="flex gap-1 rounded-lg bg-paper p-1">
            {KINDS.map(([k, label]) => (
              <button
                key={k}
                role="radio"
                aria-checked={d.kind === k}
                onClick={() => updateDay(day, (x) => void (x.kind = k))}
                className={`flex-1 rounded-md px-3 py-1.5 text-[13px] font-semibold transition-all duration-200 pointer-coarse:py-2 ${
                  d.kind === k ? 'bg-white text-ink shadow-[0_1px_3px_rgba(0,0,0,.12)]' : 'text-neutral-500 hover:text-ink'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {d.kind !== 'off' && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line px-4 py-2.5">
          <label className="flex items-center gap-2">
            <span className="label">{d.kind === 'game' ? 'Game time' : 'Starts'}</span>
            <input
              value={startDraft}
              onChange={(e) => setStartDraft(e.target.value)}
              onBlur={commitStart}
              onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
              aria-invalid={!startValid}
              inputMode="text"
              placeholder="4:00"
              className={`field w-14 text-[15px] font-semibold tabular-nums ${startValid ? 'text-ink' : 'border-brick! text-brick'}`}
            />
          </label>
          {/* PM is the norm; one tap switches for the rare morning start. */}
          <button
            onClick={() => updateDay(day, (x) => void (x.startAmPm = x.startAmPm === 'PM' ? 'AM' : 'PM'))}
            title={`Switch to ${d.startAmPm === 'PM' ? 'AM' : 'PM'}`}
            aria-label={`${d.startAmPm}, switch to ${d.startAmPm === 'PM' ? 'AM' : 'PM'}`}
            className="-ml-1 rounded-md px-1.5 py-0.5 text-[13px] font-semibold text-neutral-500 transition-colors hover:bg-paper hover:text-ink pointer-coarse:px-2.5 pointer-coarse:py-2"
          >
            {d.startAmPm}
          </button>
          {d.kind === 'practice' && (
          <span className="ml-auto flex items-center gap-1.5 text-[13px] text-neutral-600 tabular-nums">
            <Clock size={14} className="text-neutral-400" aria-hidden />
            <span>
              <span className="font-semibold text-ink">{to12h(startMinutes(d))}</span>
              {end && (
                <>
                  {' – '}
                  <span className="font-semibold text-ink">{end}</span>
                </>
              )}
              {' · '}
              {total}
            </span>
          </span>
          )}
        </div>
        )}

        {d.kind === 'practice' && (
        <label className="flex items-center gap-2 border-t border-line px-4 py-2.5">
          <Target size={15} className="shrink-0 text-brand" aria-hidden />
          <span className="label">Focus</span>
          <input
            value={d.focusText}
            spellCheck={false}
            placeholder="What’s today about?"
            onChange={(e) => updateDay(day, (x) => void (x.focusText = e.target.value))}
            className="field min-w-0 flex-1 text-[15px] font-semibold text-ink placeholder:font-normal placeholder:text-neutral-400"
          />
        </label>
        )}
      </div>

      {d.kind === 'game' && <GameCard day={day} />}

      {d.kind === 'off' && (
        <div className="card flex flex-col items-center gap-2 px-4 py-6 text-center">
          <Moon size={22} className="text-neutral-300" aria-hidden />
          <p className="text-base font-semibold text-ink">No practice</p>
          <AutoTextarea
            aria-label={`${name} note`}
            value={d.coachNotes}
            placeholder="Add a note (film at 3, lift, rest day)…"
            onChange={(v) => updateDay(day, (x) => void (x.coachNotes = v))}
            className="w-full max-w-sm text-center text-[15px] text-slate placeholder:text-neutral-400"
          />
        </div>
      )}

      {d.kind === 'practice' && (
      <>

      {/* Notes for the staff */}
      <div className="card flex flex-col gap-3 px-4 py-3">
        <label className="block">
          <span className="label">Coach notes</span>
          <AutoTextarea
            value={d.coachNotes}
            placeholder="Notes for the staff…"
            onChange={(v) => updateDay(day, (x) => void (x.coachNotes = v))}
            className="mt-1 text-[15px] text-slate placeholder:text-neutral-400"
          />
        </label>
        <label
          className={`block rounded-lg px-3 py-2 transition-colors duration-200 ${
            d.overallNote.trim() ? 'bg-[#fff3f1]' : 'bg-paper'
          }`}
        >
          <span className={`label flex items-center gap-1.5 ${d.overallNote.trim() ? 'text-brick' : ''}`}>
            <AlertTriangle size={13} aria-hidden />
            Overall note
          </span>
          <AutoTextarea
            value={d.overallNote}
            placeholder="Anything everyone must know (who leaves early, schedule changes)…"
            onChange={(v) => updateDay(day, (x) => void (x.overallNote = v))}
            className="mt-0.5 text-[15px] font-semibold text-brick placeholder:font-normal placeholder:text-neutral-400"
          />
        </label>
        <div className="flex gap-2">
          <Quote size={15} className="mt-0.5 shrink-0 text-neutral-300" aria-hidden />
          <AutoTextarea
            aria-label="Practice quote"
            placeholder="Add a quote of the day…"
            value={d.pquote}
            onChange={(v) => updateDay(day, (x) => void (x.pquote = v))}
            className="text-[15px] text-slate italic placeholder:text-neutral-400"
          />
        </div>
      </div>

      {/* Drills */}
      <div className="card overflow-hidden">
        <div className="flex items-baseline justify-between gap-2 px-4 pt-3 pb-2">
          <h3 className="text-base font-semibold text-ink">Drill schedule</h3>
          <span className="text-[13px] text-neutral-500 tabular-nums">
            {d.drills.length} {d.drills.length === 1 ? 'drill' : 'drills'} · {total}
          </span>
        </div>
        {d.drills.length ? (
          <DrillTable day={day} slots={slots} />
        ) : (
          <p className="border-t border-line px-4 py-6 text-center text-sm text-neutral-500">
            No drills yet. Type a drill name below, or browse the library.
          </p>
        )}
        <QuickAdd day={day} onBrowse={onAddDrill} />
      </div>
      </>
      )}
      {running && <PracticeMode day={day} onClose={() => setRunning(false)} />}
    </section>
  )
}
