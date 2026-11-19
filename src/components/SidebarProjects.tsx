import {
  closestCenter,
  DndContext,
  DragOverlay,
  pointerWithin,
  PointerSensor,
  useDroppable,
  useSensor,
  useSensors,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
} from '@dnd-kit/core'
import { arrayMove, SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable'
import { CSS } from '@dnd-kit/utilities'
import { Check, ChevronRight, FolderInput, FolderPlus, MoreHorizontal, Pencil, Pin, PinOff, Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { PINNED, projectSections, sortGroups, UNGROUPED, type Sections } from '@/lib/projectLayout'
import type { Project, ProjectGroup } from '@/lib/types'
import { cn } from '@/lib/utils'
import { useStore } from '@/state/store'
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuSub, MenuSubContent, MenuSubTrigger, MenuTrigger } from './ui/dropdown'

/*
  The projects part of the sidebar: a "Pinned" section, the main "Projects" list,
  and any groups you've made. Everything can be rearranged by dragging:
  - drag a project up or down, into a group, out of a group, or into Pinned
  - drag a group's heading to move the whole group

  Drag-and-drop comes from dnd-kit (the same library the board uses). While you drag we keep
  a temporary copy of the layout so rows slide out of the way; when you let go, it's saved.
*/

type Kind = 'project' | 'group'
const ZONE = 'zone:' // drop areas for whole sections, so you can drop into an empty one
const GROUP = 'group:' // drag handles for group headings

/*
  Decides what you're hovering over while dragging.
  Groups only ever trade places with other groups. Projects go by where the mouse pointer is:
  a project row beats the section it sits in.
*/
const collision: CollisionDetection = (args) => {
  const kind = args.active.data.current?.kind as Kind
  const candidates = args.droppableContainers.filter((c) => (c.data.current?.kind === 'group') === (kind === 'group'))
  const scoped = { ...args, droppableContainers: candidates }
  if (kind === 'group') return closestCenter(scoped)
  const hits = pointerWithin(scoped)
  if (hits.length) {
    const rows = hits.filter((h) => !String(h.id).startsWith(ZONE))
    return rows.length ? rows : hits
  }
  return closestCenter(scoped)
}

const findSection = (id: string, s: Sections) => (id.startsWith(ZONE) ? id.slice(ZONE.length) : Object.keys(s).find((k) => s[k].includes(id)))

export function SidebarProjects({
  selected,
  onSelect,
  expanded,
  fade,
  trackMenu,
  onNewProject,
  onEditProject,
  onDeleteProject,
}: {
  selected: string | null
  onSelect: (id: string) => void
  expanded: boolean
  fade: string
  trackMenu: (open: boolean) => void
  onNewProject: () => void
  onEditProject: (p: Project) => void
  onDeleteProject: (p: Project) => void
}) {
  const store = useStore()
  const { projects, projectGroups } = store
  const byId = useMemo(() => new Map(projects.map((p) => [p.id, p])), [projects])
  const groups = useMemo(() => sortGroups(projectGroups), [projectGroups])
  const groupById = useMemo(() => new Map(groups.map((g) => [g.id, g])), [groups])
  const sections = useMemo(() => projectSections(projects, projectGroups), [projects, projectGroups])

  const [dragSections, setDragSections] = useState<Sections | null>(null)
  const [dragGroups, setDragGroups] = useState<string[] | null>(null)
  const [active, setActive] = useState<{ kind: Kind; id: string } | null>(null)
  const [renaming, setRenaming] = useState<string | null>(null)

  const items = dragSections ?? sections
  const groupOrder = dragGroups ?? groups.map((g) => g.id)

  const sensors = useSensors(
    // A small movement is needed before a drag starts, so a plain click still opens the project.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
  )

  const onDragStart = ({ active: a }: DragStartEvent) => {
    const kind = a.data.current?.kind as Kind
    const id = kind === 'group' ? String(a.id).slice(GROUP.length) : String(a.id)
    setActive({ kind, id })
    if (kind === 'group') setDragGroups(groups.map((g) => g.id))
    else setDragSections(sections)
  }

  // Moving a project from one section into another while the mouse is still down.
  const onDragOver = ({ active: a, over }: DragOverEvent) => {
    if (!over || !dragSections || a.data.current?.kind !== 'project') return
    const id = String(a.id)
    setDragSections((s) => {
      if (!s) return s
      const from = findSection(id, s)
      const to = findSection(String(over.id), s)
      if (!from || !to || from === to) return s
      const target = s[to].filter((x) => x !== id)
      const overIndex = target.indexOf(String(over.id))
      target.splice(overIndex === -1 ? target.length : overIndex, 0, id)
      return { ...s, [from]: s[from].filter((x) => x !== id), [to]: target }
    })
  }

  const reset = () => {
    setActive(null)
    setDragSections(null)
    setDragGroups(null)
  }

  const onDragEnd = ({ active: a, over }: DragEndEvent) => {
    const kind = a.data.current?.kind as Kind
    const s = dragSections
    const order = dragGroups
    reset()
    if (!over) return
    if (kind === 'group' && order) {
      const from = order.indexOf(String(a.id).slice(GROUP.length))
      const to = order.indexOf(String(over.id).slice(GROUP.length))
      if (from !== -1 && to !== -1 && from !== to) store.reorderProjectGroups(arrayMove(order, from, to))
      return
    }
    if (!s) return
    const id = String(a.id)
    const section = findSection(id, s)
    if (!section) return
    const list = s[section]
    const from = list.indexOf(id)
    const to = list.indexOf(String(over.id))
    store.arrangeProjects({ ...s, [section]: to !== -1 && to !== from ? arrayMove(list, from, to) : list })
  }

  const newGroup = (moveProjectId?: string) => {
    const g = store.createProjectGroup('New group')
    if (moveProjectId) store.moveProjectToGroup(moveProjectId, g.id)
    setRenaming(g.id)
  }

  const row = (p: Project, section: string) => (
    <SortableProject
      key={p.id}
      project={p}
      disabled={!expanded}
      active={selected === p.id}
      onSelect={() => onSelect(p.id)}
      fade={fade}
      menu={
        <ProjectMenu
          project={p}
          groups={groups}
          pinnedSection={section === PINNED}
          trackMenu={trackMenu}
          onPin={(pinned) => store.setPinned(p.id, pinned)}
          onMove={(groupId) => store.moveProjectToGroup(p.id, groupId)}
          onNewGroup={() => newGroup(p.id)}
          onEdit={() => onEditProject(p)}
          onDelete={() => onDeleteProject(p)}
        />
      }
    />
  )

  const list = (section: string, hint?: ReactNode) => {
    const ids = items[section] ?? []
    return (
      <SortableContext items={ids} strategy={verticalListSortingStrategy}>
        <div className="space-y-0.5">
          {ids.map((id) => byId.get(id) && row(byId.get(id)!, section))}
          {!ids.length && hint && expanded && (
            <div className="rounded-md border border-dashed px-3 py-2 text-xs text-muted-foreground">{hint}</div>
          )}
        </div>
      </SortableContext>
    )
  }

  const hasPinned = items[PINNED].length > 0

  return (
    <DndContext sensors={sensors} collisionDetection={collision} onDragStart={onDragStart} onDragOver={onDragOver} onDragEnd={onDragEnd} onDragCancel={reset}>
      {/* Shows once something is pinned (use "Pin to top" in a project's ⋯ menu). After that you can drag projects in and out. */}
      {hasPinned && (
        <Zone id={PINNED}>
          <SectionHeading label="Pinned" expanded={expanded} fade={fade} />
          {list(PINNED)}
        </Zone>
      )}

      <Zone id={UNGROUPED}>
        <SectionHeading
          label="Projects"
          expanded={expanded}
          fade={fade}
          actions={
            <TrackedMenu trackMenu={trackMenu}>
              <MenuTrigger className={cn('cursor-pointer rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground', fade)} aria-label="New project or group">
                <Plus className="size-3.5" />
              </MenuTrigger>
              <MenuContent>
                <MenuItem onSelect={onNewProject}>
                  <Plus /> New project
                </MenuItem>
                <MenuItem onSelect={() => newGroup()}>
                  <FolderPlus /> New group
                </MenuItem>
              </MenuContent>
            </TrackedMenu>
          }
        />
        {projects.length === 0 && expanded ? (
          <button
            onClick={onNewProject}
            className="w-full cursor-pointer rounded-md border border-dashed px-3 py-3 text-left text-xs text-muted-foreground hover:bg-accent"
          >
            Group related tasks under a project, like stories under an epic. <span className="text-foreground underline">Create one</span>
          </button>
        ) : (
          // Even when empty, the "Projects" heading itself accepts drops.
          list(UNGROUPED)
        )}
      </Zone>

      <SortableContext items={groupOrder.map((id) => GROUP + id)} strategy={verticalListSortingStrategy}>
        {groupOrder.map((id) => {
          const g = groupById.get(id)
          if (!g) return null
          // A folded group hides its projects, except one you're dragging through it (so the drag isn't lost).
          const shown = g.collapsed ? { ...items, [id]: (items[id] ?? []).filter((x) => x === active?.id) } : items
          return (
            <SortableGroup key={id} group={g} disabled={!expanded || renaming === id}>
              {(handle) => (
                <Zone id={id}>
                  <GroupHeading
                    group={g}
                    handle={handle}
                    count={(items[id] ?? []).length}
                    expanded={expanded}
                    fade={fade}
                    renaming={renaming === id}
                    trackMenu={trackMenu}
                    onToggle={() => store.updateProjectGroup(id, { collapsed: !g.collapsed })}
                    onRename={(name) => {
                      if (name.trim()) store.updateProjectGroup(id, { name: name.trim() })
                      setRenaming(null)
                    }}
                    onStartRename={() => setRenaming(id)}
                    onDelete={() => store.deleteProjectGroup(id)}
                  />
                  {g.collapsed ? (
                    <SortableContext items={shown[id]} strategy={verticalListSortingStrategy}>
                      <div className="space-y-0.5">{shown[id].map((pid) => byId.get(pid) && row(byId.get(pid)!, id))}</div>
                    </SortableContext>
                  ) : (
                    list(id, 'Drag projects here')
                  )}
                </Zone>
              )}
            </SortableGroup>
          )
        })}
      </SortableContext>

      <DragOverlay dropAnimation={{ duration: 180, easing: 'cubic-bezier(0.16,1,0.3,1)' }}>
        {active?.kind === 'project' && byId.get(active.id) ? (
          <div className="flex items-center gap-2 rounded-md border bg-background py-1.5 pr-3 pl-2 text-sm shadow-lg">
            <span className="flex w-6 shrink-0 items-center justify-center text-base leading-none">{byId.get(active.id)!.emoji}</span>
            <span className="flex-1 truncate">{byId.get(active.id)!.name}</span>
          </div>
        ) : active?.kind === 'group' && groupById.get(active.id) ? (
          <div className="flex items-center gap-1.5 rounded-md border bg-background px-2 py-1.5 text-xs font-medium text-muted-foreground shadow-lg">
            {groupById.get(active.id)!.name}
            <span className="tabular-nums opacity-60">{(items[active.id] ?? []).length}</span>
          </div>
        ) : null}
      </DragOverlay>
    </DndContext>
  )
}

/*
  A ⋯ menu that tells the sidebar while it's open (so a collapsed sidebar stays out).
  If the menu disappears while open, e.g. "Delete group" removes its own heading, it still says it closed.
*/
function TrackedMenu({ trackMenu, children }: { trackMenu: (open: boolean) => void; children: ReactNode }) {
  const open = useRef(false)
  const track = useRef(trackMenu)
  track.current = trackMenu
  useEffect(
    () => () => {
      if (open.current) track.current(false)
    },
    [],
  )
  return (
    <Menu
      onOpenChange={(o) => {
        if (o === open.current) return
        open.current = o
        trackMenu(o)
      }}
    >
      {children}
    </Menu>
  )
}

/** A whole section (heading and rows) that a project can be dropped into. */
function Zone({ id, children }: { id: string; children: ReactNode }) {
  const { setNodeRef, isOver } = useDroppable({ id: ZONE + id, data: { kind: 'zone' } })
  return (
    <div ref={setNodeRef} className={cn('rounded-md pb-1 transition-colors', isOver && 'bg-accent/40')}>
      {children}
    </div>
  )
}

function SectionHeading({ label, expanded, fade, actions }: { label: string; expanded: boolean; fade: string; actions?: ReactNode }) {
  return (
    <div className="relative flex h-10 items-end justify-between px-2 pb-1">
      {/* In the collapsed rail, a short line stands in for the heading. */}
      <span className={cn('absolute top-[22px] left-4 h-px w-6 bg-border transition-opacity', expanded ? 'opacity-0' : 'opacity-100')} />
      <span className={cn('text-xs font-medium text-muted-foreground', fade)}>{label}</span>
      {actions}
    </div>
  )
}

type Handle = { ref: (el: HTMLElement | null) => void; props: Record<string, unknown> }

function SortableGroup({ group, disabled, children }: { group: ProjectGroup; disabled: boolean; children: (handle: Handle) => ReactNode }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: GROUP + group.id,
    data: { kind: 'group' },
    disabled,
  })
  return (
    <div ref={setNodeRef} style={{ transform: CSS.Translate.toString(transform), transition }} className={cn(isDragging && 'opacity-40')}>
      {children({ ref: setActivatorNodeRef, props: { ...attributes, ...listeners } })}
    </div>
  )
}

