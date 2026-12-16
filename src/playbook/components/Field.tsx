import { useRef, useState, useEffect, useCallback } from 'react'
import type { ArrowPath, Mode, Token } from '../types'
import type { Pt } from '../play'
import FieldToken, { PLAYER_R } from './FieldToken'
import Arrow, { markerId } from './Arrow'
import { ARROW_COLORS } from './Toolbar'

// Field constants (10px = 1 yard, 110yd × 60yd)
const VB_W = 1100
const VB_H = 600
const VB_PAD = 24   // blank buffer around field
const HALF_X = 550  // midfield: the half view shows one end up to here

// Key x positions
const LEFT_GOAL_X  = 150   // 15yd from left end (crease center only — no goal line drawn)
const RIGHT_GOAL_X = 950   // 15yd from right end
const LEFT_ATK_X   = 350   // restraining line, 35yd from left
const RIGHT_ATK_X  = 750   // restraining line, 35yd from right
const CENTER_X     = 550   // midfield

// Key y positions — wing lines at 10yd from each sideline
const TOP_WING_Y   = 100
const BOT_WING_Y   = 500
const CENTER_Y     = 300

const CREASE_R  = 30   // 9ft radius = 3yd = 30px
const GOAL_HALF = 10   // half of 6ft goal width
const GOAL_DEPTH = 20  // 6ft deep

export interface RouteView {
  id: string
  points: Pt[]
  color: string
  /** Bend handles shown and draggable (only while editing the step). */
  editable: boolean
}

export type FieldView = 'half' | 'full'
export type FieldEnd = 'left' | 'right'

/** A fingertip on screen, in CSS pixels (Apple's minimum touch target is 44). */
const FINGER_PX = 44
/** A touch drag carries the piece this far above the finger, so it stays in sight. */
const LIFT_PX = 34
/** Movement before a touch counts as a drag, so a tap selects without nudging. */
const SLOP_PX = 6
/** Press and hold this long (without moving) for the player menu. */
const HOLD_MS = 450
/**
 * Smallest a player is drawn on screen (radius, CSS pixels). Players only grow
 * when the field is drawn small (a phone); on a computer they stay their normal size.
 */
const MIN_PIECE_PX = { full: 9, half: 13 }

/** Where the half view puts new pieces: between the crease and the restraining line. */
export const addSpot = (view: FieldView, end: FieldEnd): Pt => (view === 'full' ? [550, 300] : end === 'left' ? [270, 300] : [830, 300])

/**
 * How the field is laid out on screen.
 * full: lying down, goals left and right.
 * half: one end, its goal at the top, drawn up to midfield.
 */
function layout(view: FieldView, end: FieldEnd) {
  if (view === 'full')
    return { viewBox: `${-VB_PAD} ${-VB_PAD} ${VB_W + VB_PAD * 2} ${VB_H + VB_PAD * 2}`, transform: undefined, turn: 0 }
  const viewBox = `${-12} ${-12} ${VB_H + 24} ${HALF_X + 12 + 6}`
  // Left end: field (x, y) lands at (600 - y, x). Right end: at (y, 1100 - x).
  return end === 'left'
    ? { viewBox, transform: `translate(${VB_H} 0) rotate(90)`, turn: 90 }
    : { viewBox, transform: `translate(0 ${VB_W}) rotate(-90)`, turn: -90 }
}

export type Selection = { kind: 'piece'; id: string } | { kind: 'bend'; id: string; index: number } | null

interface FieldProps {
  tokens: Token[]
  view: FieldView
  end: FieldEnd
  /** Faded pieces where they started this step. */
  ghosts: Token[]
  routes: RouteView[]
  arrows: ArrowPath[]
  arrowPoints: Pt[]
  selection: Selection
  mode: Mode
  /** False while playing or between steps: look, don't touch. */
  editable: boolean
  /** Pieces follow the playhead each frame, so skip the glide. */
  instant: boolean
  onSelect: (s: Selection) => void
  onDragStart: () => void
  onMovePiece: (id: string, to: Pt) => void
  onAddBend: (id: string, at: Pt) => number
  onMoveBend: (id: string, index: number, to: Pt) => void
  onArrowPointsChange: (pts: Pt[]) => void
  onAddArrow: (points: Pt[]) => void
  onTokenContextMenu: (id: string, clientX: number, clientY: number) => void
}

