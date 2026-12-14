import { Check, Eraser, MousePointer2, MoveUpRight, Redo2, RotateCcw, Trash2, Undo2 } from 'lucide-react'
import type { Mode, Token, TokenType } from '../types'
import { TOKEN_COLORS } from './ColorMenu'
import { tokenStyle } from './FieldToken'

interface ToolbarProps {
  mode: Mode
  arrowColor: string
  /** False while playing or between steps. */
  editable: boolean
  onModeChange: (m: Mode) => void
  onArrowColorChange: (c: string) => void
  onAddToken: (type: TokenType, label: string) => void
  onDeleteSelected: () => void
  onClearArrows: () => void
  onReset: () => void
  resetLabel: string
  onFinishArrow: () => void
  selected: Pick<Token, 'type' | 'customColor'> | undefined
  hasSelection: boolean
  onRecolor: (color: string) => void
  hasArrows: boolean
  arrowInProgress: boolean
  onUndo: () => void
  onRedo: () => void
  canUndo: boolean
  canRedo: boolean
}

const PLAYERS: { type: TokenType; label: string; title: string }[] = [
  { type: 'attack', label: 'A', title: 'Attack' },
  { type: 'midfield', label: 'M', title: 'Midfield' },
  { type: 'dm', label: 'DM', title: 'Defensive midfielder' },
  { type: 'defense', label: 'D', title: 'Defense' },
  { type: 'lsm', label: 'LSM', title: 'Long-stick midfielder' },
  { type: 'goalie', label: 'G', title: 'Goalie' },
]

export const ARROW_COLORS = [
  { color: '#272727', label: 'Black' },
  { color: '#0277a8', label: 'Blue' },
  { color: '#a61e0a', label: 'Red' },
]

const group = 'flex items-center gap-1.5 max-sm:order-2'
const divider = 'hidden h-6 w-px bg-line sm:block'
const iconButton =
  'btn-quiet max-sm:px-2.5 disabled:cursor-not-allowed disabled:opacity-40 disabled:hover:border-line disabled:hover:text-slate'

function Swatch({ color, label, active, onClick }: { color: string; label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      onClick={onClick}
      title={label}
      aria-label={label}
      aria-pressed={active}
      className={`size-6 shrink-0 rounded-full transition-transform duration-150 hover:scale-110 pointer-coarse:size-8 ${
        active ? 'ring-2 ring-brand ring-offset-2' : ''
      }`}
      style={{ background: color }}
    />
  )
}

/** Mini version of a field piece, so the add buttons look like what they add. */
function PieceIcon({ type, label }: { type: TokenType; label: string }) {
  const s = tokenStyle(type)
  return (
    <span
      className={`flex items-center justify-center rounded-full border-2 font-extrabold ${
        label.length > 2 ? 'h-6 min-w-9 px-1 text-[11px] tracking-tight pointer-coarse:h-7' : 'size-6 text-[11px] pointer-coarse:size-7'
      }`}
      style={{ background: s.fill, borderColor: s.stroke, color: s.text }}
    >
      {label}
    </span>
  )
}

