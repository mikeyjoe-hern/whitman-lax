import { useEffect, useState } from 'react'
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
  const end = slots.length ? slots[slots.length - 1].end : '—'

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
    <section aria-label={`Day ${day + 1}`}>
      {/* Date */}
      <div className="mb-3 flex flex-wrap items-center gap-x-3 gap-y-1.5 border border-l-4 border-line border-l-brand bg-white px-3.5 py-3">
        <div className="min-w-0 flex-1">
          <span className="block text-[9px] font-bold tracking-[.18em] text-neutral-400 uppercase">Day {day + 1}</span>
          <span className="block text-[1.3em] leading-tight font-bold tracking-wide text-ink uppercase">
            {d.dateDisplay || 'Pick a date'}
          </span>
        </div>
        <button
          onClick={download}
          title={`Download Day ${day + 1} PDF`}
          className="shrink-0 border border-line px-2.5 py-1 text-[10px] font-bold tracking-[.12em] text-slate uppercase transition-colors duration-150 hover:border-brand hover:text-brand pointer-coarse:py-2"
        >
          ↓ PDF
        </button>
        <div className="basis-full sm:basis-auto">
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
            className="cursor-pointer border-0 border-b border-transparent bg-transparent py-0.5 text-[11px] tracking-wider text-neutral-500 [color-scheme:light] outline-none transition-colors duration-150 hover:border-neutral-200 hover:text-ink focus:border-brand"
          />
        </div>
      </div>

      {/* Notes */}
      <div className="mb-3 rounded-[3px] border-4 border-line bg-paper px-3.5 py-2.5">
        <label className="mb-1 block text-[9px] font-bold tracking-[.14em] text-brand uppercase">
          Coach Notes
          <AutoTextarea
            value={d.coachNotes}
            onChange={(v) => updateDay(day, (x) => void (x.coachNotes = v))}
            className="mt-1 text-xs leading-normal font-light tracking-normal text-slate normal-case"
          />
        </label>
        <hr className="my-2 border-0 border-t border-dashed border-line" />
        <label className="block text-[9px] font-bold tracking-[.14em] text-brick uppercase">
          Overall Note
          <AutoTextarea
            value={d.overallNote}
            onChange={(v) => updateDay(day, (x) => void (x.overallNote = v))}
            className="mt-1 text-[13px] font-bold tracking-wide text-brick uppercase"
          />
        </label>
      </div>

      {/* Focus + total */}
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <label className="inline-flex items-center gap-1.5 bg-brand px-3 py-1 text-[11px] tracking-widest text-white uppercase">
          <span className="text-[9px] opacity-70">Focus:</span>
          <input
            value={d.focusText}
            spellCheck={false}
            onChange={(e) => updateDay(day, (x) => void (x.focusText = e.target.value))}
            size={Math.max(6, d.focusText.length + 1)}
            className="field border-white/40 bg-transparent tracking-widest uppercase focus:border-white"
          />
        </label>
        <div className="inline-flex items-center gap-1.5 bg-ink px-3 py-1 text-[11px] tracking-widest text-white uppercase">
          <span className="text-[9px] opacity-70">Total:</span>
          <span className="font-medium">{total}</span>
        </div>
      </div>

      {/* Quote */}
      <AutoTextarea
        aria-label="Practice quote"
        placeholder="Add a quote…"
        value={d.pquote}
        onChange={(v) => updateDay(day, (x) => void (x.pquote = v))}
        className="mb-2.5 border-l-4! border-solid! border-brick! bg-slate! px-3.5 py-2 text-[13px] font-light text-white italic placeholder:text-neutral-400 focus:border-brand!"
      />

      {/* Start time */}
      <div className="mb-2.5 flex flex-wrap items-center gap-2 border border-line bg-white px-3 py-2">
        <label className="flex items-center gap-2 text-[9px] font-bold tracking-[.14em] whitespace-nowrap text-neutral-500 uppercase">
          Starts
          <input
            value={startDraft}
            onChange={(e) => setStartDraft(e.target.value)}
            onBlur={commitStart}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            aria-invalid={!startValid}
            inputMode="text"
            placeholder="4:00"
            className={`field w-17 text-[13px] font-normal tracking-wider tabular-nums ${
              startValid ? 'text-ink' : 'border-brick! text-brick'
            }`}
          />
        </label>
        <div className="flex rounded-full bg-paper p-0.5" role="group" aria-label="AM or PM">
          {(['AM', 'PM'] as const).map((ap) => (
            <button
              key={ap}
              aria-pressed={d.startAmPm === ap}
              onClick={() => updateDay(day, (x) => void (x.startAmPm = ap))}
              className={`rounded-full px-2.5 py-0.5 text-[10px] tracking-wider transition-colors duration-200 pointer-coarse:px-3.5 pointer-coarse:py-2 ${
                d.startAmPm === ap ? 'bg-ink text-white' : 'text-neutral-500 hover:text-ink'
              }`}
            >
              {ap}
            </button>
          ))}
        </div>
        <span className="ml-auto text-[11px] tracking-wide text-neutral-500 tabular-nums">
          <strong className="text-ink">{to12h(startMinutes(d))}</strong> → <strong className="text-ink">{end}</strong>
          &nbsp;·&nbsp;{total}
        </span>
      </div>

      <h2 className="mb-1 border-b-2 border-brand pb-1.5 text-[13px] font-bold tracking-[.16em] uppercase">Drill Schedule</h2>
      <DrillTable day={day} slots={slots} />
      <button
        onClick={onAddDrill}
        className="mt-2 flex w-full items-center gap-2 border border-dashed border-neutral-300 px-4 py-2.5 text-xs tracking-widest text-neutral-400 uppercase transition-colors duration-150 hover:border-brand hover:bg-brand-wash hover:text-brand"
      >
        + Add Drill
      </button>
    </section>
  )
}
