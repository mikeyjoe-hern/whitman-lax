import { useMemo, useState, type FormEvent } from 'react'
import { WEEKDAYS } from '../lib/week'
import { Plus, Search, X } from 'lucide-react'
import { usePlan } from '../state/PlanContext'
import { useToast } from '../state/ToastContext'
import { DRILL_TYPES, type LibraryDrill } from '../types'
import Modal from './Modal'

export default function DrillLibraryModal({ day, onClose }: { day: number; onClose: () => void }) {
  const { plan, update } = usePlan()
  const toast = useToast()
  const [query, setQuery] = useState('')
  const [adding, setAdding] = useState(false)

  const sections = useMemo(() => {
    const q = query.trim().toLowerCase()
    const match = (d: LibraryDrill) => !q || d.name.toLowerCase().includes(q)
    const byName = (a: LibraryDrill, b: LibraryDrill) => a.name.localeCompare(b.name)
    const known = new Set<string>(DRILL_TYPES)
    const groups = DRILL_TYPES.map((type) => ({
      type: type as string,
      drills: plan.drillLibrary.filter((d) => d.type === type && match(d)).sort(byName),
    }))
    groups.push({
      type: 'Other',
      drills: plan.drillLibrary.filter((d) => !known.has(d.type) && match(d)).sort(byName),
    })
    return groups.filter((g) => g.drills.length)
  }, [plan.drillLibrary, query])

  function addToDay(entry: LibraryDrill) {
    update((p) => {
      const d = p.days[day]
      d.drills.push({ id: d.nextId++, dur: entry.dur, name: entry.name, notes: '' })
    })
    toast(`"${entry.name}" added`)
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

  return (
    <Modal title="Add Drill to Schedule" onClose={onClose} className="flex max-h-[80vh] max-w-[560px] flex-col sm:w-[90vw]">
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
      <div className="max-h-[55vh] flex-1 overflow-y-auto border-t border-line">
        {sections.length === 0 && (
          <div className="p-6 text-center text-sm text-neutral-500">No drills match “{query}”.</div>
        )}
        {sections.map((s) => (
          <div key={s.type}>
            <div className="label sticky top-0 z-[1] border-b border-line bg-paper px-5 py-1.5">
              {s.type}
            </div>
            {s.drills.map((d) => (
              <div key={d.lid} className="group flex items-center gap-1 border-b border-line transition-colors hover:bg-brand-wash/60">
                <button
                  onClick={() => addToDay(d)}
                  className="flex flex-1 items-center gap-3 py-2.5 pl-5 text-left"
                  aria-label={`Add ${d.name}`}
                >
                  <span className="flex-1 text-[15px]">{d.name}</span>
                  <span className="text-[13px] whitespace-nowrap text-neutral-500 tabular-nums">{d.dur} min</span>
                  <Plus size={16} className="text-neutral-400 transition-colors group-hover:text-brand-ink" aria-hidden />
                </button>
                <button
                  onClick={() => removeFromLibrary(d)}
                  title="Remove from library"
                  aria-label={`Remove ${d.name} from library`}
                  className="mr-3 flex rounded-md p-1 text-neutral-400 transition-[color,opacity,background-color] hover:bg-[#fff3f1] hover:text-brick pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 focus-visible:opacity-100 pointer-coarse:p-2.5"
                >
                  <X size={15} aria-hidden />
                </button>
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="shrink-0 border-t border-line bg-paper px-5 py-2 text-xs text-neutral-500">
        Tap a drill to add it. You can add several before closing.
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