function FieldLines() {
  const s = '#3a3f45'

  return (
    <g fill="none">
      {/* Buffer background (blank space outside field) */}
      <rect x={-200} y={-200} width={VB_W + 400} height={VB_H + 400} fill="#ffffff" />

      {/* Field surface + yellow bounding box */}
      <rect x={0} y={0} width={VB_W} height={VB_H} fill="#f7f7f5" />
      <rect x={0} y={0} width={VB_W} height={VB_H} stroke="#d4a017" strokeWidth={5} />

      {/* ── Horizontal wing lines — full width, 10yd from each sideline ── */}
      <line x1={0} y1={TOP_WING_Y} x2={VB_W} y2={TOP_WING_Y} stroke={s} strokeWidth={2} />
      <line x1={0} y1={BOT_WING_Y} x2={VB_W} y2={BOT_WING_Y} stroke={s} strokeWidth={2} />

      {/* ── Restraining lines (35yd from each end) ── */}
      <line x1={LEFT_ATK_X}  y1={0} x2={LEFT_ATK_X}  y2={VB_H} stroke={s} strokeWidth={2} />
      <line x1={RIGHT_ATK_X} y1={0} x2={RIGHT_ATK_X} y2={VB_H} stroke={s} strokeWidth={2} />

      {/* ── Midfield line ── */}
      <line x1={CENTER_X} y1={0} x2={CENTER_X} y2={VB_H} stroke={s} strokeWidth={2} />

      {/* ── Creases ── */}
      <circle cx={LEFT_GOAL_X}  cy={CENTER_Y} r={CREASE_R} stroke={s} strokeWidth={2} />
      <circle cx={RIGHT_GOAL_X} cy={CENTER_Y} r={CREASE_R} stroke={s} strokeWidth={2} />

      {/* ── Goal triangles (mouth on goal line, point behind) ── */}
      <polygon
        points={`${LEFT_GOAL_X},${CENTER_Y - GOAL_HALF} ${LEFT_GOAL_X - GOAL_DEPTH},${CENTER_Y} ${LEFT_GOAL_X},${CENTER_Y + GOAL_HALF}`}
        stroke={s} strokeWidth={2.5} fill="none"
      />
      <polygon
        points={`${RIGHT_GOAL_X},${CENTER_Y - GOAL_HALF} ${RIGHT_GOAL_X + GOAL_DEPTH},${CENTER_Y} ${RIGHT_GOAL_X},${CENTER_Y + GOAL_HALF}`}
        stroke={s} strokeWidth={2.5} fill="none"
      />

      {/* ── Center faceoff X ── */}
      <line x1={CENTER_X - 14} y1={CENTER_Y - 14} x2={CENTER_X + 14} y2={CENTER_Y + 14} stroke={s} strokeWidth={2.5} />
      <line x1={CENTER_X + 14} y1={CENTER_Y - 14} x2={CENTER_X - 14} y2={CENTER_Y + 14} stroke={s} strokeWidth={2.5} />
    </g>
  )
}

type Drag =
  | { kind: 'piece'; id: string; ox: number; oy: number; touch: boolean; sx: number; sy: number }
  | { kind: 'bend'; id: string; index: number }

const pts = (p: Pt[]) => p.map((q) => q.join(',')).join(' ')

