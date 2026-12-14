import { useEffect, useMemo, useState } from 'react'
import { CalendarArrowUp, ChevronDown, Search, X } from 'lucide-react'
import { loadPastPractices, type PastPractice } from '../lib/supabase'
import { durationLabel, formatShortDate, totalMinutes } from '../lib/time'
import { usePlan } from '../state/PlanContext'
import type { DayPlan } from '../types'
import Modal from './Modal'
import { useConfirm } from '../state/ConfirmContext'

type Load = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; items: PastPractice[] }

const longDay = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })
}

/**
 * Every practice the plan has held (kept by the database), newest first. Coaches
 * can look one over and copy it into a current day, or move the whole week ahead.
 */
export default function PastPracticesModal({
  target,
  onClose,
  onCopy,
  onNextWeek,
}: {
  /** When opened from a day, copies go straight into that day. */
  target: number | null
  onClose: () => void
  onCopy: (source: DayPlan, into: number, label: string) => void
  onNextWeek: () => void
}) {
  const { plan } = usePlan()
  const confirm = useConfirm()
  const [load, setLoad] = useState<Load>({ kind: 'loading' })
  const [open, setOpen] = useState<string | null>(null)
  const [query, setQuery] = useState('')

  useEffect(() => {
    loadPastPractices()
      .then((items) => setLoad({ kind: 'ready', items }))
      .catch((e) => {
        console.error(e)
        const missing = /practice_archive|does not exist|schema cache/i.test(String(e?.message))
        setLoad({
          kind: 'error',
          message: missing
            ? 'Past practices aren’t set up yet. Run supabase/migrations/004_practice_archive.sql in Supabase to turn them on.'
            : 'Couldn’t load past practices. Check your connection and try again.',
        })
      })
  }, [])

  const q = query.trim().toLowerCase()
  const items = useMemo(() => {
    if (load.kind !== 'ready') return []
    if (!q) return load.items
    return load.items.filter(
      (p) =>
        p.day.focusText.toLowerCase().includes(q) ||
        p.day.dateDisplay.toLowerCase().includes(q) ||
        p.day.drills.some((d) => d.name.toLowerCase().includes(q)),
    )
  }, [load, q])

  // Ask before replacing a day that already has drills.
  const okToReplace = (into: number, from: string) =>
    !plan.days[into].drills.length ||
    confirm({
      title: `Replace Day ${into + 1}?`,
      message: `Day ${into + 1}’s drills and notes will be replaced with ${from}. Its date stays the same. You can undo right after.`,
      confirmLabel: 'Replace',
    })

  const copy = async (p: PastPractice, into: number) => {
    if (await okToReplace(into, `the practice from ${longDay(p.date)}`)) onCopy(p.day, into, longDay(p.date))
  }

  return (
    <Modal title="Past practices" onClose={onClose} className="flex max-h-[85vh] max-w-[560px] flex-col sm:w-[92vw]">
      <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-1">
        <h2 className="text-lg font-semibold">{target === null ? 'Past practices' : `Copy a past practice into Day ${target + 1}`}</h2>
        <button onClick={onClose} aria-label="Close" className="-mr-1.5 flex rounded-lg p-1.5 text-neutral-500 transition-colors hover:bg-paper hover:text-ink">
          <X size={18} aria-hidden />
        </button>
      </div>
      <p className="px-5 pb-3 text-xs text-neutral-500">Every dated practice is kept here when it’s saved, even after its day moves on.</p>

      {target === null && (
        <div className="mx-5 mb-3 flex items-center gap-3 rounded-xl bg-brand-wash px-4 py-3">
          <CalendarArrowUp size={20} className="shrink-0 text-brand-ink" aria-hidden />
          <p className="flex-1 text-[13px] text-ink">
            <strong className="font-semibold">Start next week:</strong> move all {plan.days.length} days 7 days ahead and keep the drills. This
            week stays here.
          </p>
          <button onClick={onNextWeek} className="shrink-0 rounded-lg bg-brand-ink px-3 py-1.5 text-[13px] font-semibold text-white hover:bg-brand-ink-hover pointer-coarse:py-2.5">
            Next week
          </button>
        </div>
      )}

      {target !== null && plan.days.some((d, i) => i !== target && d.drills.length > 0) && (
        <div className="flex flex-wrap items-center gap-2 px-5 pb-3">
          <span className="label mr-1">This week</span>
          {plan.days.map((d, i) =>
            i === target || !d.drills.length ? null : (
              <button
                key={i}
                onClick={async () => {
                  if (await okToReplace(target, `Day ${i + 1}’s`)) onCopy(d, target, `Day ${i + 1}`)
                }}
                className="btn-quiet"
              >
                Copy Day {i + 1}
              </button>
            ),
          )}
        </div>
      )}

      <div className="px-5 pb-3">
        <label className="flex items-center gap-2 rounded-lg border border-line px-3 focus-within:border-brand">
          <Search size={16} className="text-neutral-400" aria-hidden />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by drill, focus or date…"
            aria-label="Search past practices"
            className="min-w-0 flex-1 bg-transparent py-2 text-[15px] outline-none placeholder:text-neutral-400"
          />
        </label>
      </div>

      <div className="min-h-24 overflow-y-auto border-t border-line">
        {load.kind === 'loading' && <p className="animate-breathe px-5 py-6 text-sm text-neutral-500">Loading…</p>}
        {load.kind === 'error' && <p className="px-5 py-6 text-sm text-brick">{load.message}</p>}
        {load.kind === 'ready' && items.length === 0 && (
          <p className="px-5 py-6 text-sm text-neutral-500">
            {q ? 'No practices match that search.' : 'No past practices yet. Each dated day is kept here once the plan is saved.'}
          </p>
        )}
        <ul>
          {items.map((p) => {
            const key = `${p.date}:${p.slot}`
            const expanded = open === key
            return (
              <li key={key} className="border-b border-line">
                <div className="flex items-center gap-3 px-5 py-3">
                  <button
                    onClick={() => setOpen(expanded ? null : key)}
                    aria-expanded={expanded}
                    className="flex min-w-0 flex-1 items-center gap-2 text-left"
                  >
                    <ChevronDown size={16} className={`shrink-0 text-neutral-400 transition-transform duration-200 ${expanded ? '' : '-rotate-90'}`} aria-hidden />
                    <span className="min-w-0">
                      <span className="block text-[15px] font-medium text-ink">{longDay(p.date)}</span>
                      <span className="block truncate text-xs text-neutral-500">
                        {p.day.drills.length} drills · {durationLabel(totalMinutes(p.day))}
                        {p.day.focusText ? ` · ${p.day.focusText}` : ''}
                      </span>
                    </span>
                  </button>
                  {target !== null ? (
                    <button onClick={() => copy(p, target)} className="btn-quiet shrink-0">
                      Copy in
                    </button>
                  ) : (
                    <select
                      aria-label={`Copy ${longDay(p.date)} into a day`}
                      value=""
                      onChange={(e) => e.target.value && copy(p, Number(e.target.value))}
                      className="btn-quiet shrink-0 cursor-pointer appearance-none pr-3"
                    >
                      <option value="">Copy to…</option>
                      {plan.days.map((d, i) => (
                        <option key={i} value={i}>
                          Day {i + 1}
                          {d.dateValue ? ` (${formatShortDate(d.dateValue)})` : ''}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                {expanded && (
                  <div className="animate-row-in px-5 pb-3 pl-12">
                    {p.day.overallNote && <p className="mb-1.5 text-[13px] font-semibold text-brick">{p.day.overallNote}</p>}
                    <ol className="text-[13px] text-neutral-600">
                      {p.day.drills.map((d) => (
                        <li key={d.id} className="flex justify-between gap-3 py-0.5">
                          <span className="truncate">{d.name || 'Untitled drill'}</span>
                          <span className="shrink-0 tabular-nums text-neutral-400">{d.dur} min</span>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      </div>
    </Modal>
  )
}
