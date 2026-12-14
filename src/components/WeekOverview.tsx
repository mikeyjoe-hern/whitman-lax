import { Moon } from 'lucide-react'
import { usePlan } from '../state/PlanContext'
import { drillSlots, durationLabel, startMinutes, to12h, totalMinutes } from '../lib/time'
import { WEEKDAYS_SHORT, gameResult, opponentLabel, todayIso } from '../lib/week'

const RESULT_STYLE = { W: 'bg-emerald-600', L: 'bg-brick', T: 'bg-neutral-500' } as const

/** The whole week at a glance; a card opens its day. */
export default function WeekOverview({ onOpen }: { onOpen: (day: number) => void }) {
  const { plan } = usePlan()
  const today = todayIso()

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
      {plan.days.map((d, i) => {
        const slots = drillSlots(d)
        const result = d.kind === 'game' ? gameResult(d.game) : null
        const [, m, day] = d.dateValue.split('-').map(Number)
        return (
          <button
            key={i}
            onClick={() => onOpen(i)}
            className={`card animate-row-in flex min-h-36 flex-col gap-2 border-t-4 px-3.5 py-3 text-left transition-shadow duration-200 hover:shadow-[0_6px_18px_rgba(0,0,0,.10)] ${
              d.kind === 'game' ? 'border-t-brick' : d.kind === 'off' ? 'border-t-neutral-200' : 'border-t-brand'
            } ${d.dateValue === today ? 'ring-2 ring-brand/40' : ''}`}
          >
            <div className="flex items-baseline justify-between gap-2">
              <span className="text-[15px] font-bold text-ink">{WEEKDAYS_SHORT[i]}</span>
              <span className="text-xs text-neutral-500 tabular-nums">
                {m}/{day}
              </span>
            </div>

            {d.kind === 'practice' && (
              <>
                <span className="label text-brand-ink">Practice</span>
                {d.drills.length ? (
                  <>
                    <span className="text-[13px] font-semibold text-ink tabular-nums">
                      {to12h(startMinutes(d))} – {slots[slots.length - 1].end}
                    </span>
                    <span className="text-xs text-neutral-500">
                      {d.drills.length} drills · {durationLabel(totalMinutes(d))}
                    </span>
                  </>
                ) : (
                  <span className="text-xs text-neutral-500">No drills yet</span>
                )}
                {d.focusText && <span className="line-clamp-2 text-[13px] text-slate">{d.focusText}</span>}
              </>
            )}

            {d.kind === 'game' && (
              <>
                <span className="label text-brick">Game</span>
                <span className="line-clamp-2 text-[15px] font-semibold text-ink">{opponentLabel(d.game)}</span>
                {result ? (
                  <span className="flex items-center gap-1.5 text-[15px] font-bold text-ink tabular-nums">
                    <span className={`rounded px-1.5 py-px text-xs text-white ${RESULT_STYLE[result]}`}>{result}</span>
                    {d.game.us}–{d.game.them}
                  </span>
                ) : (
                  <span className="text-[13px] text-neutral-600 tabular-nums">{to12h(startMinutes(d))}</span>
                )}
              </>
            )}

            {d.kind === 'off' && (
              <>
                <span className="label flex items-center gap-1">
                  <Moon size={12} aria-hidden />
                  Off
                </span>
                {d.coachNotes && <span className="line-clamp-3 text-[13px] text-slate">{d.coachNotes}</span>}
              </>
            )}
          </button>
        )
      })}
    </div>
  )
}