export default function Field({
  tokens,
  view,
  end,
  ghosts,
  routes,
  arrows,
  arrowPoints,
  selection,
  mode,
  editable,
  instant,
  onSelect,
  onDragStart,
  onMovePiece,
  onAddBend,
  onMoveBend,
  onArrowPointsChange,
  onAddArrow,
  onTokenContextMenu,
}: FieldProps) {
  const svgRef = useRef<SVGSVGElement>(null)
  const fieldRef = useRef<SVGGElement>(null)
  const { viewBox, transform, turn } = layout(view, end)
  // Screen pixels per field unit, so touch areas can be sized in real pixels.
  const [ppu, setPpu] = useState(0.5)
  useEffect(() => {
    const svg = svgRef.current
    if (!svg) return
    const measure = () => {
      const m = svg.getScreenCTM()
      if (m) setPpu(Math.hypot(m.a, m.b) || 0.5)
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(svg)
    return () => ro.disconnect()
  }, [viewBox])
  const finger = FINGER_PX / 2 / ppu // fingertip radius in field units
  // Normal size on a computer; bigger on a small screen so they stay easy to see and grab.
  const scale = Math.max(1, Math.min(1.6, MIN_PIECE_PX[view] / (PLAYER_R * ppu)))
  const [drag, setDrag] = useState<Drag | null>(null)
  // The click that ends a drag isn't a click on the field: don't let it clear the selection.
  const justDragged = useRef(false)
  // A touch only starts moving the piece once the finger has really moved.
  const moved = useRef(false)
  // Press and hold on a player opens its menu (the ball, its color).
  const holdTimer = useRef<number | undefined>(undefined)
  const cancelHold = () => window.clearTimeout(holdTimer.current)
  useEffect(() => cancelHold, [])
  const [mousePos, setMousePos] = useState<Pt | null>(null)

  const svgPoint = useCallback((clientX: number, clientY: number): Pt => {
    const svg = svgRef.current
    const field = fieldRef.current
    if (!svg || !field) return [0, 0]
    const pt = svg.createSVGPoint()
    pt.x = clientX
    pt.y = clientY
    // Measured against the field group, so the answer is in field units even when it's turned.
    const t = pt.matrixTransform(field.getScreenCTM()!.inverse())
    return [t.x, t.y]
  }, [])

  useEffect(() => {
    if (!drag) return
    const onMove = (e: PointerEvent) => {
      if (drag.kind === 'bend') return onMoveBend(drag.id, drag.index, svgPoint(e.clientX, e.clientY))
      if (drag.touch) {
        if (!moved.current && Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < SLOP_PX) return
        moved.current = true
        cancelHold()
        // The piece rides just above the finger, where it can be seen.
        return onMovePiece(drag.id, svgPoint(e.clientX, e.clientY - LIFT_PX))
      }
      const [x, y] = svgPoint(e.clientX, e.clientY)
      onMovePiece(drag.id, [x - drag.ox, y - drag.oy])
    }
    const onUp = () => {
      cancelHold()
      justDragged.current = true
      window.setTimeout(() => (justDragged.current = false), 0)
      setDrag(null)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [drag, svgPoint, onMovePiece, onMoveBend])

  const canTouch = editable && mode === 'select'

  /** The piece nearest a point, within reach of a fingertip. */
  const nearest = (at: Pt, reach: number): Token | undefined => {
    let best: Token | undefined
    let bestD = reach
    for (const t of tokens) {
      const d = Math.hypot(t.x - at[0], t.y - at[1])
      if (d <= bestD) [best, bestD] = [t, d]
    }
    return best
  }

  const beginPieceDrag = (e: React.PointerEvent, token: Token) => {
    e.stopPropagation()
    e.preventDefault()
    onSelect({ kind: 'piece', id: token.id })
    const [x, y] = svgPoint(e.clientX, e.clientY)
    onDragStart()
    moved.current = false
    const touch = e.pointerType !== 'mouse'
    setDrag({ kind: 'piece', id: token.id, ox: x - token.x, oy: y - token.y, touch, sx: e.clientX, sy: e.clientY })
    if (touch) {
      const [cx, cy] = [e.clientX, e.clientY]
      cancelHold()
      // Lifting the finger cancels the hold right away, even before the drag listeners attach.
      window.addEventListener('pointerup', cancelHold, { once: true })
      window.addEventListener('pointercancel', cancelHold, { once: true })
      holdTimer.current = window.setTimeout(() => {
        if (moved.current) return
        navigator.vibrate?.(15)
        justDragged.current = true // the finger lifting isn't a tap on the field
        window.setTimeout(() => (justDragged.current = false), 600)
        setDrag(null)
        onTokenContextMenu(token.id, cx, cy)
      }, HOLD_MS)
    }
  }

  const startPieceDrag = (e: React.PointerEvent<SVGGElement>, token: Token) => {
    if (!canTouch || e.button !== 0) return
    // On touch, where touch areas overlap, take the piece nearest the finger.
    const pick = e.pointerType === 'mouse' ? token : (nearest(svgPoint(e.clientX, e.clientY), finger * 1.2) ?? token)
    beginPieceDrag(e, pick)
  }

  // A touch just off a piece still picks it up.
  const handleSVGPointerDown = (e: React.PointerEvent<SVGSVGElement>) => {
    if (!canTouch || e.pointerType === 'mouse' || e.button !== 0) return
    if ((e.target as Element).closest('g[role=img], [data-handle]')) return
    const pick = nearest(svgPoint(e.clientX, e.clientY), finger * 1.25)
    if (pick) beginPieceDrag(e, pick)
  }

  // Press on a route: drop a bend point there and drag it into shape.
  const startRouteBend = (e: React.PointerEvent, id: string) => {
    if (!canTouch || e.button !== 0) return
    e.stopPropagation()
    e.preventDefault()
    onDragStart()
    const index = onAddBend(id, svgPoint(e.clientX, e.clientY))
    onSelect({ kind: 'bend', id, index })
    setDrag({ kind: 'bend', id, index })
  }

  const startBendDrag = (e: React.PointerEvent, id: string, index: number) => {
    if (!canTouch || e.button !== 0) return
    e.stopPropagation()
    e.preventDefault()
    onSelect({ kind: 'bend', id, index })
    onDragStart()
    setDrag({ kind: 'bend', id, index })
  }

  const handleSVGClick = (e: React.MouseEvent<SVGSVGElement>) => {
    if (e.detail > 1 || !editable || justDragged.current) return
    const [x, y] = svgPoint(e.clientX, e.clientY)
    if (mode === 'select') {
      // A click that ends on a piece or handle (including the end of a drag) keeps it selected.
      if ((e.target as Element).closest('g[role=img], [data-handle]')) return
      onSelect(null)
    } else {
      onArrowPointsChange([...arrowPoints, [x, y]])
    }
  }

  const handleSVGDoubleClick = (e: React.MouseEvent<SVGSVGElement>) => {
    e.preventDefault()
    if (mode === 'arrow' && arrowPoints.length >= 2) onAddArrow(arrowPoints)
  }

  const ghostLine: Pt[] = arrowPoints.length > 0 && mousePos ? [...arrowPoints, mousePos] : arrowPoints
  const markerColors = [...new Set([...ARROW_COLORS.map((c) => c.color), ...routes.map((r) => r.color)])]

  return (
    <svg
      ref={svgRef}
      viewBox={viewBox}
      preserveAspectRatio="xMidYMid meet"
      style={{
        width: '100%',
        height: '100%',
        cursor: editable && mode === 'arrow' ? 'crosshair' : 'default',
        display: 'block',
        touchAction: 'none', // dragging a player shouldn't scroll the page
        WebkitTouchCallout: 'none', // press-and-hold opens our menu, not the browser's
        WebkitUserSelect: 'none',
        userSelect: 'none',
      }}
      onMouseMove={(e) => mode === 'arrow' && setMousePos(svgPoint(e.clientX, e.clientY))}
      onMouseLeave={() => setMousePos(null)}
      onPointerDown={handleSVGPointerDown}
      onClick={handleSVGClick}
      onDoubleClick={handleSVGDoubleClick}
    >
      <defs>
        {markerColors.map((color) => (
          <marker key={color} id={markerId(color)} markerWidth="10" markerHeight="7" refX="8" refY="3.5" orient="auto">
            <polygon points="0 0, 10 3.5, 0 7" fill={color} />
          </marker>
        ))}
        <marker id="arrowhead-ghost" markerWidth="10" markerHeight="7" refX="9" refY="3.5" orient="auto">
          <polygon points="0 0, 10 3.5, 0 7" fill="#9a9a94" />
        </marker>
      </defs>

      <g ref={fieldRef} transform={transform}>
        <FieldLines />

        {arrows.map((a) => (
          <Arrow key={a.id} arrow={a} />
        ))}

        {/* Where each moving piece started this step */}
        {ghosts.map((t) => (
          <g key={`ghost-${t.id}`} opacity={0.28} aria-hidden style={{ pointerEvents: 'none' }}>
            <FieldToken token={t} selected={false} isDragging={false} instant turn={turn} scale={scale} onPointerDown={() => {}} onContextMenu={() => {}} />
          </g>
        ))}

        {/* Routes: dashed run lines from the ghost to the piece */}
        {routes.map((r) => (
          <g key={`route-${r.id}`} opacity={r.editable ? 1 : 0.35}>
            <polyline
              points={pts(r.points)}
              stroke={r.color}
              strokeWidth={2.5}
              strokeDasharray="7 6"
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
              markerEnd={`url(#${markerId(r.color)})`}
              style={{ pointerEvents: 'none' }}
            />
            {r.editable && canTouch && (
              // Wide invisible line: press anywhere on the route to bend it.
              <polyline
                data-handle
                points={pts(r.points)}
                stroke="transparent"
                strokeWidth={Math.max(22, finger * 1.4)}
                fill="none"
                style={{ cursor: 'copy', pointerEvents: 'stroke' }}
                onPointerDown={(e) => startRouteBend(e, r.id)}
              >
                <title>Drag to bend this route</title>
              </polyline>
            )}
            {r.editable &&
              r.points.slice(1, -1).map((p, i) => {
                const on = selection?.kind === 'bend' && selection.id === r.id && selection.index === i
                return (
                  <g key={i} data-handle style={{ cursor: canTouch ? 'move' : 'default' }} onPointerDown={(e) => startBendDrag(e, r.id, i)}>
                    <circle cx={p[0]} cy={p[1]} r={Math.max(16, finger)} fill="transparent" />
                    <circle cx={p[0]} cy={p[1]} r={on ? 7 : 5.5} fill="#ffffff" stroke={on ? '#03a5e3' : r.color} strokeWidth={on ? 3 : 2} />
                  </g>
                )
              })}
          </g>
        ))}

        {/* Line being drawn in Arrow mode */}
        {ghostLine.length >= 2 && (
          <polyline
            points={pts(ghostLine)}
            stroke="#9a9a94"
            strokeWidth={2}
            strokeDasharray="6,4"
            fill="none"
            markerEnd="url(#arrowhead-ghost)"
            style={{ pointerEvents: 'none' }}
          />
        )}
        {arrowPoints.map((p, i) => (
          <circle key={i} cx={p[0]} cy={p[1]} r={4} fill="#9a9a94" style={{ pointerEvents: 'none' }} />
        ))}

        {tokens.map((t) => (
          <FieldToken
            key={t.id}
            token={t}
            selected={selection?.kind === 'piece' && selection.id === t.id}
            isDragging={drag?.kind === 'piece' && drag.id === t.id}
            instant={instant}
            turn={turn}
            scale={scale}
            hitR={Math.max(PLAYER_R * scale, finger)}
            onPointerDown={(e) => startPieceDrag(e, t)}
            onContextMenu={(e) => {
              e.preventDefault()
              e.stopPropagation()
              if (editable) onTokenContextMenu(t.id, e.clientX, e.clientY)
            }}
          />
        ))}
      </g>
    </svg>
  )
}