function GroupHeading({
  group,
  handle,
  count,
  expanded,
  fade,
  renaming,
  trackMenu,
  onToggle,
  onRename,
  onStartRename,
  onDelete,
}: {
  group: ProjectGroup
  handle: Handle
  count: number
  expanded: boolean
  fade: string
  renaming: boolean
  trackMenu: (open: boolean) => void
  onToggle: () => void
  onRename: (name: string) => void
  onStartRename: () => void
  onDelete: () => void
}) {
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!renaming) return
    // Wait a beat: the menu that started the rename hands focus back to its button as it closes.
    const t = window.setTimeout(() => {
      input.current?.focus()
      input.current?.select()
    }, 80)
    return () => window.clearTimeout(t)
  }, [renaming])

  return (
    <div className="group/heading relative flex h-10 items-end gap-1 px-2 pb-1">
      <span className={cn('absolute top-[22px] left-4 h-px w-6 bg-border transition-opacity', expanded ? 'opacity-0' : 'opacity-100')} />
      {renaming ? (
        <input
          ref={input}
          defaultValue={group.name}
          aria-label="Group name"
          className="-mx-1 h-6 min-w-0 flex-1 rounded border bg-background px-1 text-xs font-medium outline-none focus:ring-2 focus:ring-ring/40"
          onBlur={(e) => onRename(e.currentTarget.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') onRename(e.currentTarget.value)
            if (e.key === 'Escape') onRename('')
          }}
        />
      ) : (
        <button
          ref={handle.ref}
          {...handle.props}
          onClick={onToggle}
          onDoubleClick={onStartRename}
          title={`${group.name} · click to ${group.collapsed ? 'open' : 'fold'}, drag to move`}
          aria-expanded={!group.collapsed}
          className={cn('flex min-w-0 flex-1 cursor-pointer touch-none items-center gap-1 text-left text-xs font-medium text-muted-foreground hover:text-foreground', fade)}
        >
          <span className="truncate">{group.name}</span>
          {group.collapsed && <span className="tabular-nums opacity-60">{count}</span>}
          <ChevronRight
            className={cn(
              'size-3 shrink-0 transition-[transform,opacity] duration-150',
              group.collapsed ? 'opacity-100' : 'rotate-90 opacity-0 group-hover/heading:opacity-100',
            )}
          />
        </button>
      )}
      {!renaming && (
        <TrackedMenu trackMenu={trackMenu}>
          <MenuTrigger
            className={cn(
              'cursor-pointer rounded p-0.5 text-muted-foreground opacity-0 group-hover/heading:opacity-100 hover:text-foreground focus:opacity-100 data-[state=open]:opacity-100',
              !expanded && 'pointer-events-none',
            )}
            aria-label={`${group.name} options`}
          >
            <MoreHorizontal className="size-3.5" />
          </MenuTrigger>
          <MenuContent>
            <MenuItem onSelect={onStartRename}>
              <Pencil /> Rename group
            </MenuItem>
            <MenuItem destructive onSelect={onDelete}>
              <Trash2 /> Delete group
            </MenuItem>
            <p className="px-2 pt-1 pb-1.5 text-[11px] text-muted-foreground">Deleting keeps the projects; they move back to Projects.</p>
          </MenuContent>
        </TrackedMenu>
      )}
    </div>
  )
}

