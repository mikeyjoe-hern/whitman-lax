import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ArrowUpDown, ClipboardList, Smartphone } from 'lucide-react'
import Field, { addSpot, type FieldEnd, type FieldView, type RouteView, type Selection } from './components/Field'
import Toolbar, { ARROW_COLORS } from './components/Toolbar'
import StepBar from './components/StepBar'
import ColorMenu from './components/ColorMenu'
import { routeColor } from './components/FieldToken'
import type { Mode, Token, TokenType } from './types'
import { useHistory } from './useHistory'
import {
  addArrow, addBend, addPiece, giveBall, clearArrows, defaultPlay, deleteStep, insertStep, moveBend, movePiece, moves,
  normalizePlay, positionsAt, recolorPiece, removeBend, removePiece, resetStep, routeOf, setNote, type Play, type Pt,
} from './play'

// Until plays are saved to the database, the one being built is kept on this device.
const DRAFT_KEY = 'wlax:playbook:draft:v1'
const loadDraft = (): Play => {
  try {
    const raw = localStorage.getItem(DRAFT_KEY)
    return raw ? normalizePlay(JSON.parse(raw)) : defaultPlay()
  } catch {
    return defaultPlay()
  }
}

// Half or full field, and which end, are remembered on this device.
const VIEW_KEY = 'wlax:playbook:view:v1'
const isPhone = () => window.matchMedia('(pointer: coarse) and (max-width: 932px)').matches
const loadView = (): { view: FieldView; end: FieldEnd } => {
  try {
    const v = JSON.parse(localStorage.getItem(VIEW_KEY) ?? 'null')
    if (v && (v.view === 'half' || v.view === 'full') && (v.end === 'left' || v.end === 'right')) return v
  } catch {
    /* fall through */
  }
  // Phones start on the half field, where players are big enough to drag.
  return { view: isPhone() ? 'half' : 'full', end: 'right' }
}

function useMedia(query: string) {
  const [on, setOn] = useState(() => window.matchMedia(query).matches)
  useEffect(() => {
    const m = window.matchMedia(query)
    const change = () => setOn(m.matches)
    change()
    m.addEventListener('change', change)
    return () => m.removeEventListener('change', change)
  }, [query])
  return on
}

// Seconds to run one step, and to pause on each step, during playback.
const MOVE_S = { normal: 1.6, slow: 3.2 }
const HOLD_S = 0.45

let _id = 1
const uid = () => `p${Date.now().toString(36)}${_id++}`

const headerButton =
  'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[13px] font-medium whitespace-nowrap text-neutral-300 transition-colors duration-150 hover:bg-white/10 hover:text-white lg:px-3'

