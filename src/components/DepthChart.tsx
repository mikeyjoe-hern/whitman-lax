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
import { Bandage, GripVertical, Plus, Star, X } from 'lucide-react'
import { usePlan } from '../state/PlanContext'
import { useToast } from '../state/ToastContext'
import { newKey } from '../lib/plan'
import { namedAnnouncements } from '../lib/dnd'
import type { PlanState, Player } from '../types'

// One small colored dot per position group, instead of a colored block.
const GROUP_DOT: Record<string, string> = {
  att: 'bg-brick',
  mid: 'bg-brand',
  def: 'bg-ink',
  gol: 'bg-amber-500',
  fo: 'bg-neutral-400',
}

const CONTAINER = 'group:'

function findGroup(depth: PlanState['depthData'], id: UniqueIdentifier): string | undefined {
  const s = String(id)
  if (s.startsWith(CONTAINER)) return s.slice(CONTAINER.length)
  return Object.keys(depth).find((g) => depth[g].players.some((p) => p.key === s))
}

const titleCase = (s: string) => s.toLowerCase().replace(/(^|[\s(—-])\p{L}/gu, (m) => m.toUpperCase()).replace(/\b(Cd|Dm|Lsm)\b/g, (m) => m.toUpperCase())

/** `side`: one column beside the plan. `wide`: a grid of groups across the page. */
export default function DepthChart({ layout = 'wide' }: { layout?: 'side' | 'wide' }) {
  const { plan, update } = usePlan()
  const [activeKey, setActiveKey] = useState<string | null>(null)
  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const allPlayers = Object.values(plan.depthData).flatMap((g) => g.players)
  const activePlayer = activeKey ? allPlayers.find((p) => p.key === activeKey) : undefined
  const injured = allPlayers.filter((p) => p.injured).length
  const starters = allPlayers.filter((p) => p.starter).length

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
  }

  return (
    <section className="card" aria-label="Depth chart">
      <div className="flex items-baseline justify-between gap-2 px-4 pt-3 pb-2">
        <h2 className="text-base font-semibold text-ink">Depth chart</h2>
        <span className="text-[13px] text-neutral-500 tabular-nums">
          {allPlayers.length} players
          {starters > 0 && <span className="text-amber-700"> · {starters} starting</span>}
          {injured > 0 && <span className="text-brick"> · {injured} injured</span>}
        </span>
      </div>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={() => setActiveKey(null)}
        accessibility={{
          announcements: namedAnnouncements(
            (id) => allPlayers.find((p) => p.key === id)?.name ?? 'player',
            (id) => {
              const g = findGroup(plan.depthData, id)
              if (!g) return 'the depth chart'
              const i = plan.depthData[g].players.findIndex((p) => p.key === id)
              return i < 0 ? titleCase(g) : `${titleCase(g)}, spot ${i + 1}`
            },
          ),
        }}
      >
        <div
          className={
            layout === 'side'
              ? 'flex flex-col gap-4 px-4 pb-4'
              : 'grid grid-cols-[repeat(auto-fill,minmax(250px,1fr))] gap-x-5 gap-y-4 px-4 pb-4'
          }
        >
          {Object.entries(plan.depthData).map(([group, data]) => (
            <Group key={group} name={group} cls={data.cls} players={data.players} />
          ))}
        </div>
        <DragOverlay>
          {activePlayer && (
            <div
              className={`flex items-center gap-2 rounded-lg border border-brand bg-white px-2.5 py-1.5 text-sm shadow-[0_8px_24px_rgba(0,0,0,.16)] ${
                activePlayer.starter ? 'font-bold' : 'font-medium'
              }`}
            >
              <GripVertical size={15} className="text-neutral-400" aria-hidden />
              {activePlayer.name}
              {activePlayer.starter && <Star size={13} className="fill-current text-amber-500" aria-hidden />}
              {activePlayer.injured && <Bandage size={13} className="text-brick" aria-hidden />}
            </div>
          )}
        </DragOverlay>
      </DndContext>
    </section>
  )
}

