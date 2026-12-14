import { useEffect, useRef } from 'react'

export const TOKEN_COLORS = [
  { color: '#0277a8', label: 'Blue' },
  { color: '#a61e0a', label: 'Red' },
  { color: '#15803d', label: 'Green' },
  { color: '#ea580c', label: 'Orange' },
  { color: '#272727', label: 'Black' },
  { color: '#7c3aed', label: 'Purple' },
  { color: '#b45309', label: 'Amber' },
  { color: '#0d9488', label: 'Teal' },
]

interface ColorMenuProps {
  x: number
  y: number
  current?: string
  onSelect: (color: string) => void
  onClose: () => void
}

/** Right-click menu for a player's color, styled like the plan's ⋯ menu. */
export default function ColorMenu({ x, y, current, onSelect, onClose }: ColorMenuProps) {
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) onClose()
    }
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    // Deferred so the right-click that opened it doesn't close it.
    const id = setTimeout(() => window.addEventListener('pointerdown', onDown), 50)
    window.addEventListener('keydown', onKey)
    return () => {
      clearTimeout(id)
      window.removeEventListener('pointerdown', onDown)
      window.removeEventListener('keydown', onKey)
    }
  }, [onClose])

  const menuW = 176
  const menuH = 96
  const left = Math.max(8, Math.min(x, window.innerWidth - menuW - 8))
  const top = Math.max(8, Math.min(y, window.innerHeight - menuH - 8))

  return (
    <div
      ref={ref}
      role="menu"
      aria-label="Player color"
      className="animate-menu-in fixed z-[1000] origin-top-left rounded-xl bg-white p-3 shadow-[0_12px_32px_rgba(0,0,0,.18)]"
      style={{ left, top, width: menuW }}
      onContextMenu={(e) => e.preventDefault()}
    >
      <div className="label mb-2">Player color</div>
      <div className="grid grid-cols-4 gap-2">
        {TOKEN_COLORS.map(({ color, label }) => (
          <button
            key={color}
            role="menuitemradio"
            aria-checked={current === color}
            title={label}
            aria-label={label}
            onClick={() => {
              onSelect(color)
              onClose()
            }}
            className={`size-7 rounded-full transition-transform duration-150 hover:scale-110 ${current === color ? 'ring-2 ring-brand ring-offset-2' : ''}`}
            style={{ background: color }}
          />
        ))}
      </div>
    </div>
  )
}
