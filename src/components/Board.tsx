import {
  closestCorners,
  DndContext,
  pointerWithin,
  type CollisionDetection,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { arrayMove, SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { ChevronsLeftRight, ChevronsRightLeft, Plus } from 'lucide-react'
import { useCallback, useMemo, useState } from 'react'
import { byPriorityThenPosition, COLLAPSED_KEY, loadCollapsedColumns } from '@/lib/order'
import { PRIORITY_RANK, STATUSES, statusInfo, type Status, type Task } from '@/lib/types'
import { cn } from '@/lib/utils'
import { useStore } from '@/state/store'
import { QuickAdd } from './QuickAdd'
import { TaskCard } from './TaskCard'

/*
  The Kanban board. Drag-and-drop comes from a library called dnd-kit.
  While you drag, we keep a temporary copy of the column order so cards slide
  out of the way; when you let go, the new position is saved.
*/

type Columns = Record<Status, string[]>

const COLUMN_IDS = new Set<string>(STATUSES.map((s) => s.id))

/*
  Decides what you're hovering over while dragging. We go by where the mouse pointer is
  (a card beats the column it sits in), and only fall back to "closest" for keyboard drags.
*/
const collision: CollisionDetection = (args) => {
  const hits = pointerWithin(args)
  if (hits.length) {
    const cards = hits.filter((h) => !COLUMN_IDS.has(String(h.id)))
    return cards.length ? cards : hits
  }
  return closestCorners(args)
}

/*
  Which columns are folded away into a slim strip. Remembered in this browser
  (like the sidebar's pinned setting), so the board looks the same next time you open it.
*/
function useCollapsedColumns() {
  const [collapsed, setCollapsed] = useState<Set<Status>>(loadCollapsedColumns)
  const toggle = useCallback((id: Status) => {
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      try {
        localStorage.setItem(COLLAPSED_KEY, JSON.stringify([...next]))
      } catch {
        /* ignore */
      }
      return next
    })
  }, [])
  return [collapsed, toggle] as const
}

export function Board({ tasks, projectId, onOpenTask }: { tasks: Task[]; projectId: string | null; onOpenTask: (id: string) => void }) {
  const { moveTask } = useStore()
  const [collapsed, toggleCollapsed] = useCollapsedColumns()
  const byId = useMemo(() => new Map(tasks.map((t) => [t.id, t])), [tasks])

  const columns = useMemo(() => {
    const c = Object.fromEntries(STATUSES.map((s) => [s.id, [] as string[]])) as Columns
    // Highest priority first; within the same priority, your own drag order.
    ;[...tasks]
      .sort(byPriorityThenPosition)
      .forEach((t) => c[t.status].push(t.id))
    return c
  }, [tasks])

  const [dragCols, setDragCols] = useState<Columns | null>(null)
  const [activeId, setActiveId] = useState<string | null>(null)
  const items = dragCols ?? columns

  const sensors = useSensors(
    // Require a small movement before dragging so a plain click still opens the task.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  )

  const findColumn = (id: string, cols: Columns): Status | undefined =>
    id in cols ? (id as Status) : (Object.keys(cols) as Status[]).find((k) => cols[k].includes(id))

  const onDragStart = (e: DragStartEvent) => {
    setActiveId(String(e.active.id))
    setDragCols(columns)
  }

  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over || !dragCols) return
    const from = findColumn(String(active.id), dragCols)
    const to = findColumn(String(over.id), dragCols)
    if (!from || !to || from === to) return
    setDragCols((cols) => {
      if (!cols) return cols
      const fromList = cols[from].filter((id) => id !== active.id)
      const toList = [...cols[to]]
      const overIndex = toList.indexOf(String(over.id))
      toList.splice(overIndex === -1 ? toList.length : overIndex, 0, String(active.id))
      return { ...cols, [from]: fromList, [to]: toList }
    })
  }

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const cols = dragCols
    setActiveId(null)
    setDragCols(null)
    if (!over || !cols) return
    const id = String(active.id)
    const col = findColumn(id, cols)
    if (!col) return
    let list = cols[col]
    const overIdx = list.indexOf(String(over.id))
    const curIdx = list.indexOf(id)
    if (overIdx !== -1 && overIdx !== curIdx) list = arrayMove(list, curIdx, overIdx)
    // Columns stay sorted by priority, so the card's new spot is "above the next card with the same priority".
    const rank = PRIORITY_RANK[byId.get(id)!.priority]
    const after = list.slice(list.indexOf(id) + 1).find((x) => PRIORITY_RANK[byId.get(x)!.priority] === rank) ?? null
    moveTask(id, col, after)
  }

  const activeTask = activeId ? byId.get(activeId) : undefined

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collision}
      onDragStart={onDragStart}
      onDragOver={onDragOver}
      onDragEnd={onDragEnd}
      onDragCancel={() => {
        setActiveId(null)
        setDragCols(null)
      }}
    >
      <div className="scroll-thin flex h-full gap-3 overflow-x-auto px-4 pb-4 md:px-6">
        {STATUSES.map((s) => (
          <Column
            key={s.id}
            status={s.id}
            label={s.label}
            ids={items[s.id]}
            byId={byId}
            projectId={projectId}
            onOpenTask={onOpenTask}
            collapsed={collapsed.has(s.id)}
            onToggleCollapsed={() => toggleCollapsed(s.id)}
          />
        ))}
      </div>
      <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.16,1,0.3,1)' }}>
        {activeTask ? <TaskCard task={activeTask} overlay /> : null}
      </DragOverlay>
    </DndContext>
  )
}

