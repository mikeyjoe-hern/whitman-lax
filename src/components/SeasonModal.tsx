import { useState } from 'react'
import { X } from 'lucide-react'
import { usePlan } from '../state/PlanContext'
import { isIsoDate, seasonWeeks, shiftDate } from '../lib/week'
import Modal from './Modal'

const field = 'mt-1 w-full rounded-lg border border-line px-3 py-2 text-[15px] outline-none focus:border-brand'

/** The season's first and last day: the weeks coaches can move between. */
export default function SeasonModal({ onClose }: { onClose: () => void }) {
  const { plan, update } = usePlan()
  const [start, setStart] = useState(plan.season.start)
  const [end, setEnd] = useState(plan.season.end)

  const error = !isIsoDate(start) || !isIsoDate(end)
    ? 'Pick both dates.'
    : end < start
      ? 'The last day has to come after the first.'
      : end > shiftDate(start, 240)
        ? 'A season can be up to 8 months long.'
        : ''
  const weeks = error ? 0 : seasonWeeks({ start, end }).length

  function save() {
    if (error) return
    update((p) => void (p.season = { start, end }))
    onClose()
  }

  return (
    <Modal title="Season dates" onClose={onClose} className="max-w-[400px] sm:w-[90vw]">
      <form
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <div className="flex items-center justify-between px-5 pt-4 pb-1">
          <h2 className="text-lg font-semibold">Season dates</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="-mr-1.5 flex rounded-lg p-1.5 text-neutral-500 transition-colors hover:bg-paper hover:text-ink">
            <X size={18} aria-hidden />
          </button>
        </div>
        <p className="px-5 pb-3 text-xs text-neutral-500">
          The weeks you can move between. Days already planned outside these dates are kept.
        </p>
        <div className="grid grid-cols-2 gap-3 px-5">
          <label className="block">
            <span className="label">First day</span>
            <input type="date" value={start} onChange={(e) => setStart(e.target.value)} className={field} required />
          </label>
          <label className="block">
            <span className="label">Last day</span>
            <input type="date" value={end} onChange={(e) => setEnd(e.target.value)} className={field} required />
          </label>
        </div>
        <p className={`px-5 pt-2 text-xs ${error ? 'text-brick' : 'text-neutral-500'}`} role={error ? 'alert' : undefined}>
          {error || `${weeks} weeks`}
        </p>
        <div className="flex justify-end gap-2 px-5 py-4">
          <button type="button" onClick={onClose} className="btn-quiet">
            Cancel
          </button>
          <button
            type="submit"
            disabled={!!error}
            className="rounded-lg bg-brand-ink px-4 py-1.5 text-[13px] font-semibold text-white transition-colors hover:bg-brand-ink-hover disabled:opacity-50 pointer-coarse:py-2.5"
          >
            Save
          </button>
        </div>
      </form>
    </Modal>
  )
}