export default function Toolbar({
  mode,
  arrowColor,
  editable,
  onModeChange,
  onArrowColorChange,
  onAddToken,
  onDeleteSelected,
  onClearArrows,
  onReset,
  resetLabel,
  onFinishArrow,
  selected,
  hasSelection,
  onRecolor,
  hasArrows,
  arrowInProgress,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
}: ToolbarProps) {
  const isPlayer = selected && selected.type !== 'ball' && selected.type !== 'cone'

  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-white px-3.5 py-2 sm:px-6">
      <fieldset disabled={!editable} className={`contents ${editable ? '' : '[&_button]:opacity-50'}`}>
      {/* Tool: a segmented switch, like the day tabs */}
      <div role="group" aria-label="Tool" className="flex rounded-lg bg-paper p-0.5">
        {(
          [
            { m: 'select', label: 'Move', icon: MousePointer2, key: 'S' },
            { m: 'arrow', label: 'Arrow', icon: MoveUpRight, key: 'A' },
          ] as const
        ).map(({ m, label, icon: Icon, key }) => (
          <button
            key={m}
            onClick={() => onModeChange(m)}
            aria-pressed={mode === m}
            title={`${label} (${key})`}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-[13px] font-semibold transition-all duration-200 max-sm:px-2.5 pointer-coarse:py-2 ${
              mode === m ? 'bg-white text-ink shadow-[0_1px_3px_rgba(16,24,40,.12)]' : 'text-neutral-500 hover:text-ink'
            }`}
          >
            <Icon size={15} aria-hidden />
            <span className="max-sm:sr-only">{label}</span>
          </button>
        ))}
      </div>

      <span className={divider} />

      {mode === 'arrow' ? (
        <div className={group}>
          <span className="label mr-0.5">Color</span>
          {ARROW_COLORS.map(({ color, label }) => (
            <Swatch key={color} color={color} label={`${label} arrow`} active={arrowColor === color} onClick={() => onArrowColorChange(color)} />
          ))}
          {arrowInProgress && (
            <button
              onClick={onFinishArrow}
              title="Finish arrow (Enter)"
              className="animate-row-in ml-1 inline-flex items-center gap-1.5 rounded-lg bg-brand-ink px-3 py-1.5 text-[13px] font-semibold text-white transition-colors hover:bg-brand-ink-hover pointer-coarse:py-2.5"
            >
              <Check size={15} aria-hidden />
              Finish
            </button>
          )}
        </div>
      ) : (
        <div className={group}>
          <span className="label mr-0.5">Add</span>
          {PLAYERS.map(({ type, label, title }) => (
            <button
              key={type}
              onClick={() => onAddToken(type, label)}
              title={`Add ${title}`}
              aria-label={`Add ${title}`}
              className="rounded-full p-0.5 transition-transform duration-150 hover:scale-110"
            >
              <PieceIcon type={type} label={label} />
            </button>
          ))}
          <button onClick={() => onAddToken('ball', '')} title="Add ball" aria-label="Add ball" className="rounded-full p-1.5 transition-transform hover:scale-110">
            <span className="block size-3.5 rounded-full border-2 border-ink bg-white" />
          </button>
          <button onClick={() => onAddToken('cone', 'cone')} title="Add cone" aria-label="Add cone" className="rounded p-1 transition-transform hover:scale-110">
            <svg viewBox="0 0 20 20" className="size-5" aria-hidden>
              <polygon points="10,2 18,17 2,17" fill="#f97316" stroke="#c2410c" strokeWidth="2" strokeLinejoin="round" />
            </svg>
          </button>
        </div>
      )}

      {isPlayer && mode === 'select' && (
        <>
          <span className={divider} />
          <div className={`${group} animate-row-in`}>
            <span className="label mr-0.5">Color</span>
            {TOKEN_COLORS.slice(0, 5).map(({ color, label }) => (
              <Swatch key={color} color={color} label={`${label} player`} active={selected.customColor === color} onClick={() => onRecolor(color)} />
            ))}
          </div>
        </>
      )}

      <div className="ml-auto flex items-center gap-1 max-sm:order-1 sm:gap-1.5">
        <button onClick={onDeleteSelected} disabled={!hasSelection} className={iconButton} title="Delete selected (Delete)" aria-label="Delete selected">
          <Trash2 size={15} aria-hidden />
          <span className="hidden lg:inline">Delete</span>
        </button>
        <button onClick={onClearArrows} disabled={!hasArrows} className={iconButton} title="Clear all arrows" aria-label="Clear arrows">
          <Eraser size={15} aria-hidden />
          <span className="hidden lg:inline">Clear arrows</span>
        </button>
        <button onClick={onReset} className={iconButton} title={`${resetLabel}: put everyone back where the step started`} aria-label={resetLabel}>
          <RotateCcw size={15} aria-hidden />
          <span className="hidden lg:inline">{resetLabel}</span>
        </button>
      </div>
      </fieldset>
      <div className="flex items-center gap-1 max-sm:order-1 sm:gap-1.5">
        <button onClick={onUndo} disabled={!canUndo} className={iconButton} title="Undo (Ctrl/⌘+Z)" aria-label="Undo">
          <Undo2 size={15} aria-hidden />
        </button>
        <button onClick={onRedo} disabled={!canRedo} className={iconButton} title="Redo (Shift+Ctrl/⌘+Z)" aria-label="Redo">
          <Redo2 size={15} aria-hidden />
        </button>
      </div>
    </div>
  )
}
