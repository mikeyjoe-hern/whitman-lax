import { useMemo, useState, type FormEvent } from 'react'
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
        <h2 className="text-[1.3em]">Add Drill to Day {day + 1}</h2>
        <button onClick={onClose} aria-label="Close" className="text-lg leading-none text-neutral-400 hover:text-brick">
          ✕
        </button>
      </div>
      <div className="flex shrink-0 items-center gap-2 bg-ink px-3 py-2">
        <input
          autoFocus
          type="search"
          placeholder="Search drills…"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          className="flex-1 bg-slate px-2 py-1.5 text-xs font-light tracking-wide text-white outline-none placeholder:text-neutral-400"
        />
        <button
          onClick={() => setAdding(true)}
          className="shrink-0 bg-brand px-3 py-1.5 text-[11px] tracking-widest whitespace-nowrap text-white uppercase hover:bg-brand-light"
        >
          + New Drill
        </button>
      </div>
      <div className="max-h-[50vh] flex-1 overflow-y-auto">
        {sections.length === 0 && (
          <div className="p-5 text-center text-xs tracking-widest text-neutral-400">No drills found</div>
        )}
        {sections.map((s) => (
          <div key={s.type}>
            <div className="sticky top-0 z-[1] bg-brand px-3 py-1.5 text-[9px] font-bold tracking-[.14em] text-white uppercase">
              {s.type}
            </div>
            {s.drills.map((d) => (
              <div key={d.lid} className="group flex items-center gap-2 border-b border-neutral-100 hover:bg-brand-wash">
                <button
                  onClick={() => addToDay(d)}
                  className="flex flex-1 items-center gap-2 py-2 pl-3 text-left"
                  aria-label={`Add ${d.name}`}
                >
                  <span className="flex-1 text-[13px] font-light">{d.name}</span>
                  <span className="text-[11px] whitespace-nowrap text-neutral-400">{d.dur} min</span>
                  <span className="text-base leading-none text-neutral-300 group-hover:text-brand">＋</span>
                </button>
                <button
                  onClick={() => removeFromLibrary(d)}
                  title="Remove from library"
                  aria-label={`Remove ${d.name} from library`}
                  className="py-2 pr-3 pl-1 text-[11px] leading-none text-neutral-300 hover:text-brick pointer-coarse:px-4 pointer-coarse:py-3"
                >
                  ✕
                </button>
              </div>
            ))}
          </div>
        ))}
      </div>
      <div className="shrink-0 border-t border-line bg-paper px-3 py-1.5 text-[10px] tracking-wider text-neutral-400">
        Click any drill to add it to the schedule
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

  const label = 'mb-3 block text-[9px] font-semibold tracking-[.12em] text-brand uppercase'
  const input =
    'mt-1 w-full border border-line bg-paper px-3 py-2 text-[13px] font-light tracking-normal text-ink normal-case outline-none focus:border-brand focus:bg-brand-wash'

  return (
    <Modal title="Add to Drill Library" onClose={onClose} className="px-7 py-6 sm:w-[420px]">
      <form onSubmit={submit}>
        <h2 className="mb-4 text-[1.6em]">Add to Drill Library</h2>
        <label className={label}>
          Drill Name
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
          Default Duration (minutes)
          <input type="number" min={1} max={120} className={input} placeholder="10" value={dur} onChange={(e) => setDur(e.target.value)} />
        </label>
        <div className="mt-4 flex justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="border border-neutral-600 bg-slate px-4.5 py-[7px] text-xs tracking-[.12em] text-white uppercase hover:bg-black"
          >
            Cancel
          </button>
          <button type="submit" className="bg-brand px-4.5 py-[7px] text-xs tracking-[.12em] text-white uppercase hover:bg-brand-light">
            Add to Library
          </button>
        </div>
      </form>
    </Modal>
  )
}