function Column({
  status,
  label,
  ids,
  byId,
  projectId,
  onOpenTask,
  collapsed,
  onToggleCollapsed,
}: {
  status: Status
  label: string
  ids: string[]
  byId: Map<string, Task>
  projectId: string | null
  onOpenTask: (id: string) => void
  collapsed: boolean
  onToggleCollapsed: () => void
}) {
  const { setNodeRef, isOver } = useDroppable({ id: status })
  const info = statusInfo(status)
  const [adding, setAdding] = useState<'top' | 'bottom' | null>(null)

  /*
    Folded column: a slim strip with the name written sideways and the task count.
    Click anywhere on it to open it back up. You can still drop a card onto it while
    dragging, which moves the task into that column without unfolding it.
  */
  if (collapsed) {
    return (
      <section
        ref={setNodeRef}
        className={cn(
          'flex h-full w-11 shrink-0 flex-col overflow-hidden rounded-xl bg-column transition-colors',
          isOver && 'ring-2 ring-ring/30',
        )}
        aria-label={`${label} (collapsed)`}
      >
        <button
          onClick={onToggleCollapsed}
          className="group flex flex-1 cursor-pointer flex-col items-center gap-2.5 pt-2 pb-3 text-muted-foreground transition-colors hover:bg-accent/60"
          aria-label={`Expand ${label}`}
          title={`Expand ${label}`}
        >
          <span className="rounded-md p-1 transition-colors group-hover:text-foreground">
            <ChevronsLeftRight className="size-4" />
          </span>
          <StatusLabel label={label} count={ids.length} info={info} vertical />
        </button>
      </section>
    )
  }

  return (
    <section
      ref={setNodeRef}
      className={cn(
        'flex h-full min-w-[260px] flex-1 shrink-0 flex-col overflow-hidden rounded-xl bg-column transition-colors',
        isOver && 'ring-2 ring-ring/30',
      )}
      aria-label={label}
    >
      <header className="flex items-center gap-2 px-2.5 pt-2.5 pb-2">
        <StatusLabel label={label} count={ids.length} info={info} />
        <div className="ml-auto flex items-center">
          <button
            onClick={() => setAdding('top')}
            className="cursor-pointer rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            aria-label={`Add task to ${label}`}
            title="Add task"
          >
            <Plus className="size-4" />
          </button>
          <button
            onClick={onToggleCollapsed}
            className="cursor-pointer rounded-md p-1 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            aria-label={`Collapse ${label}`}
            title="Collapse column"
          >
            <ChevronsRightLeft className="size-4" />
          </button>
        </div>
      </header>

      <div className="scroll-thin flex min-h-16 flex-1 flex-col gap-2 overflow-y-auto px-2 pb-2">
        {adding === 'top' && <QuickAdd status={status} projectId={projectId} onDone={() => setAdding(null)} />}
        <SortableContext items={ids} strategy={verticalListSortingStrategy}>
          {ids.map((id) => {
            const t = byId.get(id)
            return t ? <SortableCard key={id} task={t} onOpen={() => onOpenTask(id)} /> : null
          })}
        </SortableContext>
        {adding === 'bottom' ? (
          <QuickAdd status={status} projectId={projectId} position="bottom" onDone={() => setAdding(null)} />
        ) : (
          <button
            onClick={() => setAdding('bottom')}
            className="flex cursor-pointer items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
          >
            <Plus className="size-4" /> Add task
          </button>
        )}
      </div>
    </section>
  )
}

function SortableCard({ task, onOpen }: { task: Task; onOpen: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id })
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(isDragging && 'opacity-40')}
      {...attributes}
      {...listeners}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter') onOpen()
        else listeners?.onKeyDown?.(e)
      }}
    >
      <TaskCard task={task} />
    </div>
  )
}

/*
  The coloured tag at the top of each column: the column's name and how many tasks it
  holds, together in one soft-tinted block, e.g. "Not Started • 4". The colours come from
  the status (see STATUSES in lib/types). `vertical` writes it sideways for folded columns.
*/
function StatusLabel({ label, count, info, vertical }: { label: string; count: number; info: { tint: string; text: string }; vertical?: boolean }) {
  return (
    <h2
      className={cn(
        'inline-flex shrink-0 items-center gap-1.5 rounded-md text-sm font-semibold whitespace-nowrap',
        vertical ? 'px-0.5 py-2 [writing-mode:vertical-rl]' : 'h-6 px-2',
        info.tint,
        info.text,
      )}
    >
      {label}
      <span aria-hidden className="opacity-50">•</span>
      <span className="font-medium tabular-nums">
        {count}
        <span className="sr-only"> tasks</span>
      </span>
    </h2>
  )
}
