import type { Token } from '../types'

// Offense solid blue, defensive middies white with a blue ring, defense white with a
// dark ring, goalie amber: readable at a glance.
const STYLES: Record<Token['type'], { fill: string; stroke: string; text: string }> = {
  attack: { fill: '#0277a8', stroke: '#025f87', text: '#ffffff' },
  midfield: { fill: '#0277a8', stroke: '#025f87', text: '#ffffff' },
  dm: { fill: '#ffffff', stroke: '#0277a8', text: '#0277a8' },
  defense: { fill: '#ffffff', stroke: '#272727', text: '#272727' },
  lsm: { fill: '#ffffff', stroke: '#272727', text: '#272727' },
  goalie: { fill: '#fbbf24', stroke: '#b45309', text: '#272727' },
  ball: { fill: '#ffffff', stroke: '#272727', text: '' },
  cone: { fill: '#f97316', stroke: '#c2410c', text: '' },
}

export const tokenStyle = (type: Token['type']) => STYLES[type]

/** The color a piece's route is drawn in: its own color, or its ring on white pieces. */
export function routeColor(type: Token['type'], customColor?: string): string {
  if (customColor) return customColor
  const s = STYLES[type]
  return s.fill === '#ffffff' ? s.stroke : s.fill
}

export const PLAYER_R = 16
const BALL_R = 7
const CONE_R = 10
const RING = '#03a5e3'
/** Outline of the player with the ball. */
export const BALL_RING = '#f97316'

interface FieldTokenProps {
  token: Token
  selected: boolean
  isDragging: boolean
  /** Follows the playhead frame by frame: no glide. */
  instant?: boolean
  /** Degrees the field is turned; the piece turns back so letters read upright. */
  turn?: number
  /** Drawn bigger on the half field, where there's room. */
  scale?: number
  /** Invisible touch area radius, in field units: at least a fingertip on screen. */
  hitR?: number
  onPointerDown: (e: React.PointerEvent<SVGGElement>) => void
  onContextMenu: (e: React.MouseEvent<SVGGElement>) => void
}

export default function FieldToken({ token, selected, isDragging, instant, turn = 0, scale = 1, hitR = 0, onPointerDown, onContextMenu }: FieldTokenProps) {
  const def = STYLES[token.type]
  const { x, y, customColor } = token
  const label = token.type === 'ball' ? 'Ball' : token.type === 'cone' ? 'Cone' : token.hasBall ? `${token.label}, has the ball` : token.label
  // Three-letter labels (LSM) get a slightly bigger marker so the text stays readable.
  const long = token.label.length > 2
  const r = token.type === 'ball' ? BALL_R : token.type === 'cone' ? CONE_R : long ? PLAYER_R + 3 : PLAYER_R

  let shape: React.ReactNode
  if (token.type === 'cone') {
    shape = (
      <polygon
        points={`0,${-CONE_R} ${CONE_R * 0.87},${CONE_R * 0.5} ${-CONE_R * 0.87},${CONE_R * 0.5}`}
        fill={customColor ?? def.fill}
        stroke={customColor ?? def.stroke}
        strokeWidth={2}
        strokeLinejoin="round"
      />
    )
  } else if (token.type === 'ball') {
    shape = <circle r={BALL_R} fill={def.fill} stroke={customColor ?? def.stroke} strokeWidth={2} />
  } else {
    const fontSize = long ? 12 : token.label.length > 1 ? 12 : 13
    shape = (
      <>
        <circle r={r} fill={customColor ?? def.fill} stroke={token.hasBall ? BALL_RING : (customColor ?? def.stroke)} strokeWidth={token.hasBall ? 4 : 2} />
        <text
          textAnchor="middle"
          dominantBaseline="central"
          fontSize={fontSize}
          fontWeight="800"
          letterSpacing={long ? -0.6 : 0}
          fill={customColor ? '#ffffff' : def.text}
          fontFamily="Inter, system-ui, sans-serif"
          style={{ pointerEvents: 'none', userSelect: 'none' }}
        >
          {token.label}
        </text>
      </>
    )
  }

  return (
    // Outer group places the piece; it glides when moved by Reset, follows instantly while dragged.
    <g
      onPointerDown={onPointerDown}
      onContextMenu={onContextMenu}
      role="img"
      aria-label={label}
      style={{
        transform: `translate(${x}px, ${y}px)`,
        transition: isDragging || instant ? 'none' : 'transform 0.35s cubic-bezier(.2,.8,.2,1)',
        cursor: isDragging ? 'grabbing' : 'grab',
      }}
    >
      {/* Fingertip-sized touch area, even when the piece is drawn small. */}
      {hitR > r * scale && <circle r={hitR} fill="transparent" />}
      <g className="animate-pop-in">
        {/* Picked up: grows a little and casts a shadow. */}
        <g
          style={{
            transform: `rotate(${-turn}deg) scale(${scale * (isDragging ? 1.14 : 1)})`,
            transition: 'transform 0.14s ease-out',
            filter: isDragging ? 'drop-shadow(0 4px 6px rgba(0,0,0,.28))' : undefined,
          }}
        >
          {selected && <circle r={r + 5} fill="none" stroke={RING} strokeWidth={2.5} opacity={0.9} />}
          {shape}
        </g>
      </g>
    </g>
  )
}
