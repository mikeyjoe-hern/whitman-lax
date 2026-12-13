import { useEffect, useState } from 'react'
import {
  DndContext,
  KeyboardSensor,
  PointerSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { namedAnnouncements, restrictToVertical } from '../lib/dnd'
import { usePlan } from '../state/PlanContext'
import { useToast } from '../state/ToastContext'
import type { Drill } from '../types'
import type { Slot } from '../lib/time'
import AutoTextarea from './AutoTextarea'

export default function DrillTable({ day, slots }: { day: number; slots: Slot[] }) {
  const { plan, updateDay } = usePlan()
  const toast = useToast()
  const drills = plan.days[day].drills
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  function onDragEnd({ active, over }: DragEndEvent) {
    if (!over || active.id === over.id) return
    updateDay(day, (x) => {
      const from = x.drills.findIndex((d) => d.id === active.id)
      const to = x.drills.findIndex((d) => d.id === over.id)
      x.drills = arrayMove(x.drills, from, to)
    })
    toast('Reordered — times updated')
  }

  return (
    <div className="overflow-x-auto">
      <DndContext
        sensors={sensors}
        collisionDetection={closestCenter}
        onDragEnd={onDragEnd}
        modifiers={[restrictToVertical]}
        accessibility={{
          announcements: namedAnnouncements(
            (id) => drills.find((d) => d.id === id)?.name || 'drill',
            (id) => `position ${drills.findIndex((d) => d.id === id) + 1} of ${drills.length}`,
          ),
        }}
      >
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-ink text-left text-[10px] tracking-[.12em] text-white uppercase">
              <th className="w-5" aria-label="Reorder" />
              <th className="hidden w-[118px] px-2.5 py-[7px] font-normal min-[480px]:table-cell">Time</th>
              <th className="px-2.5 py-[7px] font-normal">Drill / Notes</th>
              <th className="w-[72px] px-2.5 py-[7px] font-normal">Mins</th>
              <th className="w-7" aria-label="Remove" />
            </tr>
          </thead>
          <SortableContext items={drills.map((d) => d.id)} strategy={verticalListSortingStrategy}>
            <tbody>
              {drills.map((drill, i) => (
                <DrillRow key={drill.id} day={day} drill={drill} slot={slots[i]} />
              ))}
            </tbody>
          </SortableContext>
        </table>
      </DndContext>
    </div>
  )
}

function DrillRow({ day, drill, slot }: { day: number; drill: Drill; slot?: Slot }) {
  const { updateDay } = usePlan()
  const toast = useToast()
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: drill.id,
  })

  const edit = (recipe: (d: Drill) => void) =>
    updateDay(day, (x) => {
      const d = x.drills.find((y) => y.id === drill.id)
      if (d) recipe(d)
    })

  // Duration commits on blur / Enter, like the start time.
  const [dur, setDur] = useState(String(drill.dur))
  useEffect(() => setDur(String(drill.dur)), [drill.dur])
  const commitDur = () => {
    const n = Math.min(240, Math.max(1, parseInt(dur, 10) || 1))
    setDur(String(n))
    if (n !== drill.dur) edit((d) => void (d.dur = n))
  }

  return (
    <tr
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`border-b border-line bg-white transition-colors even:bg-paper hover:bg-brand-wash ${
        isDragging ? 'relative z-10 opacity-60 shadow-lg' : ''
      }`}
    >
      <td className="w-5 py-[7px] pr-1 pl-2.5 align-middle">
        <button
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Drag to reorder ${drill.name || 'drill'}`}
          title="Drag to reorder"
          className="cursor-grab touch-none text-[13px] text-neutral-300 active:cursor-grabbing pointer-coarse:flex pointer-coarse:min-h-10 pointer-coarse:min-w-10 pointer-coarse:items-center pointer-coarse:justify-center"
        >
          ⠿
        </button>
      </td>
      <td className="hidden min-w-[110px] px-2.5 py-[7px] text-[11px] tracking-wide whitespace-nowrap text-brand min-[480px]:table-cell">
        {slot ? `${slot.start}–${slot.end}` : ''}
      </td>
      <td className="px-2.5 py-[7px]">
        {slot && (
          <div className="text-[11px] tracking-wide text-brand min-[480px]:hidden">
            {slot.start}–{slot.end}
          </div>
        )}
        <AutoTextarea
          singleLine
          aria-label="Drill name"
          placeholder="Drill name"
          value={drill.name}
          onChange={(v) => edit((d) => void (d.name = v))}
          onBlur={() => edit((d) => void (d.name = d.name.trim() || 'Untitled drill'))}
          className="text-[13px] text-ink placeholder:text-neutral-300 focus:border-brick focus:text-brick"
        />
        <AutoTextarea
          aria-label="Drill notes"
          placeholder="Notes…"
          value={drill.notes}
          onChange={(v) => edit((d) => void (d.notes = v))}
          className="mt-0.5 text-[11px] leading-snug font-light text-neutral-500 placeholder:text-neutral-300 focus:border-neutral-300 focus:text-slate"
        />
      </td>
      <td className="w-[72px] px-2.5 py-[7px] whitespace-nowrap">
        <div className="flex items-center gap-0.5">
          <input
            type="number"
            min={1}
            max={240}
            aria-label="Minutes"
            value={dur}
            onChange={(e) => setDur(e.target.value)}
            onBlur={commitDur}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            className="field w-8 border-neutral-300! text-right text-[13px] text-ink focus:border-ink! focus:text-brick"
          />
          <span className="text-[10px] text-neutral-400">min</span>
        </div>
      </td>
      <td className="px-1 text-center">
        <button
          onClick={() => {
            let index = -1
            updateDay(day, (x) => {
              index = x.drills.findIndex((d) => d.id === drill.id)
              x.drills = x.drills.filter((d) => d.id !== drill.id)
            })
            const removed = { ...drill }
            toast(`Removed "${drill.name || 'drill'}"`, {
              label: 'Undo',
              onClick: () =>
                updateDay(day, (x) => {
                  if (!x.drills.some((d) => d.id === removed.id)) x.drills.splice(Math.max(0, index), 0, removed)
                }),
            })
          }}
          aria-label={`Remove ${drill.name || 'drill'}`}
          className="px-1 py-0.5 text-[13px] text-neutral-300 transition-colors hover:text-brick pointer-coarse:flex pointer-coarse:min-h-10 pointer-coarse:min-w-10 pointer-coarse:items-center pointer-coarse:justify-center"
        >
          ✕
        </button>
      </td>
    </tr>
  )
}