function SortableProject({
  project,
  disabled,
  active,
  onSelect,
  fade,
  menu,
}: {
  project: Project
  disabled: boolean
  active: boolean
  onSelect: () => void
  fade: string
  menu: ReactNode
}) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: project.id, data: { kind: 'project' }, disabled })
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      {...attributes}
      {...listeners}
      role="button"
      tabIndex={0}
      title={project.name}
      onClick={onSelect}
      onKeyDown={(e) => e.key === 'Enter' && onSelect()}
      className={cn(
        // A little extra room on the right (12px vs 8px) balances the emoji on the left optically.
        'group flex cursor-pointer touch-none items-center gap-2 rounded-md py-1.5 pr-3 pl-2 text-sm transition-colors hover:bg-accent',
        active && 'bg-accent font-medium',
        isDragging && 'opacity-40',
      )}
    >
      <span className="flex w-6 shrink-0 items-center justify-center text-base leading-none">{project.emoji}</span>
      <span className={cn('flex-1 truncate', fade)}>{project.name}</span>
      <span className={cn('flex items-center', fade)}>{menu}</span>
    </div>
  )
}

function ProjectMenu({
  project,
  groups,
  pinnedSection,
  trackMenu,
  onPin,
  onMove,
  onNewGroup,
  onEdit,
  onDelete,
}: {
  project: Project
  groups: ProjectGroup[]
  pinnedSection: boolean
  trackMenu: (open: boolean) => void
  onPin: (pinned: boolean) => void
  onMove: (groupId: string | null) => void
  onNewGroup: () => void
  onEdit: () => void
  onDelete: () => void
}) {
  const current = project.groupId && groups.some((g) => g.id === project.groupId) ? project.groupId : null
  return (
    <TrackedMenu trackMenu={trackMenu}>
      <MenuTrigger
        onClick={(e) => e.stopPropagation()}
        onPointerDown={(e) => e.stopPropagation()}
        className="cursor-pointer rounded p-0.5 text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-foreground focus:opacity-100 data-[state=open]:opacity-100"
        aria-label={`${project.name} options`}
      >
        <MoreHorizontal className="size-4" />
      </MenuTrigger>
      <MenuContent onClick={(e) => e.stopPropagation()} onPointerDown={(e) => e.stopPropagation()}>
        <MenuItem onSelect={() => onPin(!pinnedSection)}>
          {pinnedSection ? (
            <>
              <PinOff /> Unpin
            </>
          ) : (
            <>
              <Pin /> Pin to top
            </>
          )}
        </MenuItem>
        <MenuSub>
          <MenuSubTrigger>
            <FolderInput /> {pinnedSection ? 'Group when unpinned' : 'Move to group'}
          </MenuSubTrigger>
          <MenuSubContent>
            <MenuItem onSelect={() => onMove(null)}>
              <Check className={cn(current !== null && 'invisible')} /> No group
            </MenuItem>
            {groups.map((g) => (
              <MenuItem key={g.id} onSelect={() => onMove(g.id)}>
                <Check className={cn(current !== g.id && 'invisible')} /> <span className="truncate">{g.name}</span>
              </MenuItem>
            ))}
            <MenuSeparator />
            <MenuItem onSelect={onNewGroup}>
              <FolderPlus /> New group…
            </MenuItem>
          </MenuSubContent>
        </MenuSub>
        <MenuSeparator />
        <MenuItem onSelect={onEdit}>
          <Pencil /> Edit project
        </MenuItem>
        <MenuItem destructive onSelect={onDelete}>
          <Trash2 /> Delete project
        </MenuItem>
      </MenuContent>
    </TrackedMenu>
  )
}