function Group({ name, cls, players }: { name: string; cls: string; players: Player[] }) {
  const { update } = usePlan()
  const [draft, setDraft] = useState('')
  const { setNodeRef } = useDroppable({ id: CONTAINER + name })

  function add() {
    const n = draft.trim()
    if (!n) return
    update((p) => void p.depthData[name].players.push({ name: n, injured: false, key: newKey() }))
    setDraft('')
  }

  return (
    <div className="min-w-0">
      <h3 className="mb-1 flex items-center gap-2 border-b border-line pb-1.5">
        <span className={`size-2 shrink-0 rounded-full ${GROUP_DOT[cls] ?? 'bg-ink'}`} aria-hidden />
        <span className="label text-ink">{titleCase(name)}</span>
        <span className="ml-auto text-xs text-neutral-500 tabular-nums">{players.length}</span>
      </h3>
      <SortableContext id={name} items={players.map((p) => p.key!)} strategy={verticalListSortingStrategy}>
        <ul ref={setNodeRef} className="flex min-h-8 flex-col">
          {players.map((p, i) => (
            <PlayerRow key={p.key} group={name} player={p} rank={i} />
          ))}
        </ul>
      </SortableContext>
      <div className="mt-1 flex items-center gap-1 rounded-lg border border-dashed border-neutral-300 pr-1 transition-colors focus-within:border-brand">
        <input
          placeholder="Add player"
          aria-label={`Add player to ${titleCase(name)}`}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && add()}
          className="min-w-0 flex-1 bg-transparent px-2.5 py-1.5 text-sm outline-none placeholder:text-neutral-400 pointer-coarse:py-2.5 pointer-coarse:text-base"
        />
        <button
          onClick={add}
          disabled={!draft.trim()}
          aria-label={`Add to ${titleCase(name)}`}
          className="flex size-7 items-center justify-center rounded-md text-brand-ink transition-colors hover:bg-brand-wash disabled:text-neutral-300 disabled:hover:bg-transparent pointer-coarse:size-9"
        >
          <Plus size={16} aria-hidden />
        </button>
      </div>
    </div>
  )
}

function PlayerRow({ group, player, rank }: { group: string; player: Player; rank: number }) {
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

  const reveal =
    'pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 pointer-fine:group-focus-within:opacity-100 focus-visible:opacity-100'
  const coarse = 'pointer-coarse:flex pointer-coarse:min-h-10 pointer-coarse:min-w-8 pointer-coarse:items-center pointer-coarse:justify-center'

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={`group flex items-center gap-1 rounded-md py-0.5 pr-0.5 pointer-coarse:gap-0.5 transition-colors hover:bg-brand-wash/60 ${isDragging ? 'opacity-40' : ''}`}
    >
      <button
        ref={setActivatorNodeRef}
        {...attributes}
        {...listeners}
        aria-label={`Drag to reorder ${player.name}`}
        title="Drag to reorder"
        className={`flex shrink-0 cursor-grab touch-none text-neutral-400 transition-opacity pointer-fine:opacity-40 pointer-fine:group-hover:opacity-100 active:cursor-grabbing ${coarse} pointer-coarse:min-w-7`}
      >
        <GripVertical size={15} aria-hidden />
      </button>
      <span className={`w-4 shrink-0 text-right text-xs tabular-nums ${player.starter ? 'font-bold text-ink' : 'text-neutral-500'}`}>
        {rank + 1}
      </span>
      <input
        aria-label="Player name"
        spellCheck={false}
        value={player.name}
        onChange={(e) => edit((p) => void (p.name = e.target.value))}
        onBlur={(e) => {
          const v = e.target.value.trim()
          edit((p) => void (p.name = v || p.name.trim() || 'Player'))
        }}
        className={`field min-w-0 flex-1 px-1 text-sm ${player.starter ? 'font-bold' : ''} ${
          player.injured ? 'text-neutral-500' : 'text-ink'
        }`}
      />
      <button
        onClick={() => edit((p) => void (p.starter = !p.starter || undefined))}
        aria-pressed={!!player.starter}
        title={player.starter ? 'Starter (click to unmark)' : 'Mark as a starter'}
        aria-label={player.starter ? `${player.name} is a starter. Unmark` : `Mark ${player.name} as a starter`}
        className={`flex shrink-0 rounded-md p-0.5 transition-[color,opacity,background-color] ${coarse} ${
          player.starter ? 'text-amber-500 hover:bg-amber-50' : `text-neutral-400 hover:bg-amber-50 hover:text-amber-500 ${reveal} pointer-coarse:text-neutral-300`
        }`}
      >
        <Star size={15} className={player.starter ? 'fill-current' : ''} aria-hidden />
      </button>
      <button
        onClick={() => edit((p) => void (p.injured = !p.injured))}
        aria-pressed={player.injured}
        title={player.injured ? 'Injured (click to mark healthy)' : 'Mark injured'}
        aria-label={player.injured ? `${player.name} is injured. Mark healthy` : `Mark ${player.name} injured`}
        className={`flex shrink-0 rounded-md p-0.5 transition-[color,opacity,background-color] ${coarse} ${
          player.injured ? 'bg-[#fff3f1] text-brick' : `text-neutral-400 hover:bg-[#fff3f1] hover:text-brick ${reveal} pointer-coarse:text-neutral-300`
        }`}
      >
        <Bandage size={15} aria-hidden />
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
        className={`flex shrink-0 rounded-md p-0.5 text-neutral-400 transition-[color,opacity,background-color] hover:bg-[#fff3f1] hover:text-brick ${reveal} ${coarse}`}
      >
        <X size={15} aria-hidden />
      </button>
    </li>
  )
}
