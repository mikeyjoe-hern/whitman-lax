import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'

interface ToastAction {
  label: string
  onClick: () => void
}

interface Toast {
  id: number
  message: string
  action?: ToastAction
}

type Show = (message: string, action?: ToastAction) => void

const ToastContext = createContext<Show>(() => {})

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([])
  const seq = useRef(0)

  const dismiss = useCallback((id: number) => setToasts((t) => t.filter((x) => x.id !== id)), [])

  const show = useCallback<Show>(
    (message, action) => {
      const id = ++seq.current
      setToasts((t) => [...t.slice(-3), { id, message, action }])
      // Toasts with an Undo button stay long enough to use it.
      setTimeout(() => dismiss(id), action ? 7000 : message.length > 40 ? 5000 : 2400)
    },
    [dismiss],
  )

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div
        className="pointer-events-none fixed right-3 bottom-3 left-3 z-[999] flex flex-col items-end gap-2 sm:right-5 sm:bottom-5 sm:left-auto"
        aria-live="polite"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className="animate-toast-in flex max-w-sm items-center gap-4 rounded-xl bg-ink px-4 py-2.5 text-sm text-white shadow-[0_8px_24px_rgba(0,0,0,.2)]"
          >
            <span>{t.message}</span>
            {t.action && (
              <button
                className="pointer-events-auto -my-1.5 -mr-1.5 rounded-lg px-3 py-1.5 font-semibold text-brand-light transition-colors hover:bg-white/10 hover:text-white"
                onClick={() => {
                  t.action!.onClick()
                  dismiss(t.id)
                }}
              >
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  )
}

export const useToast = () => useContext(ToastContext)
