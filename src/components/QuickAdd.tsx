import { useId, useMemo, useState } from 'react'
import { WEEKDAYS } from '../lib/week'
import { BookOpen, Plus } from 'lucide-react'
import { usePlan } from '../state/PlanContext'

/**
 * Add a drill by typing: suggestions come from the drill library, Enter adds the
 * highlighted one, and a name that isn't in the library is added as typed.
 */
export default function QuickAdd({ day, onBrowse }: { day: number; onBrowse: () => void }) {
  const { plan, updateDay } = usePlan()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const listId = useId()

  const q = query.trim().toLowerCase()
  const matches = useMemo(() => {
    if (!q) return []
    return plan.drillLibrary
      .filter((d) => d.name.toLowerCase().includes(q))
      .sort((a, b) => Number(!a.name.toLowerCase().startsWith(q)) - Number(!b.name.toLowerCase().startsWith(q)) || a.name.localeCompare(b.name))
      .slice(0, 6)
  }, [plan.drillLibrary, q])
  const exact = matches.some((d) => d.name.toLowerCase() === q)
  const options = [
    ...matches.map((d) => ({ name: d.name, dur: d.dur, isNew: false })),
    ...(q && !exact ? [{ name: query.trim(), dur: 10, isNew: true }] : []),
  ]

  function add(o: { name: string; dur: number }) {
    updateDay(day, (x) => void x.drills.push({ id: x.nextId++, dur: o.dur, name: o.name, notes: '' }))
    setQuery('')
    setActive(0)
  }

  return (
    <div className="border-t border-line">
      <div className="flex items-center gap-2 px-3 py-2">
        <Plus size={17} className="ml-1 shrink-0 text-brand-ink" aria-hidden />
        <input
          role="combobox"
          aria-expanded={options.length > 0}
          aria-controls={listId}
          aria-activedescendant={options.length ? `${listId}-${active}` : undefined}
          aria-label={`Add a drill to ${WEEKDAYS[day]}`}
          placeholder="Add a drill…"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value)
            setActive(0)
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown' && options.length) {
              e.preventDefault()
              setActive((a) => (a + 1) % options.length)
            } else if (e.key === 'ArrowUp' && options.length) {
              e.preventDefault()
              setActive((a) => (a - 1 + options.length) % options.length)
            } else if (e.key === 'Enter' && options[active]) {
              e.preventDefault()
              add(options[active])
            } else if (e.key === 'Escape') {
              setQuery('')
            }
          }}
          className="min-w-0 flex-1 bg-transparent py-1.5 text-[15px] outline-none placeholder:text-neutral-400 pointer-coarse:py-2.5"
        />
        <button onClick={onBrowse} className="btn-quiet shrink-0" title="Browse the drill library">
          <BookOpen size={15} aria-hidden />
          <span className="max-[380px]:sr-only">Library</span>
        </button>
      </div>
      {options.length > 0 && (
        <ul id={listId} role="listbox" aria-label="Matching drills" className="animate-row-in border-t border-line pb-1">
          {options.map((o, i) => (
            <li
              key={`${o.name}-${o.isNew}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              onMouseDown={(e) => {
                e.preventDefault() // keep focus in the input
                add(o)
              }}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-center gap-3 px-4 py-2 text-[15px] pointer-coarse:py-3 ${
                i === active ? 'bg-brand-wash' : ''
              }`}
            >
              <span className="flex-1 truncate">
                {o.isNew ? (
                  <>
                    Add <strong className="font-semibold">“{o.name}”</strong> as a new drill
                  </>
                ) : (
                  o.name
                )}
              </span>
              <span className="text-[13px] text-neutral-500 tabular-nums">{o.dur} min</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
