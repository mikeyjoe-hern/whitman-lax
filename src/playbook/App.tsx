import { useState, useCallback, useEffect, useRef } from 'react'
import { ClipboardList } from 'lucide-react'
import Field from './components/Field'
import Toolbar from './components/Toolbar'
import ColorMenu from './components/ColorMenu'
import type { Token, ArrowPath, Mode, TokenType } from './types'
import { ARROW_COLORS } from './components/Toolbar'

// The default formation keeps fixed ids, so Reset can glide players back home.
const DEFAULT_TOKENS: Token[] = [
  { id: 'g1', type: 'goalie', label: 'G', x: 168, y: 300 },
  { id: 'd1', type: 'defense', label: 'D', x: 290, y: 170 },
  { id: 'd2', type: 'defense', label: 'D', x: 290, y: 300 },
  { id: 'd3', type: 'defense', label: 'D', x: 290, y: 430 },
  { id: 'm1', type: 'midfield', label: 'M', x: 490, y: 200 },
  { id: 'm2', type: 'midfield', label: 'M', x: 490, y: 300 },
  { id: 'm3', type: 'midfield', label: 'M', x: 490, y: 400 },
  { id: 'a1', type: 'attack', label: 'A', x: 760, y: 200 },
  { id: 'a2', type: 'attack', label: 'A', x: 820, y: 300 },
  { id: 'a3', type: 'attack', label: 'A', x: 760, y: 400 },
]

let _id = 1
const uid = () => `t${_id++}`

const headerButton =
  'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium whitespace-nowrap text-neutral-300 transition-colors duration-150 hover:bg-white/10 hover:text-white lg:px-3'

export default function App() {
  const [tokens, setTokens] = useState<Token[]>(DEFAULT_TOKENS)
  const [arrows, setArrows] = useState<ArrowPath[]>([])
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [mode, setMode] = useState<Mode>('select')
  const [arrowColor, setArrowColor] = useState(ARROW_COLORS[0].color)
  const [arrowInProgress, setArrowInProgress] = useState<[number, number][]>([])
  const [colorMenu, setColorMenu] = useState<{ tokenId: string; x: number; y: number } | null>(null)

  // Track arrowInProgress in a ref so keyboard handler always has current value
  const arrowInProgressRef = useRef(arrowInProgress)
  arrowInProgressRef.current = arrowInProgress

  const addToken = useCallback((type: TokenType, label: string) => {
    const id = uid()
    // Fan new pieces out a little so several adds don't stack on one spot.
    setTokens((prev) => [...prev, { id, type, label, x: 550 + ((prev.length * 23) % 120) - 60, y: 300 + ((prev.length * 37) % 100) - 50 }])
    setSelectedId(id)
    setMode('select')
  }, [])

  const moveToken = useCallback((id: string, x: number, y: number) => {
    setTokens((prev) => prev.map((t) => (t.id === id ? { ...t, x, y } : t)))
  }, [])

  const deleteSelected = useCallback(() => {
    if (!selectedId) return
    setTokens((prev) => prev.filter((t) => t.id !== selectedId))
    setSelectedId(null)
  }, [selectedId])

  const addArrow = useCallback(
    (points: [number, number][]) => {
      if (points.length >= 2) setArrows((prev) => [...prev, { id: uid(), points, color: arrowColor, dashed: false }])
      setArrowInProgress([])
    },
    [arrowColor],
  )

  const finishArrow = useCallback(() => addArrow(arrowInProgressRef.current), [addArrow])

  const clearArrows = useCallback(() => setArrows([]), [])

  const resetField = useCallback(() => {
    setTokens(DEFAULT_TOKENS)
    setArrows([])
    setSelectedId(null)
    setArrowInProgress([])
  }, [])

  const handleModeChange = useCallback((m: Mode) => {
    setMode(m)
    setArrowInProgress([])
  }, [])

  const recolor = useCallback((id: string, color: string) => {
    setTokens((prev) => prev.map((t) => (t.id === id ? { ...t, customColor: color } : t)))
  }, [])

  // Keyboard shortcuts
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      if (e.key === 'Delete' || e.key === 'Backspace') deleteSelected()
      if (e.key === 's' || e.key === 'S') handleModeChange('select')
      if (e.key === 'a' || e.key === 'A') setMode('arrow')
      if (e.key === 'Escape') handleModeChange('select')
      if (e.key === 'Enter') finishArrow()
    }
    window.addEventListener('keydown', handleKey)
    return () => window.removeEventListener('keydown', handleKey)
  }, [deleteSelected, finishArrow, handleModeChange])

  const selected = tokens.find((t) => t.id === selectedId)

  const hint =
    mode === 'arrow'
      ? arrowInProgress.length === 0
        ? 'Tap the field to start an arrow.'
        : `${arrowInProgress.length} point${arrowInProgress.length > 1 ? 's' : ''}. Double-click, Enter or Finish to end it. Esc cancels.`
      : selected
        ? 'Drag to move. Pick a color above, or Delete to remove it.'
        : 'Drag players to move them. Tap one to change its color.'

  return (
    <div className="animate-fade-in flex h-dvh flex-col overflow-hidden">
      <header className="flex items-center gap-1.5 border-t-4 border-brand bg-ink px-3.5 py-2 sm:gap-2 sm:px-6 sm:py-2.5">
        <h1 className="mr-auto min-w-0 text-[1.35em] font-extrabold tracking-tight whitespace-nowrap text-brand uppercase sm:text-[1.6em]">
          Whitman{' '}
          <span className="text-[.62em] font-medium tracking-normal text-white normal-case">
            <span className="hidden sm:inline">LAX </span>Playbook
          </span>
        </h1>
        <a href={import.meta.env.BASE_URL} className={headerButton}>
          <ClipboardList size={15} aria-hidden />
          Practice Plan
        </a>
      </header>

      <Toolbar
        mode={mode}
        arrowColor={arrowColor}
        onModeChange={handleModeChange}
        onArrowColorChange={setArrowColor}
        onAddToken={addToken}
        onDeleteSelected={deleteSelected}
        onClearArrows={clearArrows}
        onReset={resetField}
        onFinishArrow={finishArrow}
        selected={selected}
        onRecolor={(c) => selected && recolor(selected.id, c)}
        hasArrows={arrows.length > 0}
        arrowInProgress={arrowInProgress.length > 0}
      />

      <main className="flex min-h-0 flex-1 flex-col gap-2 p-3 sm:p-5">
        <div className="card min-h-0 flex-1 overflow-hidden">
          <Field
            tokens={tokens}
            arrows={arrows}
            arrowPoints={arrowInProgress}
            selectedId={selectedId}
            mode={mode}
            onMoveToken={moveToken}
            onSelectToken={setSelectedId}
            onArrowPointsChange={setArrowInProgress}
            onAddArrow={addArrow}
            onTokenContextMenu={(id, x, y) => setColorMenu({ tokenId: id, x, y })}
          />
        </div>
        <p className="px-1 text-xs text-neutral-500" aria-live="polite">
          {hint}
        </p>
      </main>

      {colorMenu && (
        <ColorMenu
          x={colorMenu.x}
          y={colorMenu.y}
          current={tokens.find((t) => t.id === colorMenu.tokenId)?.customColor}
          onSelect={(c) => recolor(colorMenu.tokenId, c)}
          onClose={() => setColorMenu(null)}
        />
      )}
    </div>
  )
}
