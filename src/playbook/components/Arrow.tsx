import type { ArrowPath } from '../types'

/** Marker id for an arrow color; Field defines one marker per color. */
export const markerId = (color: string) => `arrowhead-${color.replace('#', '')}`

export default function Arrow({ arrow }: { arrow: ArrowPath }) {
  if (arrow.points.length < 2) return null
  return (
    <polyline
      points={arrow.points.map((p) => p.join(',')).join(' ')}
      stroke={arrow.color}
      strokeWidth={3}
      strokeLinecap="round"
      strokeLinejoin="round"
      fill="none"
      markerEnd={`url(#${markerId(arrow.color)})`}
      // Draws itself from start to end once, when it's added.
      pathLength={1}
      strokeDasharray={arrow.dashed ? undefined : 1}
      className="animate-draw"
      style={{ pointerEvents: 'none' }}
    />
  )
}
