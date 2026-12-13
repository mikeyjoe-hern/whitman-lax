import { useState } from 'react'
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from '@dnd-kit/core'
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { usePlan } from '../state/PlanContext'
import { useToast } from '../state/ToastContext'
import { newKey } from '../lib/plan'
import { namedAnnouncements } from '../lib/dnd'
import type { PlanState, Player } from '../types'

const GROUP_BG: Record<string, string> = {
  att: 'bg-brick',
  mid: 'bg-brand',
  def: 'bg-ink',
  gol: 'bg-slate',
  fo: 'bg-[#555]',
}

const CONTAINER = 'group:'

function findGroup(depth: PlanState['depthData'], id: UniqueIdentifier): string | undefined {
  const s = String(id)
  if (s.startsWith(CONTAINER)) return s.slice(CONTAINER.length)
  return Object.keys(depth).find((g) => depth[g].players.some((p) => p.key === s))
}

export default function DepthChart() {
  const { plan, update } = usePlan()
  const toast = useToast()
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const activePlayer = activeKey
    ? Object.values(plan.depthData).flatMap((g) => g.players).find((p) => p.key === activeKey)
    : undefined

  function onDragStart({ active }: DragStartEvent) {
    setActiveKey(String(active.id))
  }

  // Moving into another group happens while dragging, so the list opens up under the pointer.
  function onDragOver({ active, over }: DragOverEvent) {
    if (!over) return
    update((p) => {
      const from = findGroup(p.depthData, active.id)
      const to = findGroup(p.depthData, over.id)
      if (!from || !to || from === to) return
      const src = p.depthData[from].players
      const dst = p.depthData[to].players
      const i = src.findIndex((x) => x.key === active.id)
      if (i < 0) return
      const overIndex = dst.findIndex((x) => x.key === over.id)
      const [moved] = src.splice(i, 1)
      dst.splice(overIndex < 0 ? dst.length : overIndex, 0, moved)
    })
  }

  function onDragEnd({ active, over }: DragEndEvent) {
    setActiveKey(null)
    if (!over) return
    update((p) => {
      const g = findGroup(p.depthData, active.id)
      if (!g || g !== findGroup(p.depthData, over.id)) return
      const list = p.depthData[g].players
      const from = list.findIndex((x) => x.key === active.id)
      const to = list.findIndex((x) => x.key === over.id)
      if (from >= 0 && to >= 0 && from !== to) p.depthData[g].players = arrayMove(list, from, to)
    })
    toast('Depth updated')
  }

  return (
    <section className="border-t-[3px] border-brand bg-white px-3.5 py-3 sm:px-5 sm:py-3.5" aria-label="Depth chart">
      <h2 className="mb-2.5 border-b-[3px] border-brand pb-1 text-[1.1em] tracking-wide uppercase">Depth Chart</h2>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={() => setActiveKey(null)}
        accessibility={{
          announcements: namedAnnouncements(
            (id) => Object.values(plan.depthData).flatMap((g) => g.players).find((p) => p.key === id)?.name ?? 'player',
            (id) => {
              const g = findGroup(plan.depthData, id)
              if (!g) return 'the depth chart'
              const i = plan.depthData[g].players.findIndex((p) => p.key === id)
              return i < 0 ? g : `${g}, spot ${i + 1}`
            },
          ),
        }}
      >
        <div className="flex flex-col gap-2 min-[701px]:flex-row min-[701px]:flex-wrap min-[701px]:gap-3">
          {Object.entries(plan.depthData).map(([group, data]) => (
            <Group key={group} name={group} cls={data.cls} players={data.players} />
          ))}
        </div>
        <DragOverlay>
          {activePlayer && (
            <div className="flex items-center border border-brand bg-brand-wash px-2 py-1 text-xs font-light shadow-lg">
              <span className="pr-1 text-neutral-300">⠿</span>
              {activePlayer.name}
            </div>
          )}
        </DragOverlay>
      </DndContext>
    </section>
  )
}

