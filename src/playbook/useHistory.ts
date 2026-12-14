import { useCallback, useRef, useState } from 'react'

const LIMIT = 100

/**
 * Undo / redo for one value. `apply` is a single undoable change; for a drag or a
 * text field, call `begin` once when it starts and `replace` as it changes, so the
 * whole gesture undoes in one step.
 */
export function useHistory<T>(initial: T | (() => T)) {
  const [present, setPresent] = useState<T>(initial)
  const presentRef = useRef(present)
  presentRef.current = present
  const past = useRef<T[]>([])
  const future = useRef<T[]>([])
  const [, bump] = useState(0) // re-render when only the stacks change

  const begin = useCallback(() => {
    past.current = [...past.current.slice(-(LIMIT - 1)), presentRef.current]
    future.current = []
    bump((n) => n + 1)
  }, [])

  const replace = useCallback((next: T | ((prev: T) => T)) => {
    setPresent((prev) => {
      const value = typeof next === 'function' ? (next as (p: T) => T)(prev) : next
      presentRef.current = value
      return value
    })
  }, [])

  const apply = useCallback(
    (next: T | ((prev: T) => T)) => {
      begin()
      replace(next)
    },
    [begin, replace],
  )

  const undo = useCallback(() => {
    const prev = past.current.at(-1)
    if (prev === undefined) return
    past.current = past.current.slice(0, -1)
    future.current = [presentRef.current, ...future.current]
    presentRef.current = prev
    setPresent(prev)
  }, [])

  const redo = useCallback(() => {
    const next = future.current[0]
    if (next === undefined) return
    future.current = future.current.slice(1)
    past.current = [...past.current, presentRef.current]
    presentRef.current = next
    setPresent(next)
  }, [])

  /** Start over from a new value with no history (opening a different play). */
  const reset = useCallback((value: T) => {
    past.current = []
    future.current = []
    presentRef.current = value
    setPresent(value)
  }, [])

  return {
    present,
    begin,
    replace,
    apply,
    undo,
    redo,
    reset,
    canUndo: past.current.length > 0,
    canRedo: future.current.length > 0,
  }
}
