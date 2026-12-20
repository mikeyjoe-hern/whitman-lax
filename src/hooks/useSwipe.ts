import { useEffect, useRef, type RefObject } from 'react'

/** Things a swipe should never start on: typing, drag handles, and anything that opts out. */
const IGNORE = 'input, textarea, select, [contenteditable="true"], .touch-none, [data-no-swipe]'

/** True when the touch began inside something that scrolls sideways on its own (like the day tabs). */
function inSideScroller(target: Element, root: Element): boolean {
  for (let el: Element | null = target; el && el !== root; el = el.parentElement) {
    const { overflowX } = getComputedStyle(el)
    if ((overflowX === 'auto' || overflowX === 'scroll') && el.scrollWidth > el.clientWidth) return true
  }
  return false
}

/**
 * Calls onSwipe('left' | 'right') when a finger swipes sideways across the element.
 * A swipe must be mostly sideways, at least 50px, and quick, so scrolling the page,
 * dragging drills or players, and typing never count.
 */
export function useSwipe(ref: RefObject<HTMLElement | null>, onSwipe: (dir: 'left' | 'right') => void, enabled = true) {
  const latest = useRef(onSwipe)
  latest.current = onSwipe
  useEffect(() => {
    const el = ref.current
    if (!el || !enabled) return
    let start: { x: number; y: number; t: number } | null = null

    const down = (e: TouchEvent) => {
      const target = e.target as Element
      if (e.touches.length !== 1 || target.closest(IGNORE) || inSideScroller(target, el)) {
        start = null
        return
      }
      start = { x: e.touches[0].clientX, y: e.touches[0].clientY, t: e.timeStamp }
    }
    const move = (e: TouchEvent) => {
      if (e.touches.length !== 1) start = null
    }
    const up = (e: TouchEvent) => {
      if (!start) return
      const t = e.changedTouches[0]
      const dx = t.clientX - start.x
      const dy = t.clientY - start.y
      const quick = e.timeStamp - start.t < 700
      start = null
      if (!quick || Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy) * 1.5) return
      if (window.getSelection()?.toString()) return
      latest.current(dx < 0 ? 'left' : 'right')
    }
    const cancel = () => {
      start = null
    }

    el.addEventListener('touchstart', down, { passive: true })
    el.addEventListener('touchmove', move, { passive: true })
    el.addEventListener('touchend', up)
    el.addEventListener('touchcancel', cancel)
    return () => {
      el.removeEventListener('touchstart', down)
      el.removeEventListener('touchmove', move)
      el.removeEventListener('touchend', up)
      el.removeEventListener('touchcancel', cancel)
    }
  }, [ref, enabled])
}

/** A short slide-in from the side the new content comes from. Skipped for reduced motion. */
export function slideIn(el: Element | null | undefined, from: 'left' | 'right') {
  if (!el || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return
  const x = from === 'right' ? 28 : -28
  el.animate([{ transform: `translateX(${x}px)`, opacity: 0.4 }, { transform: 'none', opacity: 1 }], {
    duration: 180,
    easing: 'ease-out',
  })
}
