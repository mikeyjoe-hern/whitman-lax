import { ChevronLeft, ChevronRight, Pause, Play, Plus, Trash2 } from 'lucide-react'

interface StepBarProps {
  /** A phone on its side: a narrow column beside the field. */
  compact?: boolean
  count: number
  playhead: number
  playing: boolean
  slow: boolean
  note: string
  onPick: (k: number) => void
  onPlayPause: () => void
  onBack: () => void
  onNext: () => void
  onScrub: (h: number) => void
  onToggleSpeed: () => void
  onAddStep: () => void
  onDeleteStep: () => void
  onNoteFocus: () => void
  onNote: (note: string) => void
}

const roundBtn =
  'flex size-9 shrink-0 items-center justify-center rounded-full border border-line bg-white text-slate transition-colors hover:border-brand hover:text-brand disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-line disabled:hover:text-slate pointer-coarse:size-11'

/** Steps of the play, playback controls, and the note for the step on screen. */
export default function StepBar({
  compact = false,
  count,
  playhead,
  playing,
  slow,
  note,
  onPick,
  onPlayPause,
  onBack,
  onNext,
  onScrub,
  onToggleSpeed,
  onAddStep,
  onDeleteStep,
  onNoteFocus,
  onNote,
}: StepBarProps) {
  const onStep = Number.isInteger(playhead) && !playing
  const current = Math.round(playhead)
  const atEnd = playhead >= count - 1

  return (
    <div className={`card flex flex-col gap-2.5 px-3 py-2.5 ${compact ? 'w-56 shrink-0 overflow-y-auto' : 'sm:px-4'}`}>
      <div className={`flex items-center gap-2 ${compact ? 'flex-wrap' : ''}`}>
        <button onClick={onBack} disabled={playhead <= 0} className={roundBtn} aria-label="Previous step" title="Previous step (←)">
          <ChevronLeft size={18} aria-hidden />
        </button>
        <button
          onClick={onPlayPause}
          disabled={count < 2}
          aria-label={playing ? 'Pause' : atEnd ? 'Play from the start' : 'Play'}
          title={playing ? 'Pause (Space)' : 'Play (Space)'}
          className="flex size-10 shrink-0 items-center justify-center rounded-full bg-brand-ink text-white transition-colors hover:bg-brand-ink-hover disabled:cursor-not-allowed disabled:opacity-40 pointer-coarse:size-12"
        >
          {playing ? <Pause size={18} fill="currentColor" aria-hidden /> : <Play size={18} fill="currentColor" className="ml-0.5" aria-hidden />}
        </button>
        <button onClick={onNext} disabled={atEnd} className={roundBtn} aria-label="Next step" title="Next step (→)">
          <ChevronRight size={18} aria-hidden />
        </button>

        {/* Scrubber: drag through the play; ticks mark each step */}
        <div className={`relative flex min-w-0 flex-1 items-center ${compact ? 'order-last basis-full py-1' : 'mx-1'}`}>
          <input
            type="range"
            min={0}
            max={Math.max(0, count - 1)}
            step={0.01}
            value={playhead}
            disabled={count < 2}
            onChange={(e) => onScrub(Number(e.target.value))}
            aria-label="Scrub through the play"
            className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-line accent-brand-ink disabled:cursor-default disabled:opacity-40"
            style={{
              background:
                count > 1
                  ? `linear-gradient(to right, var(--color-brand) ${(playhead / (count - 1)) * 100}%, var(--color-line) 0)`
                  : undefined,
            }}
          />
        </div>

        <button
          onClick={onToggleSpeed}
          className={`btn-quiet shrink-0 tabular-nums ${compact ? 'ml-auto' : ''}`}
          aria-label={slow ? 'Speed: slow. Switch to normal' : 'Speed: normal. Switch to slow'}
          title="Playback speed"
        >
          {slow ? '½×' : '1×'}
        </button>
      </div>

      <div className="flex items-center gap-2">
        <div role="tablist" aria-label="Steps" className={`flex min-w-0 flex-1 gap-1.5 pb-0.5 ${compact ? 'flex-wrap' : 'overflow-x-auto'}`}>
          {Array.from({ length: count }, (_, k) => {
            const active = k === current
            return (
              <button
                key={k}
                role="tab"
                aria-selected={active}
                onClick={() => onPick(k)}
                className={`shrink-0 rounded-lg px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap tabular-nums transition-colors duration-150 pointer-coarse:py-2 ${
                  active ? 'bg-ink text-white' : 'bg-paper text-neutral-600 hover:bg-line hover:text-ink'
                } ${active && !onStep ? 'opacity-70' : ''}`}
              >
                {k === 0 ? 'Start' : `Step ${k}`}
              </button>
            )
          })}
          <button
            onClick={onAddStep}
            disabled={!onStep}
            title="Add a step after this one, starting where it ends"
            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-dashed border-neutral-300 px-3 py-1.5 text-[13px] font-semibold text-brand-ink transition-colors hover:border-brand hover:bg-brand-wash disabled:cursor-not-allowed disabled:opacity-40 pointer-coarse:py-2"
          >
            <Plus size={14} aria-hidden />
            Step
          </button>
        </div>
        <button onClick={onDeleteStep} disabled={!onStep || count < 2} className={roundBtn} aria-label="Delete this step" title="Delete this step">
          <Trash2 size={15} aria-hidden />
        </button>
      </div>

      <input
        value={note}
        disabled={!onStep}
        onFocus={onNoteFocus}
        onChange={(e) => onNote(e.target.value)}
        placeholder={onStep ? (current === 0 ? 'Note for the starting set (e.g. “2-3-1, ball up top”)' : `What happens in step ${current}?`) : ''}
        aria-label="Step note"
        className="field w-full text-[15px] placeholder:text-neutral-400 disabled:opacity-50"
      />
    </div>
  )
}
