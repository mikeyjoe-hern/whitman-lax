import type { Announcements, Modifier, UniqueIdentifier } from '@dnd-kit/core'

/** Let a dragged item move only up and down. */
export const restrictToVertical: Modifier = ({ transform }) => ({ ...transform, x: 0 })


/** Screen-reader messages that use names ("Warm Up") instead of internal ids. */
export function namedAnnouncements(
  nameOf: (id: UniqueIdentifier) => string,
  positionOf: (id: UniqueIdentifier) => string,
): Announcements {
  return {
    onDragStart: ({ active }) => `Picked up ${nameOf(active.id)}.`,
    onDragOver: ({ active, over }) =>
      over ? `${nameOf(active.id)} is over ${positionOf(over.id)}.` : `${nameOf(active.id)} is not over a list.`,
    onDragEnd: ({ active, over }) =>
      over ? `Dropped ${nameOf(active.id)} at ${positionOf(over.id)}.` : `Dropped ${nameOf(active.id)}.`,
    onDragCancel: ({ active }) => `Cancelled moving ${nameOf(active.id)}.`,
  }
}
