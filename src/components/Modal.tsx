import { useEffect, type ReactNode } from 'react'

interface Props {
  title: string
  onClose: () => void
  children: ReactNode
  className?: string
}

/** Dimmed overlay with a centered box. Closes on Escape or a click outside. */
export default function Modal({ title, onClose, children, className = '' }: Props) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-[500] flex animate-[fade-in_.15s_ease-out_both] items-center justify-center bg-ink/60 backdrop-blur-[2px]"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`animate-modal-in w-[calc(100vw-24px)] overflow-hidden rounded-2xl bg-white shadow-[0_16px_48px_rgba(0,0,0,.24)] ${className}`}
      >
        {children}
      </div>
    </div>
  )
}
