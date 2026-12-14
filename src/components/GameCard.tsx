import { MapPin, Trophy } from 'lucide-react'
import { usePlan } from '../state/PlanContext'
import { gameResult } from '../lib/week'
import type { Game } from '../types'
import AutoTextarea from './AutoTextarea'

const RESULT_STYLE = {
  W: 'bg-emerald-600 text-white',
  L: 'bg-brick text-white',
  T: 'bg-neutral-500 text-white',
} as const

const RESULT_WORD = { W: 'Win', L: 'Loss', T: 'Tie' } as const

const segment = (on: boolean) =>
  `flex-1 rounded-md px-3 py-1.5 text-[13px] font-semibold transition-all duration-200 pointer-coarse:py-2 ${
    on ? 'bg-white text-ink shadow-[0_1px_3px_rgba(0,0,0,.12)]' : 'text-neutral-500 hover:text-ink'
  }`

/** A score box: blank until it's entered, whole numbers only. */
function ScoreInput({ value, label, onChange }: { value: number | null; label: string; onChange: (v: number | null) => void }) {
  return (
    <input
      value={value ?? ''}
      inputMode="numeric"
      aria-label={label}
      placeholder="–"
      maxLength={2}
      onChange={(e) => {
        const digits = e.target.value.replace(/\D/g, '').slice(0, 2)
        onChange(digits === '' ? null : Number(digits))
      }}
      onFocus={(e) => e.currentTarget.select()}
      className="h-14 w-16 rounded-xl border border-line bg-paper text-center text-3xl font-bold text-ink tabular-nums outline-none transition-colors placeholder:text-neutral-300 focus:border-brand focus:bg-white"
    />
  )
}

/** Game day: who, where, the final score, and notes. Time is set in the day header. */
export default function GameCard({ day }: { day: number }) {
  const { plan, updateDay } = usePlan()
  const g = plan.days[day].game
  const set = (recipe: (g: Game) => void) => updateDay(day, (x) => recipe(x.game))
  const result = gameResult(g)
  const them = g.opponent.trim() || 'Opponent'

  return (
    <>
      <div className="card flex flex-col gap-3 px-4 py-3.5">
        <label className="block">
          <span className="label">Opponent</span>
          <input
            value={g.opponent}
            placeholder="Who are we playing?"
            onChange={(e) => set((x) => void (x.opponent = e.target.value))}
            className="field mt-1 w-full text-lg font-semibold text-ink placeholder:font-normal placeholder:text-neutral-400"
          />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <div role="radiogroup" aria-label="Home or away" className="flex w-44 gap-1 rounded-lg bg-paper p-1">
            {(['home', 'away'] as const).map((h) => (
              <button
                key={h}
                role="radio"
                aria-checked={g.homeAway === h}
                onClick={() => set((x) => void (x.homeAway = x.homeAway === h ? '' : h))}
                className={segment(g.homeAway === h)}
              >
                {h === 'home' ? 'Home' : 'Away'}
              </button>
            ))}
          </div>
          <label className="flex min-w-[12rem] flex-1 items-center gap-2">
            <MapPin size={15} className="shrink-0 text-neutral-400" aria-hidden />
            <input
              value={g.location}
              placeholder="Field or school"
              aria-label="Location"
              onChange={(e) => set((x) => void (x.location = e.target.value))}
              className="field min-w-0 flex-1 text-[15px] text-ink placeholder:text-neutral-400"
            />
          </label>
        </div>
      </div>

      <div className="card px-4 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-base font-semibold text-ink">
            <Trophy size={16} className="text-brand" aria-hidden />
            Final score
          </h3>
          {result ? (
            <span key={result} className={`animate-dot-in rounded-full px-2.5 py-0.5 text-[13px] font-bold ${RESULT_STYLE[result]}`}>
              {RESULT_WORD[result]}
            </span>
          ) : (
            <span className="text-xs text-neutral-500">Enter both scores after the game</span>
          )}
        </div>
        <div className="mt-3 flex items-center justify-center gap-3 sm:gap-5">
          <div className="flex min-w-0 flex-1 flex-col items-end gap-1.5">
            <span className="label">Whitman</span>
            <ScoreInput value={g.us} label="Whitman score" onChange={(v) => set((x) => void (x.us = v))} />
          </div>
          <span className="mt-5 text-2xl font-light text-neutral-300" aria-hidden>
            –
          </span>
          <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
            <span className="label max-w-full truncate">{them}</span>
            <ScoreInput value={g.them} label={`${them} score`} onChange={(v) => set((x) => void (x.them = v))} />
          </div>
        </div>
      </div>

      <div className="card px-4 py-3">
        <label className="block">
          <span className="label">Game notes</span>
          <AutoTextarea
            value={g.notes}
            placeholder="Scouting, lineup, bus time, what went well…"
            onChange={(v) => set((x) => void (x.notes = v))}
            className="mt-1 text-[15px] text-slate placeholder:text-neutral-400"
          />
        </label>
      </div>
    </>
  )
}
