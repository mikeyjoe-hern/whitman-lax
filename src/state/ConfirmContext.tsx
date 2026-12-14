import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'

export interface ConfirmOptions {
  title: string
  message?: ReactNode
  /** Text of the button that goes ahead, e.g. "Restore". */
  confirmLabel?: string
  cancelLabel?: string
  /** Red button, for choices that throw work away. */
  danger?: boolean
}

type Ask = (options: ConfirmOptions) => Promise<boolean>

const ConfirmContext = createContext<Ask | null>(null)

/**
 * In-app replacement for window.confirm(): `await confirm({...})` resolves true or
 * false. Native confirm boxes are blocked in some browsers and embedded views (and
 * answer "Cancel" without asking), and they look out of place on phones.
 */
export function ConfirmProvider({ children }: { children: ReactNode }) {
  const [pending, setPending] = useState<(ConfirmOptions & { resolve: (ok: boolean) => void }) | null>(null)

  const ask = useCallback<Ask>(
    (options) =>
      new Promise<boolean>((resolve) => {
        setPending((prev) => {
          prev?.resolve(false) // a new question replaces an unanswered one
          return { ...options, resolve }
        })
      }),
    [],
  )

  const answer = useCallback(
    (ok: boolean) =>
      setPending((p) => {
        p?.resolve(ok)
        return null
      }),
    [],
  )

  return (
    <ConfirmContext.Provider value={ask}>
      {children}
      {pending && <ConfirmDialog options={pending} onAnswer={answer} />}
    </ConfirmContext.Provider>
  )
}

function ConfirmDialog({ options, onAnswer }: { options: ConfirmOptions; onAnswer: (ok: boolean) => void }) {
  const okRef = useRef<HTMLButtonElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const returnFocus = useRef<Element | null>(document.activeElement)

  useEffect(() => {
    // Risky choices start on Cancel so a stray Enter doesn't throw work away.
    ;(options.danger ? cancelRef : okRef).current?.focus()
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        // Capture phase, and stop here, so a window underneath doesn't close too.
        e.stopPropagation()
        onAnswer(false)
      } else if (e.key === 'Tab') {
        // Keep focus inside the two buttons.
        const items = [cancelRef.current, okRef.current].filter(Boolean) as HTMLElement[]
        const i = items.indexOf(document.activeElement as HTMLElement)
        e.preventDefault()
        items[(i + (e.shiftKey ? -1 : 1) + items.length) % items.length]?.focus()
      }
    }
    window.addEventListener('keydown', onKey, true)
    const back = returnFocus.current
    return () => {
      window.removeEventListener('keydown', onKey, true)
      if (back instanceof HTMLElement && back.isConnected) back.focus()
    }
  }, [onAnswer, options.danger])

  return createPortal(
    <div
      className="fixed inset-0 z-[700] flex animate-[fade-in_.15s_ease-out_both] items-end justify-center bg-ink/60 p-3 backdrop-blur-[2px] sm:items-center"
      onMouseDown={(e) => e.target === e.currentTarget && onAnswer(false)}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="confirm-title"
        aria-describedby={options.message ? 'confirm-message' : undefined}
        className="animate-modal-in w-full max-w-[400px] rounded-2xl bg-white p-5 shadow-[0_16px_48px_rgba(0,0,0,.24)]"
      >
        <h2 id="confirm-title" className="text-lg font-semibold text-ink">
          {options.title}
        </h2>
        {options.message && (
          <div id="confirm-message" className="mt-1.5 text-[15px] leading-relaxed text-neutral-600">
            {options.message}
          </div>
        )}
        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            ref={cancelRef}
            onClick={() => onAnswer(false)}
            className="rounded-lg border border-line px-4 py-2.5 text-[15px] font-medium text-ink transition-colors hover:bg-paper sm:py-2"
          >
            {options.cancelLabel ?? 'Cancel'}
          </button>
          <button
            ref={okRef}
            onClick={() => onAnswer(true)}
            className={`rounded-lg px-4 py-2.5 text-[15px] font-semibold text-white transition-colors sm:py-2 ${
              options.danger ? 'bg-brick hover:bg-brick-light' : 'bg-brand-ink hover:bg-brand-ink-hover'
            }`}
          >
            {options.confirmLabel ?? 'OK'}
          </button>
        </div>
      </div>
    </div>,
    document.body,
  )
}

export function useConfirm(): Ask {
  const ask = useContext(ConfirmContext)
  if (!ask) throw new Error('useConfirm must be used inside ConfirmProvider')
  return ask
}