export default function App() {
  const history = useHistory<Play>(loadDraft)
  const play = history.present
  const { apply, begin, replace, undo, redo } = history

  const [playhead, setPlayhead] = useState(0)
  const [playing, setPlaying] = useState(false)
  const [slow, setSlow] = useState(false)
  const [selection, setSelection] = useState<Selection>(null)
  const [mode, setMode] = useState<Mode>('select')
  const [arrowColor, setArrowColor] = useState(ARROW_COLORS[0].color)
  const [arrowInProgress, setArrowInProgress] = useState<Pt[]>([])
  const [colorMenu, setColorMenu] = useState<{ tokenId: string; x: number; y: number } | null>(null)
  const [{ view, end }, setFieldView] = useState(loadView)
  useEffect(() => localStorage.setItem(VIEW_KEY, JSON.stringify({ view, end })), [view, end])
  // A phone held upright is too narrow for the full field: ask to turn it.
  const phoneUpright = useMedia('(pointer: coarse) and (orientation: portrait) and (max-width: 700px)')
  // A phone on its side: slim everything down so the field gets the room.
  const sideways = useMedia('(orientation: landscape) and (max-height: 520px)')

  const last = play.steps.length - 1
  const onStep = Number.isInteger(playhead) && !playing
  const k = Math.min(Math.round(playhead), last) // the step being edited / shown
  const step = play.steps[k]

  // Keep the draft on this device.
  useEffect(() => {
    const t = window.setTimeout(() => localStorage.setItem(DRAFT_KEY, JSON.stringify(play)), 300)
    return () => window.clearTimeout(t)
  }, [play])

  // A step removed by undo or delete: stay in range.
  useEffect(() => {
    if (playhead > last) setPlayhead(last)
  }, [last, playhead])

  // ── Playback ────────────────────────────────────────────────────────────────
  const target = useRef(0) // where playback stops
  const headRef = useRef(playhead)
  headRef.current = playhead

  useEffect(() => {
    if (!playing) return
    let raf = 0
    let prev = performance.now()
    let hold = 0
    const moveS = slow ? MOVE_S.slow : MOVE_S.normal
    const tick = (now: number) => {
      const dt = Math.min(0.1, (now - prev) / 1000)
      prev = now
      if (hold > 0) {
        hold -= dt
      } else {
        const h = headRef.current
        const nextWhole = Math.floor(h + 1e-9) + 1
        let next = h + dt / moveS
        if (next >= nextWhole - 1e-9) {
          next = nextWhole
          if (next >= target.current) {
            setPlayhead(Math.min(next, target.current))
            setPlaying(false)
            return
          }
          hold = HOLD_S
        }
        headRef.current = next
        setPlayhead(next)
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [playing, slow])

  const stopEditing = () => {
    setArrowInProgress([])
    setColorMenu(null)
  }

  const playPause = useCallback(() => {
    if (playing) {
      setPlaying(false)
      return
    }
    if (last < 1) return
    stopEditing()
    if (headRef.current >= last) setPlayhead(0)
    target.current = last
    setPlaying(true)
  }, [playing, last])

  const goTo = useCallback(
    (to: number) => {
      setPlaying(false)
      stopEditing()
      setPlayhead(Math.max(0, Math.min(last, to)))
    },
    [last],
  )

  // Next runs the movement into the next step; Back jumps.
  const next = useCallback(() => {
    const h = headRef.current
    if (h >= last) return
    stopEditing()
    target.current = Math.floor(h + 1e-9) + 1
    setPlaying(true)
  }, [last])
  const back = useCallback(() => goTo(Math.ceil(headRef.current - 1e-9) - 1), [goTo])

  // ── Editing (only on a step, not mid-move) ─────────────────────────────────
  const shown = useMemo(() => positionsAt(play, playhead), [play, playhead])

  // Who has the ball: the step on screen, or the nearer step while playing.
  const carrier = play.steps[Math.min(Math.round(playhead), last)]?.ball
  const tokens: Token[] = play.pieces
    .filter((p) => shown[p.id])
    .map((p) => ({ ...p, x: shown[p.id][0], y: shown[p.id][1], hasBall: p.id === carrier }))

  const editingRoutes = onStep && k > 0
  const upcoming = !onStep ? Math.floor(playhead + 1e-9) + 1 : k
  const routeStep = editingRoutes ? k : !onStep && upcoming <= last ? upcoming : 0
  const routes: RouteView[] =
    routeStep > 0
      ? play.pieces
          .filter((p) => moves(play, routeStep, p.id))
          .map((p) => ({ id: p.id, points: routeOf(play, routeStep, p.id), color: routeColor(p.type, p.customColor), editable: editingRoutes }))
      : []

  const ghosts: Token[] = editingRoutes
    ? play.pieces
        .filter((p) => moves(play, k, p.id))
        .map((p) => {
          const at = play.steps[k - 1].positions[p.id]
          return { ...p, x: at[0], y: at[1] }
        })
    : []

  const selectedPiece = selection?.kind === 'piece' ? play.pieces.find((p) => p.id === selection.id) : undefined

  const addToken = useCallback(
    (type: TokenType, label: string) => {
      if (!onStep) return
      const id = uid()
      const n = play.pieces.length
      const [cx, cy] = addSpot(view, end)
      apply((p) => addPiece(p, { id, type, label }, [cx + ((n * 23) % 120) - 60, cy + ((n * 37) % 100) - 50]))
      setSelection({ kind: 'piece', id })
      setMode('select')
    },
    [apply, onStep, play.pieces.length, view, end],
  )

  const deleteSelected = useCallback(() => {
    if (!onStep || !selection) return
    if (selection.kind === 'piece') apply((p) => removePiece(p, selection.id))
    else apply((p) => removeBend(p, k, selection.id, selection.index))
    setSelection(null)
  }, [apply, k, onStep, selection])

  const finishArrow = useCallback(() => {
    if (arrowInProgress.length >= 2) apply((p) => addArrow(p, k, { id: uid(), points: arrowInProgress, color: arrowColor, dashed: false }))
    setArrowInProgress([])
  }, [apply, arrowColor, arrowInProgress, k])

  const changeMode = useCallback((m: Mode) => {
    setMode(m)
    setArrowInProgress([])
  }, [])

  // Keyboard: S / A tools, ← → steps, Space plays, ⌘Z / ⇧⌘Z undo and redo.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement).tagName
      if (tag === 'INPUT' || tag === 'TEXTAREA') return
      const mod = e.metaKey || e.ctrlKey
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault()
        if (e.shiftKey) redo()
        else undo()
        return
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault()
        redo()
        return
      }
      if (mod) return
      if (e.key === 'Delete' || e.key === 'Backspace') deleteSelected()
      else if (e.key === 's' || e.key === 'S') changeMode('select')
      else if (e.key === 'a' || e.key === 'A') changeMode('arrow')
      else if (e.key === 'Escape') changeMode('select')
      else if (e.key === 'Enter') finishArrow()
      else if (e.key === 'ArrowRight') next()
      else if (e.key === 'ArrowLeft') back()
      else if (e.key === ' ') {
        e.preventDefault()
        playPause()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [back, changeMode, deleteSelected, finishArrow, next, playPause, redo, undo])

  const hint = !onStep
    ? playing
      ? 'Playing…'
      : 'Between steps. Pick a step to edit it.'
    : mode === 'arrow'
      ? arrowInProgress.length === 0
        ? 'Tap the field to start an arrow on this step.'
        : `${arrowInProgress.length} point${arrowInProgress.length > 1 ? 's' : ''}. Double-click, Enter or Finish to end it. Esc cancels.`
      : k === 0
        ? 'Set the starting spots. Right-click or press and hold a player to give them the ball.'
        : selection?.kind === 'bend'
          ? 'Drag the bend point to shape the route. Delete removes it.'
          : 'Drag players to where they end this step. Press on a route to bend it.'

  return (
    <div className="animate-fade-in flex h-dvh flex-col overflow-hidden">
      <header className={`${sideways ? 'hidden' : 'flex'} items-center gap-1.5 border-t-4 border-brand bg-ink px-3.5 py-2 sm:gap-2 sm:px-6 sm:py-2.5`}>
        <h1 className="min-w-0 shrink-0 text-[1.35em] font-extrabold tracking-tight whitespace-nowrap text-brand uppercase sm:text-[1.6em]">
          Whitman{' '}
          <span className="text-[.62em] font-medium tracking-normal text-white normal-case">
            <span className="hidden sm:inline">LAX </span>Playbook
          </span>
        </h1>
        <input
          value={play.name}
          onFocus={begin}
          onChange={(e) => replace((p) => ({ ...p, name: e.target.value }))}
          onBlur={() => !play.name.trim() && replace((p) => ({ ...p, name: 'Untitled play' }))}
          aria-label="Play name"
          className="mx-1 min-w-0 flex-1 truncate rounded-md border border-transparent bg-transparent px-2 py-1 text-[15px] font-semibold text-white outline-none transition-colors hover:border-white/15 focus:border-brand sm:mx-3"
        />
        <a href={import.meta.env.BASE_URL} className={headerButton} aria-label="Practice Plan">
          <ClipboardList size={15} aria-hidden />
          <span className="max-sm:sr-only">Practice Plan</span>
        </a>
      </header>

      <Toolbar
        compact={sideways}
        mode={mode}
        arrowColor={arrowColor}
        editable={onStep}
        onModeChange={changeMode}
        onArrowColorChange={setArrowColor}
        onAddToken={addToken}
        onDeleteSelected={deleteSelected}
        onClearArrows={() => apply((p) => clearArrows(p, k))}
        onReset={() => {
          apply((p) => resetStep(p, k))
          setSelection(null)
        }}
        resetLabel={k === 0 ? 'Reset start' : 'Reset step'}
        onFinishArrow={finishArrow}
        selected={selectedPiece}
        hasSelection={!!selection}
        onRecolor={(c) => selectedPiece && apply((p) => recolorPiece(p, selectedPiece.id, c))}
        hasArrows={step.arrows.length > 0}
        arrowInProgress={arrowInProgress.length > 0}
        onUndo={undo}
        onRedo={redo}
        canUndo={history.canUndo}
        canRedo={history.canRedo}
      />

      <main className={`flex min-h-0 flex-1 gap-2 ${sideways ? 'flex-row p-2' : 'flex-col p-3 sm:gap-3 sm:p-5'}`}>
        <div className="card relative min-h-0 min-w-0 flex-1 overflow-hidden">
          <Field
            tokens={tokens}
            view={view}
            end={end}
            ghosts={ghosts}
            routes={routes}
            arrows={onStep || playing ? step.arrows : []}
            arrowPoints={arrowInProgress}
            selection={selection}
            mode={mode}
            editable={onStep}
            instant={!onStep}
            onSelect={setSelection}
            onDragStart={begin}
            onMovePiece={(id, to) => replace((p) => movePiece(p, k, id, to))}
            onAddBend={(id, at) => {
              const nextPlay = addBend(play, k, id, at)
              replace(nextPlay)
              return (nextPlay.steps[k].routes[id] ?? []).findIndex((b) => b === at)
            }}
            onMoveBend={(id, i, to) => replace((p) => moveBend(p, k, id, i, to))}
            onArrowPointsChange={setArrowInProgress}
            onAddArrow={(points) => {
              apply((p) => addArrow(p, k, { id: uid(), points, color: arrowColor, dashed: false }))
              setArrowInProgress([])
            }}
            onTokenContextMenu={(id, x, y) => setColorMenu({ tokenId: id, x, y })}
          />
          {/* While playing, the note of the step being run shows over the field. */}
          {!onStep && play.steps[Math.min(upcoming, last)]?.note && (
            <div className="animate-row-in pointer-events-none absolute inset-x-3 bottom-3 mx-auto w-fit max-w-[90%] rounded-lg bg-ink/85 px-3 py-1.5 text-center text-[13px] font-medium text-white">
              {play.steps[Math.min(upcoming, last)].note}
            </div>
          )}

          {/* Half / full field, and which end: floats over the field like map controls. */}
          <div className="absolute top-2 left-2 flex items-center gap-1.5">
            <div role="group" aria-label="Field view" className="flex rounded-lg bg-white/90 p-0.5 shadow-[0_1px_3px_rgba(16,24,40,.14)] backdrop-blur">
              {(['half', 'full'] as const).map((v) => (
                <button
                  key={v}
                  onClick={() => setFieldView((f) => ({ ...f, view: v }))}
                  aria-pressed={view === v}
                  className={`rounded-md px-2.5 py-1 text-[12px] font-semibold transition-colors pointer-coarse:px-3 pointer-coarse:py-1.5 ${
                    view === v ? 'bg-ink text-white' : 'text-neutral-600 hover:text-ink'
                  }`}
                >
                  {v === 'half' ? 'Half field' : 'Full field'}
                </button>
              ))}
            </div>
            {view === 'half' && (
              <button
                onClick={() => setFieldView((f) => ({ ...f, end: f.end === 'left' ? 'right' : 'left' }))}
                aria-label="Show the other end"
                title="Show the other end"
                className="animate-row-in flex size-8 items-center justify-center rounded-lg bg-white/90 text-slate shadow-[0_1px_3px_rgba(16,24,40,.14)] backdrop-blur transition-colors hover:text-brand-ink pointer-coarse:size-9"
              >
                <ArrowUpDown size={15} aria-hidden />
              </button>
            )}
          </div>

          {/* The full field on an upright phone: ask to turn it (websites can't rotate an iPhone). */}
          {view === 'full' && phoneUpright && (
            <div className="animate-fade-in absolute inset-0 flex flex-col items-center justify-center gap-3 bg-white/85 px-8 text-center backdrop-blur-[2px]">
              <Smartphone size={34} className="animate-turn-phone text-brand-ink" aria-hidden />
              <p className="text-[15px] font-semibold text-ink">Turn your phone sideways</p>
              <p className="text-[13px] text-neutral-600">The full field lies on its side, so it needs a sideways screen.</p>
              <button onClick={() => setFieldView((f) => ({ ...f, view: 'half' }))} className="btn-quiet mt-1">
                Use half field
              </button>
            </div>
          )}
        </div>

        <StepBar
          compact={sideways}
          count={play.steps.length}
          playhead={playhead}
          playing={playing}
          slow={slow}
          note={step.note}
          onPick={goTo}
          onPlayPause={playPause}
          onBack={back}
          onNext={next}
          onScrub={(h) => {
            setPlaying(false)
            stopEditing()
            // Snap onto a step when close, so it's easy to land somewhere editable.
            setPlayhead(Math.abs(h - Math.round(h)) < 0.04 ? Math.round(h) : h)
          }}
          onToggleSpeed={() => setSlow((s) => !s)}
          onAddStep={() => {
            apply((p) => insertStep(p, k))
            setSelection(null)
            setPlayhead(k + 1)
          }}
          onDeleteStep={() => {
            apply((p) => deleteStep(p, k))
            setSelection(null)
            setPlayhead(Math.max(0, k - 1))
          }}
          onNoteFocus={begin}
          onNote={(note) => replace((p) => setNote(p, k, note))}
        />

        <p className={`px-1 text-xs text-neutral-500 ${sideways ? 'hidden' : ''}`} aria-live="polite">
          {hint}
        </p>
      </main>

      {colorMenu && (
        <ColorMenu
          x={colorMenu.x}
          y={colorMenu.y}
          current={play.pieces.find((t) => t.id === colorMenu.tokenId)?.customColor}
          hasBall={step.ball === colorMenu.tokenId}
          onToggleBall={
            onStep && !['ball', 'cone'].includes(play.pieces.find((t) => t.id === colorMenu.tokenId)?.type ?? '')
              ? () => apply((p) => giveBall(p, k, step.ball === colorMenu.tokenId ? null : colorMenu.tokenId))
              : undefined
          }
          onSelect={(c) => apply((p) => recolorPiece(p, colorMenu.tokenId, c))}
          onClose={() => setColorMenu(null)}
        />
      )}
    </div>
  )
}
