import { useEffect, useState } from 'react'
import { AlertTriangle, Clock, Download, Plus, Quote, Target } from 'lucide-react'
import { usePlan } from '../state/PlanContext'
import { useToast } from '../state/ToastContext'
import { drillSlots, durationLabel, formatLongDate, parseStartInput, startMinutes, to12h, totalMinutes } from '../lib/time'
import AutoTextarea from './AutoTextarea'
import DrillTable from './DrillTable'

export default function DayPanel({ day, onAddDrill }: { day: number; onAddDrill: () => void }) {
  const { plan, updateDay } = usePlan()
  const toast = useToast()
  const d = plan.days[day]
  const slots = drillSlots(d)
  const total = durationLabel(totalMinutes(d))
  const end = slots.length ? slots[slots.length - 1].end : null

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
    <section aria-label={`Day ${day + 1}`} className="flex flex-col gap-3">
      {/* When, how long, and the focus */}
      <div className="card overflow-hidden">
        <div className="flex items-start gap-3 border-l-4 border-brand px-4 pt-3.5 pb-3">
          <div className="min-w-0 flex-1">
            <div className="label">Day {day + 1}</div>
            <h2 className="text-xl leading-tight font-bold tracking-tight text-ink">{d.dateDisplay || 'Pick a date'}</h2>
            <input
              type="date"
              aria-label={`Day ${day + 1} date`}
              value={d.dateValue}
              onChange={(e) => {
                const v = e.target.value
                if (!v) return
                updateDay(day, (x) => {
                  x.dateValue = v
                  x.dateDisplay = formatLongDate(v)
                })
              }}
              className="mt-1 cursor-pointer border-0 border-b border-transparent bg-transparent py-0.5 text-[13px] text-neutral-500 [color-scheme:light] outline-none transition-colors duration-150 hover:border-neutral-200 hover:text-ink focus:border-brand"
            />
          </div>
          <button onClick={download} title={`Download Day ${day + 1} PDF`} aria-label={`Download Day ${day + 1} PDF`} className="btn-quiet shrink-0">
            <Download size={15} aria-hidden />
            PDF
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line px-4 py-2.5">
          <label className="flex items-center gap-2">
            <span className="label">Starts</span>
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
          <div className="flex rounded-full bg-paper p-0.5" role="group" aria-label="AM or PM">
            {(['AM', 'PM'] as const).map((ap) => (
              <button
                key={ap}
                aria-pressed={d.startAmPm === ap}
                onClick={() => updateDay(day, (x) => void (x.startAmPm = ap))}
                className={`rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors duration-200 pointer-coarse:px-3.5 pointer-coarse:py-2 ${
                  d.startAmPm === ap ? 'bg-ink text-white' : 'text-neutral-500 hover:text-ink'
                }`}
              >
                {ap}
              </button>
            ))}
          </div>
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
        </div>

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
      </div>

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
            No drills yet. Add one from the library to start the schedule.
          </p>
        )}
        <button
          onClick={onAddDrill}
          className="flex w-full items-center justify-center gap-1.5 border-t border-line py-3 text-sm font-semibold text-brand-ink transition-colors duration-150 hover:bg-brand-wash"
        >
          <Plus size={16} aria-hidden />
          Add drill
        </button>
      </div>
    </section>
  )
}
