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
            className="animate-toast-in flex max-w-sm items-center gap-4 border-l-4 border-brand bg-ink px-5 py-2 text-xs tracking-widest text-white uppercase shadow-lg"
          >
            <span>{t.message}</span>
            {t.action && (
              <button
                className="pointer-events-auto -my-2 -mr-3 px-3 py-2 font-bold text-brand-light hover:text-white"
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
