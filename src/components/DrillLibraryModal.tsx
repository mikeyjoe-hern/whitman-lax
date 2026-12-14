import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { WEEKDAYS, WEEKDAYS_SHORT } from '../lib/week'
import { Check, Plus, Search, X } from 'lucide-react'
import { usePlan } from '../state/PlanContext'
import { useToast } from '../state/ToastContext'
import { DRILL_TYPES, type LibraryDrill } from '../types'
import Modal from './Modal'

const nameKey = (n: string) => n.trim().toLowerCase()
/** How long an added row shows "Added" before it slides out of the list. */
const FLASH_MS = 650
const COLLAPSE_MS = 260

type Added = { lid: number; drillId: number; name: string }

export default function DrillLibraryModal({ day, onClose }: { day: number; onClose: () => void }) {
  const { plan, update } = usePlan()
  const toast = useToast()
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)
  const [showAdded, setShowAdded] = useState(false)
  // Rows just tapped: 'flash' shows the green check, 'leaving' collapses the row.
  const [leaving, setLeaving] = useState<Map<number, 'flash' | 'leaving'>>(new Map())
  // Drills added while this window is open, for the tray (newest first) and undo.
  const [added, setAdded] = useState<Added[]>([])
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])

  const inDay = useMemo(() => new Set(plan.days[day].drills.map((d) => nameKey(d.name))), [plan.days, day])

  const { sections, hiddenCount } = useMemo(() => {
    const q = query.trim().toLowerCase()
    let hidden = 0
    const visible = (d: LibraryDrill) => {
      if (q && !d.name.toLowerCase().includes(q)) return false
      if (showAdded || leaving.has(d.lid) || !inDay.has(nameKey(d.name))) return true
      hidden++
      return false
    }
    const byName = (a: LibraryDrill, b: LibraryDrill) => a.name.localeCompare(b.name)
    const known = new Set<string>(DRILL_TYPES)
    const groups = DRILL_TYPES.map((type) => ({
      type: type as string,
      drills: plan.drillLibrary.filter((d) => d.type === type && visible(d)).sort(byName),
    }))
    groups.push({
      type: 'Other',
      drills: plan.drillLibrary.filter((d) => !known.has(d.type) && visible(d)).sort(byName),
    })
    return { sections: groups.filter((g) => g.drills.length), hiddenCount: hidden }
  }, [plan.drillLibrary, query, inDay, showAdded, leaving])

  const setPhase = (lid: number, phase: 'flash' | 'leaving' | null) =>
    setLeaving((m) => {
      const next = new Map(m)
      if (phase) next.set(lid, phase)
      else next.delete(lid)
      return next
    })

  function addToDay(entry: LibraryDrill) {
    if (leaving.get(entry.lid) === 'flash') return // double tap
    let drillId = -1
    update((p) => {
      const d = p.days[day]
      drillId = d.nextId++
      d.drills.push({ id: drillId, dur: entry.dur, name: entry.name, notes: '' })
    })
    setAdded((a) => [...a, { lid: entry.lid, drillId, name: entry.name }])
    navigator.vibrate?.(12)
    // When "show added" is on the row stays, so only flash it.
    setPhase(entry.lid, 'flash')
    timers.current.push(
      window.setTimeout(() => {
        setPhase(entry.lid, 'leaving')
        timers.current.push(window.setTimeout(() => setPhase(entry.lid, null), COLLAPSE_MS))
      }, FLASH_MS),
    )
  }

  function undoAdd(item: Added) {
    update((p) => {
      const d = p.days[day]
      d.drills = d.drills.filter((x) => x.id !== item.drillId)
    })
    setAdded((a) => a.filter((x) => x.drillId !== item.drillId))
    setPhase(item.lid, null)
  }

  function removeFromLibrary(entry: LibraryDrill) {
    let index = -1
    update((p) => {
      index = p.drillLibrary.findIndex((d) => d.lid === entry.lid)
      p.drillLibrary = p.drillLibrary.filter((d) => d.lid !== entry.lid)
    })
    toast(`Removed "${entry.name}" from library`, {
      label: 'Undo',
      onClick: () =>
        update((p) => {
          if (!p.drillLibrary.some((d) => d.lid === entry.lid)) p.drillLibrary.splice(Math.max(0, index), 0, { ...entry })
        }),
    })
  }

  if (adding) return <NewDrillModal onClose={() => setAdding(false)} />

  const addedMinutes = added.reduce((t, a) => t + (plan.days[day].drills.find((d) => d.id === a.drillId)?.dur ?? 0), 0)

  return (
    <Modal title="Add Drill to Schedule" onClose={onClose} className="flex max-h-[85vh] max-w-[560px] flex-col sm:w-[90vw]">
      <div className="flex items-center justify-between px-5 pt-4 pb-3">
        <h2 className="text-lg font-semibold">Add a drill to {WEEKDAYS[day]}</h2>
        <button onClick={onClose} aria-label="Close" className="-mr-1.5 flex rounded-lg p-1.5 text-neutral-500 transition-colors hover:bg-paper hover:text-ink">
          <X size={18} aria-hidden />
        </button>
      </div>
      <div className="flex shrink-0 items-center gap-2 px-5 pb-3">
        <label className="flex flex-1 items-center gap-2 rounded-lg border border-line bg-paper px-3 transition-colors focus-within:border-brand focus-within:bg-white">
          <Search size={16} className="text-neutral-400" aria-hidden />
          <input
            autoFocus
            type="search"
            aria-label="Search drills"
            placeholder="Search drills…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            className="min-w-0 flex-1 bg-transparent py-2 text-[15px] outline-none placeholder:text-neutral-400"
          />
        </label>
        <button onClick={() => setAdding(true)} aria-label="New drill" className="btn-quiet shrink-0 whitespace-nowrap max-sm:px-2.5">
          <Plus size={15} aria-hidden />
          <span className="hidden sm:inline">New drill</span>
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto border-t border-line">
        {sections.length === 0 && (
          <div className="p-6 text-center text-sm text-neutral-500">
            {query.trim() ? <>No drills match “{query}”.</> : <>Every library drill is already in {WEEKDAYS[day]}.</>}
          </div>
        )}
        {sections.map((s) => (
          <div key={s.type}>
            <div className="label sticky top-0 z-[1] border-b border-line bg-paper px-5 py-1.5">
              {s.type}
            </div>
            {s.drills.map((d) => {
              const phase = leaving.get(d.lid)
              const already = inDay.has(nameKey(d.name))
              const collapse = phase === 'leaving' && !showAdded
              return (
                <div
                  key={d.lid}
                  className={`grid transition-[grid-template-rows,opacity] ease-out ${collapse ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr]'}`}
                  style={{ transitionDuration: `${COLLAPSE_MS}ms` }}
                >
                  <div className="overflow-hidden">
                    <div
                      className={`group flex items-center gap-1 border-b border-line transition-colors duration-200 ${
                        phase ? 'bg-emerald-50 shadow-[inset_3px_0_0_var(--color-emerald-600)]' : 'hover:bg-brand-wash/60'
                      }`}
                    >
                      <button
                        onClick={() => addToDay(d)}
                        disabled={!!phase}
                        className="flex min-w-0 flex-1 items-center gap-3 py-2.5 pl-5 text-left pointer-coarse:py-3.5"
                        aria-label={phase ? `${d.name} added` : already ? `Add ${d.name} again` : `Add ${d.name}`}
                      >
                        <span className={`min-w-0 flex-1 truncate text-[15px] ${already && !phase ? 'text-neutral-500' : ''}`}>{d.name}</span>
                        {phase ? (
                          <span className="animate-dot-in flex items-center gap-1 rounded-full bg-emerald-600 py-1 pr-2.5 pl-2 text-[13px] font-semibold whitespace-nowrap text-white">
                            <Check size={15} strokeWidth={3} aria-hidden />
                            Added
                          </span>
                        ) : (
                          <>
                            {already && <span className="text-[12px] whitespace-nowrap text-neutral-500">In {WEEKDAYS_SHORT[day]}</span>}
                            <span className="text-[13px] whitespace-nowrap text-neutral-500 tabular-nums">{d.dur} min</span>
                            <span className="flex size-7 shrink-0 items-center justify-center rounded-full border border-line text-neutral-500 transition-colors group-hover:border-brand group-hover:bg-brand group-hover:text-white">
                              <Plus size={15} aria-hidden />
                            </span>
                          </>
                        )}
                      </button>
                      <button
                        onClick={() => removeFromLibrary(d)}
                        title="Remove from library"
                        aria-label={`Remove ${d.name} from library`}
                        className={`mr-3 flex rounded-md p-1 text-neutral-400 transition-[color,opacity,background-color] hover:bg-[#fff3f1] hover:text-brick pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:p-2.5 ${phase ? 'invisible' : ''}`}
                      >
                        <X size={15} aria-hidden />
                      </button>
                    </div>
                  </div>
                </div>
              )
            })}
          </div>
        ))}
        {(hiddenCount > 0 || showAdded) && (
          <button
            onClick={() => setShowAdded((v) => !v)}
            className="w-full px-5 py-3 text-center text-[13px] font-medium text-brand-ink transition-colors hover:bg-paper"
          >
            {showAdded ? `Hide drills already in ${WEEKDAYS[day]}` : `Show ${hiddenCount} already in ${WEEKDAYS[day]}`}
          </button>
        )}
      </div>
      <div className="shrink-0 border-t border-line bg-paper px-5 py-3" aria-live="polite">
        {added.length === 0 ? (
          <p className="text-xs text-neutral-500">Tap a drill to add it to {WEEKDAYS[day]}. You can add several before closing.</p>
        ) : (
          <div className="flex items-center gap-3">
            <div className="min-w-0 flex-1">
              <p key={added.length} className="animate-dot-in flex items-center gap-1.5 text-[13px] font-semibold text-emerald-700">
                <Check size={15} strokeWidth={2.5} aria-hidden />
                {added.length} added to {WEEKDAYS[day]} · +{addedMinutes} min
              </p>
              <ul className="mt-1.5 flex gap-1.5 overflow-x-auto [scrollbar-width:none]">
                {[...added].reverse().map((a) => (
                  <li key={a.drillId} className="animate-row-in flex shrink-0 items-center gap-1 rounded-full border border-line bg-white py-0.5 pr-1 pl-2.5 text-[12px] text-slate">
                    <span className="max-w-[10rem] truncate">{a.name}</span>
                    <button
                      onClick={() => undoAdd(a)}
                      aria-label={`Undo adding ${a.name}`}
                      title="Undo"
                      className="flex rounded-full p-0.5 text-neutral-400 transition-colors hover:bg-paper hover:text-brick pointer-coarse:p-1.5"
                    >
                      <X size={13} aria-hidden />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            <button onClick={onClose} className="shrink-0 rounded-lg bg-brand-ink px-4 py-2 text-[13px] font-semibold text-white transition-colors hover:bg-brand-ink-hover">
              Done
            </button>
          </div>
        )}
      </div>
    </Modal>
  )
}

function NewDrillModal({ onClose }: { onClose: () => void }) {
  const { update } = usePlan()
  const toast = useToast()
  const [name, setName] = useState('')
  const [dur, setDur] = useState('')
  const [type, setType] = useState<string>(DRILL_TYPES[0])

  function submit(e: FormEvent) {
    e.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    update((p) => {
      p.drillLibrary.push({ lid: p.nextLid++, name: trimmed, dur: Math.max(1, parseInt(dur, 10) || 10), type })
    })
    toast(`"${trimmed}" added to library`)
    onClose()
  }

  const label = 'mb-4 block text-[13px] font-medium text-slate'
  const input =
    'mt-1 w-full rounded-lg border border-line bg-paper px-3 py-2 text-[15px] text-ink outline-none transition-colors focus:border-brand focus:bg-white'

  return (
    <Modal title="Add to Drill Library" onClose={onClose} className="px-6 py-5 sm:w-[420px]">
      <form onSubmit={submit}>
        <h2 className="mb-4 text-lg font-semibold">New library drill</h2>
        <label className={label}>
          Drill name
          <input autoFocus required className={input} placeholder="e.g. 4v3 Transition" value={name} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className={label}>
          Category
          <select className={input} value={type} onChange={(e) => setType(e.target.value)}>
            {[...DRILL_TYPES, 'Other'].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
        <label className={label}>
          Usual length (minutes)
          <input type="number" min={1} max={120} className={input} placeholder="10" value={dur} onChange={(e) => setDur(e.target.value)} />
        </label>
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="btn-quiet"
          >
            Cancel
          </button>
          <button type="submit" className="rounded-lg bg-brand-ink px-4 py-1.5 text-[13px] font-semibold text-white transition-colors hover:bg-brand-ink-hover">
            Add to library
          </button>
        </div>
      </form>
    </Modal>
  )
}
