import { useRef, useState } from 'react'
import { usePlan } from '../state/PlanContext'
import { useToast } from '../state/ToastContext'
import { savePlan, supabase } from '../lib/supabase'
import { formatShortDate } from '../lib/time'
import DayPanel from './DayPanel'
import DepthChart from './DepthChart'
import DrillLibraryModal from './DrillLibraryModal'

export default function PlanApp({ initialVersion }: { initialVersion: number }) {
  const { plan } = usePlan()
  const toast = useToast()
  const version = useRef(initialVersion)
  const [saving, setSaving] = useState(false)
  const [activeDay, setActiveDay] = useState(0)
  const [libraryForDay, setLibraryForDay] = useState<number | null>(null)

  async function save() {
    if (saving) return
    setSaving(true)
    toast('Saving…')
    const result = await savePlan(plan, version.current)
    setSaving(false)
    if (result.ok) {
      version.current = result.version
      toast('Saved')
    } else {
      toast(result.message)
    }
  }

  async function signOut() {
    await supabase?.auth.signOut()
    location.reload()
  }

  return (
    <div className="animate-fade-in flex min-h-screen flex-col">
      <header className="sticky top-0 z-[100] flex flex-wrap items-center justify-between gap-2 border-t-[6px] border-b-[5px] border-brand bg-ink px-3.5 py-2 sm:px-6 sm:py-3">
        <h1 className="text-[1.7em] font-bold tracking-wide text-brand uppercase">
          Whitman <span className="text-[.52em] font-light text-white">LAX Practice Plan</span>
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`${import.meta.env.BASE_URL}playbook/`}
            className="border border-neutral-600 bg-slate px-4.5 py-[7px] text-xs tracking-[.12em] text-white uppercase transition-colors hover:bg-black"
          >
            Playbook
          </a>
          <button
            onClick={save}
            disabled={saving}
            className="bg-brand px-4.5 py-[7px] text-xs tracking-[.12em] text-white uppercase transition-colors hover:bg-brand-light disabled:opacity-60"
          >
            💾 Save
          </button>
          <button
            onClick={signOut}
            className="border border-neutral-600 bg-slate px-4.5 py-[7px] text-xs tracking-[.12em] text-white uppercase transition-colors hover:bg-black"
          >
            Sign out
          </button>
        </div>
      </header>

      <main className="flex w-full flex-1 flex-col">
        {/* Day tabs: phones only */}
        <nav className="sticky top-[62px] z-[90] flex border-b-2 border-brand bg-ink min-[701px]:hidden" aria-label="Days">
          {plan.days.map((_, d) => (
            <button
              key={d}
              onClick={() => setActiveDay(d)}
              aria-current={activeDay === d}
              className={`flex-1 py-2.5 text-[11px] font-bold tracking-widest uppercase transition-colors ${
                activeDay === d ? 'text-brand shadow-[inset_0_-2px_0_var(--color-brand)]' : 'text-neutral-500'
              }`}
            >
              Day {d + 1}
            </button>
          ))}
        </nav>

        <div className="w-full min-[701px]:grid min-[701px]:grid-cols-3">
          {plan.days.map((_, d) => (
            <div
              key={d}
              className={`min-w-0 px-3.5 py-3 min-[701px]:block min-[701px]:px-5.5 min-[701px]:py-4 min-[701px]:not-last:border-r-2 min-[701px]:not-last:border-line ${
                activeDay === d ? 'block' : 'hidden'
              }`}
            >
              <DayPanel day={d} onAddDrill={() => setLibraryForDay(d)} />
            </div>
          ))}
        </div>

        <DepthChart />
      </main>

      <footer className="flex flex-wrap justify-between gap-1.5 bg-ink px-3.5 py-2.5 text-[11px] tracking-widest text-neutral-400 uppercase sm:px-6">
        <div>
          Walt Whitman High School · <span className="text-brand">Lacrosse</span>
        </div>
        <div>
          Practice <span className="text-white">{formatShortDate(plan.days[0].dateValue)}</span>
        </div>
      </footer>

      {libraryForDay !== null && <DrillLibraryModal day={libraryForDay} onClose={() => setLibraryForDay(null)} />}
    </div>
  )
}
