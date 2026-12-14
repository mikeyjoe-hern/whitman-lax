import { useEffect, useState } from 'react'
import { X } from 'lucide-react'
import { loadHistory, loadHistoryVersion, type HistoryEntry } from '../lib/supabase'
import type { PlanState } from '../types'
import Modal from './Modal'
import { useConfirm } from '../state/ConfirmContext'

const when = (iso: string) =>
  new Date(iso).toLocaleString('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

type Load = { kind: 'loading' } | { kind: 'error'; message: string } | { kind: 'ready'; entries: HistoryEntry[] }

/** Earlier saved versions of the plan, with a way to bring one back. */
export default function HistoryModal({
  onClose,
  onRestore,
}: {
  onClose: () => void
  onRestore: (plan: PlanState, label: string) => void
}) {
  const [load, setLoad] = useState<Load>({ kind: 'loading' })
  const [busy, setBusy] = useState<number | null>(null)
  const confirm = useConfirm()

  useEffect(() => {
    loadHistory()
      .then((entries) => setLoad({ kind: 'ready', entries }))
      .catch((e) => {
        console.error(e)
        const missing = /team_state_history|does not exist|schema cache/i.test(String(e?.message))
        setLoad({
          kind: 'error',
          message: missing
            ? 'History isn’t set up yet. Run supabase/migrations/003_history.sql in Supabase to turn it on.'
            : 'Couldn’t load history. Check your connection and try again.',
        })
      })
  }, [])

  async function restore(entry: HistoryEntry) {
    const label = when(entry.savedAt)
    const ok = await confirm({
      title: 'Restore this version?',
      message: `The whole plan goes back to how it was on ${label}. You can undo right after.`,
      confirmLabel: 'Restore',
    })
    if (!ok) return
    setBusy(entry.id)
    try {
      onRestore(await loadHistoryVersion(entry.id), label)
    } catch (e) {
      console.error(e)
      setLoad({ kind: 'error', message: 'Couldn’t load that version. Try again.' })
    } finally {
      setBusy(null)
    }
  }

  return (
    <Modal title="Version history" onClose={onClose} className="flex max-h-[80vh] max-w-[480px] flex-col sm:w-[90vw]">
      <div className="flex items-center justify-between px-5 pt-4 pb-1">
        <h2 className="text-lg font-semibold">Version history</h2>
        <button onClick={onClose} aria-label="Close" className="-mr-1.5 flex rounded-lg p-1.5 text-neutral-500 transition-colors hover:bg-paper hover:text-ink">
          <X size={18} aria-hidden />
        </button>
      </div>
      <p className="px-5 pb-3 text-xs text-neutral-500">
        A copy is kept about every 10 minutes of editing, and whenever a different coach saves.
      </p>

      <div className="min-h-24 overflow-y-auto border-t border-line">
        {load.kind === 'loading' && <p className="animate-breathe px-5 py-6 text-sm text-neutral-500">Loading…</p>}
        {load.kind === 'error' && <p className="px-5 py-6 text-sm text-brick">{load.message}</p>}
        {load.kind === 'ready' && load.entries.length === 0 && (
          <p className="px-5 py-6 text-sm text-neutral-500">No earlier versions yet. They’ll appear here as the plan changes.</p>
        )}
        {load.kind === 'ready' && (
          <ul>
            {load.entries.map((e) => (
              <li key={e.id} className="flex items-center gap-3 border-b border-line px-5 py-3 transition-colors hover:bg-paper">
                <div className="min-w-0 flex-1">
                  <div className="text-sm text-ink">{when(e.savedAt)}</div>
                  <div className="truncate text-xs text-neutral-500">
                    {e.savedBy ? e.savedBy.split('@')[0] : 'Unknown'}
                    {e.firstDate ? ` · Day 1: ${e.firstDate}` : ''}
                  </div>
                </div>
                <button
                  onClick={() => restore(e)}
                  disabled={busy !== null}
                  className="btn-quiet shrink-0 disabled:opacity-50"
                >
                  {busy === e.id ? 'Loading…' : 'Restore'}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </Modal>
  )
}
