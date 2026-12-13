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
      className="fixed inset-0 z-[500] flex animate-[fade-in_.15s_ease-out_both] items-center justify-center bg-ink/80 backdrop-blur-[3px]"
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`animate-modal-in w-[calc(100vw-24px)] border-t-[6px] border-brand bg-white shadow-[0_12px_40px_rgba(0,0,0,.22)] ${className}`}
      >
        {children}
      </div>
    </div>
  )
}
