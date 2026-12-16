import { ArrowUpDown, Check, Plus, Eraser, MousePointer2, MoveUpRight, Redo2, RotateCcw, Trash2, Undo2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Mode, TokenType } from '../types'
import type { FieldView } from './Field'
import { tokenStyle } from './FieldToken'

interface ToolbarProps {
  /** A phone on its side: one tight row, icons only. */
  compact?: boolean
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
  hasSelection: boolean
  view: FieldView
  onViewChange: (v: FieldView) => void
  onFlipEnd: () => void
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
        label.length > 2 ? 'text-[8.5px] tracking-tighter' : label.length > 1 ? 'text-[10px] tracking-tight' : 'text-[11px]'
      } size-6 shrink-0 pointer-coarse:size-7`}
      style={{ background: s.fill, borderColor: s.stroke, color: s.text }}
    >
      {label}
    </span>
  )
}

/** "+" button with a popup of positions, styled like the player menu. */
function AddMenu({ onAdd }: { onAdd: (type: TokenType, label: string) => void }) {
  const [open, setOpen] = useState(false)
  const button = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node
      if (!menu.current?.contains(t) && !button.current?.contains(t)) setOpen(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false)
        button.current?.focus()
      }
    }
    window.addEventListener('pointerdown', onDown)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [open])

  // Opens below the button, kept on screen.
  const r = button.current?.getBoundingClientRect()
  const menuW = 244
  const left = r ? Math.max(8, Math.min(r.left, window.innerWidth - menuW - 8)) : 8
  const top = r ? r.bottom + 6 : 0

  return (
    <>
      <button
        ref={button}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Add a player"
        title="Add a player"
        className={`flex size-8 shrink-0 items-center justify-center rounded-full border transition-colors pointer-coarse:size-9 ${
          open ? 'border-brand-ink bg-brand-ink text-white' : 'border-line bg-white text-brand-ink hover:border-brand'
        }`}
      >
        <Plus size={17} strokeWidth={2.5} className={`transition-transform duration-200 ${open ? 'rotate-45' : ''}`} aria-hidden />
      </button>
      {open && (
        <div
          ref={menu}
          role="menu"
          aria-label="Add a player"
          className="animate-menu-in fixed z-[1000] origin-top-left rounded-xl bg-white p-2 shadow-[0_12px_32px_rgba(0,0,0,.18)]"
          style={{ left, top, width: menuW }}
        >
          <div className="label px-2 pt-1 pb-1.5">Add a player</div>
          {PLAYERS.map(({ type, label, title }) => (
            <button
              key={type}
              role="menuitem"
              onClick={() => {
                onAdd(type, label)
                setOpen(false)
              }}
              aria-label={`Add ${title}`}
              className="flex w-full items-center gap-3 rounded-lg px-2 py-1.5 text-left text-[14px] font-medium text-ink transition-colors hover:bg-paper pointer-coarse:py-2.5"
            >
              <span className="flex w-9 justify-center">
                <PieceIcon type={type} label={label} />
              </span>
              {title}
            </button>
          ))}
        </div>
      )}
    </>
  )
}

export default function Toolbar({
  compact = false,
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
  hasSelection,
  view,
  onViewChange,
  onFlipEnd,
  hasArrows,
  arrowInProgress,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
}: ToolbarProps) {
  return (
    <div className={`flex items-center border-b border-line bg-white ${compact ? 'gap-x-2 overflow-x-auto px-2 py-1.5 [&_.label]:hidden' : 'flex-wrap gap-x-3 gap-y-2 px-3.5 py-2 sm:px-6'}`}>
      {/* Half / full field: first thing in the toolbar, its own row on a phone. */}
      <div className={`flex items-center gap-1.5 ${compact ? '' : 'max-sm:order-first max-sm:basis-full'}`}>
        <div role="group" aria-label="Field view" className={`flex rounded-lg bg-paper p-0.5 ${compact ? '' : 'max-sm:flex-1'}`}>
          {(['half', 'full'] as const).map((v) => (
            <button
              key={v}
              onClick={() => onViewChange(v)}
              aria-pressed={view === v}
              className={`flex-1 rounded-md px-3 py-1.5 text-[13px] font-semibold whitespace-nowrap transition-all duration-200 pointer-coarse:py-2 ${
                view === v ? 'bg-ink text-white shadow-[0_1px_3px_rgba(16,24,40,.12)]' : 'text-neutral-500 hover:text-ink'
              }`}
            >
              {v === 'half' ? 'Half field' : 'Full field'}
            </button>
          ))}
        </div>
        {view === 'half' && (
          <button onClick={onFlipEnd} className={`${iconButton} animate-row-in`} aria-label="Show the other end" title="Show the other end">
            <ArrowUpDown size={15} aria-hidden />
          </button>
        )}
      </div>

      <span className={divider} />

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
            <span className={compact ? 'sr-only' : 'max-sm:sr-only'}>{label}</span>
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
        <AddMenu onAdd={onAddToken} />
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
