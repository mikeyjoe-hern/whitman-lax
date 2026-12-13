import { useEffect, useRef, useState } from 'react'
import { GripVertical, X } from 'lucide-react'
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
  // Drills that were there when the page opened don't animate in; new ones do.
  const firstIds = useRef(new Set(drills.map((d) => d.id)))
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
            <tr className="border-y border-line bg-paper/60 text-left text-xs font-semibold tracking-wider text-neutral-500 uppercase">
              <th className="w-6" aria-label="Reorder" />
              <th className="hidden w-[132px] px-2 py-2 font-semibold min-[480px]:table-cell">Time</th>
              <th className="px-2 py-2 font-semibold">Drill</th>
              <th className="w-[76px] px-2 py-2 text-right font-semibold">Mins</th>
              <th className="w-9" aria-label="Remove" />
            </tr>
          </thead>
          <SortableContext items={drills.map((d) => d.id)} strategy={verticalListSortingStrategy}>
            <tbody>
              {drills.map((drill, i) => (
                <DrillRow key={drill.id} day={day} drill={drill} slot={slots[i]} isNew={!firstIds.current.has(drill.id)} />
              ))}
            </tbody>
          </SortableContext>
        </table>
      </DndContext>
    </div>
  )
}

function DrillRow({ day, drill, slot, isNew }: { day: number; drill: Drill; slot?: Slot; isNew: boolean }) {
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
  const [removing, setRemoving] = useState(false)
  const commitDur = () => {
    const n = Math.min(240, Math.max(1, parseInt(dur, 10) || 1))
    setDur(String(n))
    if (n !== drill.dur) edit((d) => void (d.dur = n))
  }

  return (
    <tr
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`group border-b border-line bg-white transition-[background-color,opacity,scale,box-shadow] duration-150 last:border-b-0 hover:bg-brand-wash/60 ${
        isNew ? 'animate-row-in' : ''
      } ${removing ? 'pointer-events-none opacity-0' : ''} ${
        isDragging ? 'relative z-10 scale-[1.02] shadow-[0_8px_24px_rgba(0,0,0,.14)]' : ''
      }`}
    >
      <td className="w-6 py-2.5 pr-0 pl-2 align-top">
        <button
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          aria-label={`Drag to reorder ${drill.name || 'drill'}`}
          title="Drag to reorder"
          className="mt-0.5 flex cursor-grab touch-none text-neutral-400 transition-opacity duration-150 pointer-fine:opacity-40 pointer-fine:group-hover:opacity-100 pointer-fine:group-focus-within:opacity-100 focus-visible:opacity-100 active:cursor-grabbing pointer-coarse:flex pointer-coarse:min-h-10 pointer-coarse:min-w-10 pointer-coarse:items-center pointer-coarse:justify-center"
        >
          <GripVertical size={16} aria-hidden />
        </button>
      </td>
      <td className="hidden min-w-[120px] px-2 py-3 align-top text-[13px] whitespace-nowrap text-neutral-500 tabular-nums min-[480px]:table-cell">
        {slot ? `${slot.start}–${slot.end}` : ''}
      </td>
      <td className="px-2 py-2.5">
        {slot && (
          <div className="text-[13px] text-neutral-500 tabular-nums min-[480px]:hidden">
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
          className="text-[15px] font-medium text-ink placeholder:text-neutral-400"
        />
        <AutoTextarea
          aria-label="Drill notes"
          placeholder="Notes…"
          value={drill.notes}
          onChange={(v) => edit((d) => void (d.notes = v))}
          className="mt-0.5 text-[13px] leading-snug text-neutral-500 placeholder:text-neutral-400 focus:text-slate"
        />
      </td>
      <td className="w-[76px] px-2 py-2.5 align-top whitespace-nowrap">
        <div className="flex items-baseline justify-end gap-1">
          <input
            type="number"
            min={1}
            max={240}
            aria-label="Minutes"
            value={dur}
            onChange={(e) => setDur(e.target.value)}
            onBlur={commitDur}
            onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
            className="field w-9 border-neutral-200! text-right text-[15px] font-medium text-ink tabular-nums focus:border-brand!"
          />
          <span className="text-xs text-neutral-500">min</span>
        </div>
      </td>
      <td className="px-1 py-2 text-center align-top">
        <button
          onClick={() => {
            setRemoving(true)
            // Let the row fade out before it leaves the list.
            setTimeout(() => {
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
            }, 150)
          }}
          aria-label={`Remove ${drill.name || 'drill'}`}
          className="inline-flex rounded-md p-1 text-neutral-400 transition-[color,opacity,background-color] hover:bg-[#fff3f1] duration-150 hover:text-brick pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:group-focus-within:opacity-100 focus-visible:opacity-100 pointer-coarse:flex pointer-coarse:min-h-10 pointer-coarse:min-w-10 pointer-coarse:items-center pointer-coarse:justify-center"
        >
          <X size={16} aria-hidden />
        </button>
      </td>
    </tr>
  )
}