function Group({ name, cls, players }: { name: string; cls: string; players: Player[] }) {
  const { update } = usePlan()
  const toast = useToast()
  const [draft, setDraft] = useState('')
  const { setNodeRef } = useDroppable({ id: CONTAINER + name })

  function add() {
    const n = draft.trim()
    if (!n) return
    update((p) => void p.depthData[name].players.push({ name: n, injured: false, key: newKey() }))
    setDraft('')
    toast('Player added')
  }

  return (
    <div className="min-w-0 flex-1 min-[701px]:min-w-[140px]">
      <h3 className={`mb-1 px-2.5 py-1 text-[11px] font-bold tracking-[.12em] text-white uppercase ${GROUP_BG[cls] ?? 'bg-ink'}`}>
        {name}
      </h3>
      <SortableContext id={name} items={players.map((p) => p.key!)} strategy={verticalListSortingStrategy}>
        <ul ref={setNodeRef} className="flex min-h-7 flex-col gap-0.5">
          {players.map((p, i) => (
            <PlayerChip key={p.key} group={name} player={p} rank={i} />
          ))}
        </ul>
      </SortableContext>
      <div className="mt-1 flex gap-1">
        <input
          placeholder="Add player…"
          aria-label={`Add player to ${name}`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
          className="min-w-0 flex-1 border border-dashed border-neutral-300 bg-paper px-1.5 py-1 text-[11px] outline-none focus:border-brand pointer-coarse:py-2 pointer-coarse:text-base"
        />
        <button onClick={add} className="bg-brand px-2 py-1 text-[10px] tracking-wide text-white hover:bg-brand-light pointer-coarse:px-3 pointer-coarse:py-2">
          + Add
        </button>
      </div>
    </div>
  )
}

const BADGE = ['bg-ink text-white', 'bg-line text-slate', 'bg-transparent text-neutral-300']

function PlayerChip({ group, player, rank }: { group: string; player: Player; rank: number }) {
  const { update } = usePlan()
  const toast = useToast()
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: player.key!,
  })

  const edit = (recipe: (p: Player) => void) =>
    update((p) => {
      const x = p.depthData[group]?.players.find((y) => y.key === player.key)
      if (x) recipe(x)
    })

  const badge = BADGE[rank === 0 ? 0 : rank <= 2 ? 1 : 2]

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`flex items-center border px-2 py-1 text-xs font-light transition-colors hover:border-brand hover:bg-brand-wash ${
        player.injured ? 'border-[#e8a09a] bg-[#fff0ee]' : 'border-line bg-paper'
      } ${isDragging ? 'opacity-40' : ''}`}
    >
      <button
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`Drag to reorder ${player.name}`}
        title="Drag to reorder"
        className="shrink-0 cursor-grab touch-none pr-1 text-[13px] text-neutral-300 active:cursor-grabbing pointer-coarse:flex pointer-coarse:min-h-10 pointer-coarse:min-w-10 pointer-coarse:items-center pointer-coarse:justify-center"
      >
        ⠿
      </button>
      <span className="min-w-4 shrink-0 text-[9px] text-neutral-400">{rank + 1}</span>
      <input
        aria-label="Player name"
        spellCheck={false}
        value={player.name}
        onChange={(e) => edit((p) => void (p.name = e.target.value))}
        onBlur={(e) => {
          const v = e.target.value.trim()
          edit((p) => void (p.name = v || p.name.trim() || 'Player'))
        }}
        className={`field min-w-0 flex-1 px-1.5 text-xs font-light focus:border-brand focus:text-brick ${
          player.injured ? 'text-brick' : 'text-ink'
        }`}
      />
      <span className={`shrink-0 px-1.5 py-px text-[8px] font-bold tracking-wide uppercase ${badge}`}>#{rank + 1}</span>
      <button
        onClick={() => edit((p) => void (p.injured = !p.injured))}
        aria-pressed={player.injured}
        title={player.injured ? 'Mark healthy' : 'Mark injured'}
        aria-label={player.injured ? `Mark ${player.name} healthy` : `Mark ${player.name} injured`}
        className={`shrink-0 px-1 text-[9px] transition-colors hover:text-brick pointer-coarse:text-xs pointer-coarse:flex pointer-coarse:min-h-10 pointer-coarse:min-w-10 pointer-coarse:items-center pointer-coarse:justify-center ${player.injured ? 'text-brick' : 'text-neutral-300'}`}
      >
        ●
      </button>
      <button
        onClick={() => {
          const removed = { ...player }
          let index = -1
          update((p) => {
            const list = p.depthData[group].players
            index = list.findIndex((x) => x.key === player.key)
            p.depthData[group].players = list.filter((x) => x.key !== player.key)
          })
          toast(`Removed ${player.name}`, {
            label: 'Undo',
            onClick: () =>
              update((p) => {
                const list = p.depthData[group]?.players
                if (list && !list.some((x) => x.key === removed.key)) list.splice(Math.max(0, index), 0, removed)
              }),
          })
        }}
        aria-label={`Remove ${player.name}`}
        className="shrink-0 pl-1 text-[11px] text-neutral-300 transition-colors hover:text-brick pointer-coarse:ml-2 pointer-coarse:flex pointer-coarse:min-h-10 pointer-coarse:min-w-10 pointer-coarse:items-center pointer-coarse:justify-center"
      >
        ✕
      </button>
    </li>
  )
}
