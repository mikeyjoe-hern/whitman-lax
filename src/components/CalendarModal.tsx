import { useMemo, useRef, useState } from 'react'
import { slideIn, useSwipe } from '../hooks/useSwipe'
import { ChevronLeft, ChevronRight, Upload, X } from 'lucide-react'
import { usePlan } from '../state/PlanContext'
import { useToast } from '../state/ToastContext'
import { applyImport, importChange, parseIcs, type ImportChange, type ImportedGame } from '../lib/ics'
import { WEEKDAYS_SHORT, dayOn, gameResult, mondayOf, opponentLabel, shiftDate, todayIso } from '../lib/week'
import { startMinutes, to12h } from '../lib/time'
import type { DayPlan } from '../types'
import Modal from './Modal'

const RESULT_STYLE = { W: 'bg-emerald-600', L: 'bg-brick', T: 'bg-neutral-500' } as const

const monthOf = (iso: string) => iso.slice(0, 7) // "2027-03"
const monthName = (ym: string) => {
  const [y, m] = ym.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
}
const addMonths = (ym: string, n: number) => {
  const [y, m] = ym.split('-').map(Number)
  const d = new Date(y, m - 1 + n, 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`
}
const longDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })
}
/** "vs. Churchill" → "Churchill" for tight calendar cells; away games keep "@". */
const cellOpponent = (d: DayPlan) => `${d.game.homeAway === 'away' ? '@ ' : ''}${d.game.opponent.trim() || 'Game'}`

const CHANGE_LABEL: Record<ImportChange, string> = {
  new: 'New',
  update: 'Updates time or place',
  same: 'Already there',
  'over-practice': 'Was a practice (drills kept)',
}

/** The season by month, with every game, and importing a schedule file. */
export default function CalendarModal({ onClose, onOpenDay }: { onClose: () => void; onOpenDay: (date: string) => void }) {
  const { plan, replace, weekStart } = usePlan()
  const toast = useToast()
  const today = todayIso()
  const first = monthOf(plan.season.start)
  const last = monthOf(plan.season.end)
  const [month, setMonth] = useState(() => {
    const m = monthOf(shiftDate(weekStart, 3))
    return m < first ? first : m > last ? last : m
  })
  const [preview, setPreview] = useState<ImportedGame[] | null>(null)

  // Swiping the month moves to the next or previous month of the season.
  const monthRef = useRef<HTMLDivElement>(null)
  useSwipe(monthRef, (dir) => {
    const to = addMonths(month, dir === 'left' ? 1 : -1)
    if (to < first || to > last) return
    setMonth(to)
    requestAnimationFrame(() => slideIn(monthRef.current, dir === 'left' ? 'right' : 'left'))
  }, !preview)
  const [fileError, setFileError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  // Monday on or before the 1st, through the Sunday on or after the last day.
  const cells = useMemo(() => {
    const start = mondayOf(`${month}-01`)
    const end = shiftDate(`${addMonths(month, 1)}-01`, -1)
    const out: string[] = []
    for (let d = start; d <= end || out.length % 7; d = shiftDate(d, 1)) out.push(d)
    return out
  }, [month])

  const gamesThisMonth = cells.filter((d) => monthOf(d) === month && plan.days[d]?.kind === 'game')
  const inSeason = (d: string) => d >= plan.season.start && d <= plan.season.end

  async function readFile(file: File) {
    setFileError('')
    try {
      const games = parseIcs(await file.text())
      if (!games.length) setFileError('No games found in that file. It should be a calendar file (.ics).')
      else setPreview(games)
    } catch (e) {
      console.error(e)
      setFileError('Couldn’t read that file.')
    }
  }

  function importGames(games: ImportedGame[]) {
    const before = plan
    replace(applyImport(plan, games))
    setPreview(null)
    setMonth(monthOf(games[0].date) < first ? first : monthOf(games[0].date))
    toast(`Added ${games.length} game${games.length === 1 ? '' : 's'} to the season`, { label: 'Undo', onClick: () => replace(before) })
  }

  const header = (title: string) => (
    <div className="flex items-center justify-between gap-3 px-5 pt-4 pb-2">
      <h2 className="text-lg font-semibold">{title}</h2>
      <button onClick={onClose} aria-label="Close" className="-mr-1.5 flex rounded-lg p-1.5 text-neutral-500 transition-colors hover:bg-paper hover:text-ink">
        <X size={18} aria-hidden />
      </button>
    </div>
  )

  if (preview) {
    const rows = preview.map((g) => ({ g, change: importChange(plan, g) }))
    const toAdd = rows.filter((r) => r.change !== 'same').map((r) => r.g)
    const outside = preview.filter((g) => !inSeason(g.date)).length
    return (
      <Modal title="Import schedule" onClose={onClose} className="flex max-h-[88vh] max-w-[560px] flex-col sm:w-[92vw]">
        {header('Import schedule')}
        <p className="px-5 pb-3 text-xs text-neutral-500">
          {preview.length} game{preview.length === 1 ? '' : 's'} found. Scores and game notes you’ve entered stay as they are.
          {outside ? ` ${outside} ${outside === 1 ? 'is' : 'are'} outside the season dates.` : ''}
        </p>
        <ul className="min-h-20 overflow-y-auto border-t border-line">
          {rows.map(({ g, change }) => (
            <li key={g.date} className="flex items-center gap-3 border-b border-line px-5 py-2.5">
              <span className="w-24 shrink-0 text-[13px] text-neutral-500 tabular-nums">{longDate(g.date)}</span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-medium text-ink">
                  {g.homeAway === 'away' ? 'at' : 'vs.'} {g.opponent}
                </span>
                <span className="block truncate text-xs text-neutral-500">
                  {g.startTime} {g.startAmPm}
                  {g.location ? ` · ${g.location}` : ''}
                </span>
              </span>
              <span
                className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                  change === 'same' ? 'bg-paper text-neutral-500' : change === 'over-practice' ? 'bg-amber-50 text-amber-800' : 'bg-brand-wash text-brand-ink'
                }`}
              >
                {CHANGE_LABEL[change]}
              </span>
            </li>
          ))}
        </ul>
        <div className="flex justify-end gap-2 px-5 py-4">
          <button onClick={() => setPreview(null)} className="btn-quiet">
            Cancel
          </button>
          <button
            onClick={() => importGames(toAdd)}
            disabled={!toAdd.length}
            className="rounded-lg bg-brand-ink px-4 py-1.5 text-[13px] font-semibold text-white transition-colors hover:bg-brand-ink-hover disabled:opacity-50 pointer-coarse:py-2.5"
          >
            {toAdd.length ? `Add ${toAdd.length} game${toAdd.length === 1 ? '' : 's'}` : 'Nothing new'}
          </button>
        </div>
      </Modal>
    )
  }

  return (
    <Modal title="Season calendar" onClose={onClose} className="flex max-h-[92vh] max-w-[820px] flex-col sm:w-[94vw]">
      {header('Season calendar')}
      <div className="flex flex-wrap items-center gap-2 px-5 pb-3">
        <button onClick={() => setMonth(addMonths(month, -1))} disabled={month <= first} aria-label="Previous month" className="flex size-8 items-center justify-center rounded-lg text-neutral-600 transition-colors hover:bg-paper disabled:opacity-30 pointer-coarse:size-10">
          <ChevronLeft size={18} aria-hidden />
        </button>
        <span className="min-w-36 text-center text-[15px] font-semibold text-ink">{monthName(month)}</span>
        <button onClick={() => setMonth(addMonths(month, 1))} disabled={month >= last} aria-label="Next month" className="flex size-8 items-center justify-center rounded-lg text-neutral-600 transition-colors hover:bg-paper disabled:opacity-30 pointer-coarse:size-10">
          <ChevronRight size={18} aria-hidden />
        </button>
        <button onClick={() => fileRef.current?.click()} className="btn-quiet ml-auto flex items-center gap-1.5">
          <Upload size={15} aria-hidden />
          Import schedule
        </button>
        <input
          ref={fileRef}
          type="file"
          accept=".ics,text/calendar"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) readFile(f)
          }}
        />
      </div>
      {fileError && (
        <p role="alert" className="px-5 pb-2 text-xs text-brick">
          {fileError}
        </p>
      )}

      <div ref={monthRef} className="overflow-y-auto px-3 pb-4 sm:px-5">
        <div className="grid grid-cols-7 border-b border-line pb-1 text-center text-[11px] font-semibold tracking-wide text-neutral-500 uppercase">
          {WEEKDAYS_SHORT.map((w) => (
            <span key={w}>{w}</span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-px bg-line">
          {cells.map((date) => {
            const d = dayOn(plan, date)
            const planned = !!plan.days[date]
            const here = monthOf(date) === month
            const result = d.kind === 'game' ? gameResult(d.game) : null
            return (
              <button
                key={date}
                onClick={() => onOpenDay(date)}
                disabled={!inSeason(date) && !planned}
                aria-label={`${longDate(date)}${d.kind === 'game' ? `, game ${opponentLabel(d.game)}` : d.kind === 'practice' && d.drills.length ? ', practice' : ''}`}
                className={`flex min-h-14 min-w-0 flex-col items-stretch gap-0.5 p-1 text-left transition-colors sm:min-h-20 sm:p-1.5 ${
                  inSeason(date) ? 'bg-white hover:bg-brand-wash/60' : 'bg-paper'
                } ${here ? '' : 'opacity-40'} disabled:cursor-default disabled:hover:bg-paper`}
              >
                <span
                  className={`flex size-5 items-center justify-center rounded-full text-[11px] tabular-nums sm:size-6 sm:text-xs ${
                    date === today ? 'bg-brand-ink font-bold text-white' : 'text-neutral-600'
                  }`}
                >
                  {Number(date.slice(8))}
                </span>
                {d.kind === 'game' && (
                  <>
                    {/* Phones: a marker only; the list below has the details. */}
                    <span className="flex items-center gap-0.5 sm:hidden">
                      {result ? (
                        <span className={`rounded px-1 text-[10px] leading-4 font-bold text-white ${RESULT_STYLE[result]}`}>{result}</span>
                      ) : (
                        <span className="rounded bg-brick px-1 text-[10px] leading-4 font-bold text-white">{d.game.homeAway === 'away' ? '@' : 'vs'}</span>
                      )}
                    </span>
                    <span className="flex min-w-0 flex-col rounded bg-[#fff3f1] px-1 py-0.5 text-brick max-sm:hidden">
                      <span className="line-clamp-2 text-xs leading-tight font-semibold">{cellOpponent(d)}</span>
                      <span className="flex items-center gap-1 text-[11px] leading-tight tabular-nums">
                        {result ? (
                          <>
                            <span className={`rounded px-1 text-white ${RESULT_STYLE[result]}`}>{result}</span>
                            {d.game.us}–{d.game.them}
                          </>
                        ) : (
                          <span className="truncate">{to12h(startMinutes(d)).replace(' ', '\u202f')}</span>
                        )}
                      </span>
                    </span>
                  </>
                )}
                {d.kind === 'practice' && d.drills.length > 0 && (
                  <span className="flex min-w-0 items-center gap-1 text-[10px] text-brand-ink sm:text-[11px]">
                    <span className="size-1.5 shrink-0 rounded-full bg-brand" aria-hidden />
                    <span className="truncate max-sm:hidden">{d.focusText || 'Practice'}</span>
                  </span>
                )}
                {d.kind === 'off' && planned && <span className="text-[10px] text-neutral-400 sm:text-[11px]">Off</span>}
              </button>
            )
          })}
        </div>

        <h3 className="label mt-4 mb-1">Games in {monthName(month).split(' ')[0]}</h3>
        {gamesThisMonth.length === 0 ? (
          <p className="text-[13px] text-neutral-500">
            No games this month.{Object.values(plan.days).some((d) => d.kind === 'game') ? '' : ' Import the schedule to add them all at once.'}
          </p>
        ) : (
          <ul>
            {gamesThisMonth.map((date) => {
              const d = plan.days[date]
              const result = gameResult(d.game)
              return (
                <li key={date}>
                  <button onClick={() => onOpenDay(date)} className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left transition-colors hover:bg-paper">
                    <span className="w-24 shrink-0 text-[13px] text-neutral-500 tabular-nums">{longDate(date)}</span>
                    <span className="min-w-0 flex-1 truncate text-[15px] font-medium text-ink">{opponentLabel(d.game)}</span>
                    {result ? (
                      <span className="flex items-center gap-1.5 text-[13px] font-semibold tabular-nums">
                        <span className={`rounded px-1.5 py-px text-xs text-white ${RESULT_STYLE[result]}`}>{result}</span>
                        {d.game.us}–{d.game.them}
                      </span>
                    ) : (
                      <span className="text-[13px] text-neutral-500 tabular-nums">{to12h(startMinutes(d))}</span>
                    )}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </Modal>
  )
}
