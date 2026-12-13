import { useLayoutEffect, useRef, type TextareaHTMLAttributes } from 'react'

type Props = Omit<TextareaHTMLAttributes<HTMLTextAreaElement>, 'onChange' | 'value'> & {
  value: string
  onChange: (value: string) => void
  /** Enter finishes editing instead of adding a line. */
  singleLine?: boolean
}

function fit(el: HTMLTextAreaElement) {
  if (!el.offsetParent) return // hidden: measure once it's shown
  el.style.height = 'auto'
  el.style.height = `${el.scrollHeight}px`
}

/** A textarea that grows with its content, so notes look like plain text. */
export default function AutoTextarea({ value, onChange, singleLine, className = '', onKeyDown, ...rest }: Props) {
  const ref = useRef<HTMLTextAreaElement>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (el) fit(el)
  }, [value])

  // Re-fit when the box changes width or goes from hidden to shown (day tabs on phones).
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    let lastWidth = el.clientWidth
    const ro = new ResizeObserver(() => {
      if (el.clientWidth !== lastWidth) {
        lastWidth = el.clientWidth
        fit(el)
      }
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  return (
    <textarea
      ref={ref}
      rows={1}
      spellCheck={false}
      value={value}
      onChange={(e) => onChange(singleLine ? e.target.value.replace(/\n/g, ' ') : e.target.value)}
      onKeyDown={(e) => {
        if (singleLine && e.key === 'Enter') {
          e.preventDefault()
          e.currentTarget.blur()
        }
        onKeyDown?.(e)
      }}
      className={`field block w-full resize-none overflow-hidden ${className}`}
      {...rest}
    />
  )
}
