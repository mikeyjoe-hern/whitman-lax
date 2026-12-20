import { X } from 'lucide-react'
import { usePlan } from '../state/PlanContext'
import { useConfirm } from '../state/ConfirmContext'
import { copyWeekInto, seasonWeeks, summarizeWeek, weekOf, weekRangeLabel, type WeekSummary } from '../lib/week'
import type { PlanState } from '../types'
import Modal from './Modal'

const describe = (s: WeekSummary) =>
  [
    s.practices && `${s.practices} practice${s.practices === 1 ? '' : 's'}`,
    s.games && `${s.games} game${s.games === 1 ? '' : 's'}`,
  ]
    .filter(Boolean)
    .join(' · ')

/** Pick another week of the season and copy its practices into the week on screen. */
export default function CopyWeekModal({
  onClose,
  onCopied,
}: {
  onClose: () => void
  onCopied: (before: PlanState, from: string, changed: number) => void
}) {
  const { plan, replace, weekStart } = usePlan()
  const confirm = useConfirm()
  const weeks = seasonWeeks(plan.season)
    .map((w, i) => ({ w, n: i + 1, summary: summarizeWeek(weekOf(plan, w)) }))
    .filter((x) => x.w !== weekStart && x.summary.practices > 0)

  async function copy(from: string) {
    const ok = await confirm({
      title: `Copy the week of ${weekRangeLabel(from, false)}?`,
      message:
        'Its practices and off days are copied day by day, Monday to Monday, replacing what this week has on those days. Game days on either week stay as they are. You can undo right after.',
      confirmLabel: 'Copy week',
    })
    if (!ok) return
    const before = plan
    const { plan: next, changed } = copyWeekInto(plan, from, weekStart)
    if (changed) replace(next)
    onCopied(before, from, changed)
  }

  return (
    <Modal title="Copy a week" onClose={onClose} className="flex max-h-[80vh] max-w-[440px] flex-col sm:w-[90vw]">
      <div className="flex items-center justify-between px-5 pt-4 pb-1">
        <h2 className="text-lg font-semibold">Copy a week into this one</h2>
        <button onClick={onClose} aria-label="Close" className="-mr-1.5 flex rounded-lg p-1.5 text-neutral-500 transition-colors hover:bg-paper hover:text-ink">
          <X size={18} aria-hidden />
        </button>
      </div>
      <p className="px-5 pb-3 text-xs text-neutral-500">Into the week of {weekRangeLabel(weekStart)}. Games aren’t copied.</p>
      <div className="min-h-20 overflow-y-auto border-t border-line">
        {weeks.length === 0 ? (
          <p className="px-5 py-6 text-sm text-neutral-500">No other week has practices planned yet.</p>
        ) : (
          <ul>
            {weeks.map(({ w, n, summary }) => (
              <li key={w} className="flex items-center gap-3 border-b border-line px-5 py-3 transition-colors hover:bg-paper">
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] text-ink">
                    <span className="text-neutral-500">Week {n} · </span>
                    {weekRangeLabel(w, false)}
                  </div>
                  <div className="truncate text-xs text-neutral-500">{describe(summary)}</div>
                </div>
                <button onClick={() => copy(w)} className="btn-quiet shrink-0">
                  Copy in
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  )
}
