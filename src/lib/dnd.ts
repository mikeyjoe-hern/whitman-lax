import type { Modifier } from '@dnd-kit/core'

/** Let a dragged item move only up and down. */
export const restrictToVertical: Modifier = ({ transform }) => ({ ...transform, x: 0 })
