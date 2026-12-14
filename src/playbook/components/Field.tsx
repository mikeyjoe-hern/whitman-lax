import { useRef, useState, useEffect, useCallback } from 'react'
import type { ArrowPath, Mode, Token } from '../types'
import type { Pt } from '../play'
import FieldToken from './FieldToken'
import Arrow, { markerId } from './Arrow'
import { ARROW_COLORS } from './Toolbar'

// Field constants (10px = 1 yard, 110yd × 60yd)
const VB_W = 1100
const VB_H = 600
const VB_PAD = 60   // blank buffer around field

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

export type Selection = { kind: 'piece'; id: string } | { kind: 'bend'; id: string; index: number } | null

interface FieldProps {
  tokens: Token[]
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
      <rect
        x={-VB_PAD} y={-VB_PAD}
        width={VB_W + VB_PAD * 2} height={VB_H + VB_PAD * 2}
        fill="#ffffff"
      />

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

type Drag = { kind: 'piece'; id: string; ox: number; oy: number } | { kind: 'bend'; id: string; index: number }

const pts = (p: Pt[]) => p.map((q) => q.join(',')).join(' ')

export default function Field({
  tokens,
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
  // Tall spaces (a phone held upright) get the field standing up, so players stay big.
  const [vertical, setVertical] = useState(false)
  useEffect(() => {
    const el = svgRef.current?.parentElement
    if (!el) return
    const ro = new ResizeObserver(([entry]) => {
      const { width: w, height: h } = entry.contentRect
      const [fw, fh] = [VB_W + VB_PAD * 2, VB_H + VB_PAD * 2]
      // Whichever way round draws the field (and the players) bigger.
      setVertical(Math.min(w / fh, h / fw) > Math.min(w / fw, h / fh) * 1.05)
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])
  const [drag, setDrag] = useState<Drag | null>(null)
  // The click that ends a drag isn't a click on the field: don't let it clear the selection.
  const justDragged = useRef(false)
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
      const [x, y] = svgPoint(e.clientX, e.clientY)
      if (drag.kind === 'piece') onMovePiece(drag.id, [x - drag.ox, y - drag.oy])
      else onMoveBend(drag.id, drag.index, [x, y])
    }
    const onUp = () => {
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

  const startPieceDrag = (e: React.PointerEvent<SVGGElement>, token: Token) => {
    if (!canTouch || e.button !== 0) return
    e.stopPropagation()
    e.preventDefault()
    onSelect({ kind: 'piece', id: token.id })
    const [x, y] = svgPoint(e.clientX, e.clientY)
    onDragStart()
    setDrag({ kind: 'piece', id: token.id, ox: x - token.x, oy: y - token.y })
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
      viewBox={
        vertical
          ? `${-VB_PAD} ${-VB_PAD} ${VB_H + VB_PAD * 2} ${VB_W + VB_PAD * 2}`
          : `${-VB_PAD} ${-VB_PAD} ${VB_W + VB_PAD * 2} ${VB_H + VB_PAD * 2}`
      }
      preserveAspectRatio="xMidYMid meet"
      style={{
        width: '100%',
        height: '100%',
        cursor: editable && mode === 'arrow' ? 'crosshair' : 'default',
        display: 'block',
        touchAction: 'none', // dragging a player shouldn't scroll the page
      }}
      onMouseMove={(e) => mode === 'arrow' && setMousePos(svgPoint(e.clientX, e.clientY))}
      onMouseLeave={() => setMousePos(null)}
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

      {/* Turned a quarter turn when vertical: field (x, y) lands at (height - y, x). */}
      <g ref={fieldRef} transform={vertical ? `translate(${VB_H} 0) rotate(90)` : undefined}>
        <FieldLines />

        {arrows.map((a) => (
          <Arrow key={a.id} arrow={a} />
        ))}

        {/* Where each moving piece started this step */}
        {ghosts.map((t) => (
          <g key={`ghost-${t.id}`} opacity={0.28} aria-hidden style={{ pointerEvents: 'none' }}>
            <FieldToken token={t} selected={false} isDragging={false} instant upright={vertical} onPointerDown={() => {}} onContextMenu={() => {}} />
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
                strokeWidth={22}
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
                    <circle cx={p[0]} cy={p[1]} r={16} fill="transparent" />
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
            upright={vertical}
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
