import { Clock, Cloud, Download, HardDrive, LayoutGrid, LogOut, Moon, MoreHorizontal, PanelLeftClose, PanelLeftOpen, Pencil, Plus, Sparkles, Sun, Trash2, Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { exportBackup, readBackup } from '@/lib/backup'
import { STATUSES, type Project, type Status } from '@/lib/types'
import { cn } from '@/lib/utils'
import { useStore } from '@/state/store'
import { useTheme } from '@/state/theme'
import { useFeature } from '@/state/features'
import { Logo } from './Logo'
import { ProjectDialog } from './ProjectDialog'
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from './ui/dropdown'

const PINNED_KEY = 'sidebar-pinned'
const RAIL = 56 // collapsed width in px
const FULL = 256 // expanded width in px
// Motion tuned to feel like Chrome's side panel: opens the moment the mouse arrives,
// with a quick slide that starts fast and eases into place.
const SLIDE = 'duration-150 ease-[cubic-bezier(0.2,0,0,1)]'

/*
  Left-hand list of projects. Picking one filters the board to that project's tasks.

  On desktop it works like Chrome's side tabs:
  - Pinned open: a normal 256px panel.
  - Collapsed: a slim rail showing only emoji. Hovering over it slides the full panel out
    on top of the board, and it tucks away again when the mouse leaves.
  The button at the top (or the [ key) switches between the two.
*/
export function Sidebar({
  selected,
  onSelect,
  onSignOut,
  collapsible = false,
}: {
  selected: string | null
  onSelect: (id: string | null) => void
  onSignOut?: () => void
  collapsible?: boolean
}) {
  const [pinned, setPinned] = useState(() => {
    try {
      return localStorage.getItem(PINNED_KEY) !== 'false'
    } catch {
      return true
    }
  })
  const [peek, setPeek] = useState(false)
  const [menusOpen, setMenusOpen] = useState(0) // keep the panel out while one of its menus is open
  const timer = useRef<number | undefined>(undefined)
  const expanded = !collapsible || pinned || peek || menusOpen > 0
  const floating = collapsible && !pinned && expanded

  const togglePinned = () => {
    setPinned((p) => {
      try {
        localStorage.setItem(PINNED_KEY, String(!p))
      } catch {
        /* ignore */
      }
      return !p
    })
    setPeek(false)
  }

  // Press [ to collapse or pin the panel.
  useEffect(() => {
    if (!collapsible) return
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (e.key === '[' && !e.metaKey && !e.ctrlKey && !el.closest('input,textarea,select,[contenteditable],[role=dialog]')) togglePinned()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  const onEnter = () => {
    window.clearTimeout(timer.current)
    if (!peek) setPeek(true)
  }
  const onLeave = () => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setPeek(false), 150)
  }
  const trackMenu = (open: boolean) => setMenusOpen((n) => Math.max(0, n + (open ? 1 : -1)))
  // Labels fade out in the collapsed rail; icons stay put.
  const fade = cn('transition-opacity duration-100', expanded ? 'opacity-100' : 'pointer-events-none opacity-0')

  const store = useStore()
  const { projects, tasks, backend } = store
  const { theme, toggle } = useTheme()
  const startHere = useFeature('startHere')
  const aiEstimates = useFeature('aiEstimates')
  const [editing, setEditing] = useState<Project | 'new' | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<Project | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const stats = (pid: string | null) => {
    const list = pid ? tasks.filter((t) => t.projectId === pid) : tasks
    const counts = Object.fromEntries(STATUSES.map((s) => [s.id, list.filter((t) => t.status === s.id).length])) as Record<Status, number>
    return { total: list.length, done: counts.completed, counts }
  }

  return (
    <div className={cn('relative h-full shrink-0 transition-[width]', SLIDE)} style={{ width: collapsible && !pinned ? RAIL : FULL }}>
    <nav
      onMouseEnter={collapsible && !pinned ? onEnter : undefined}
      onMouseMove={collapsible && !pinned && !peek ? onEnter : undefined}
      onMouseLeave={collapsible && !pinned ? onLeave : undefined}
      className={cn(
        'absolute inset-y-0 left-0 z-30 flex flex-col overflow-hidden border-r bg-background transition-[width,box-shadow]',
        SLIDE,
        floating && 'shadow-2xl',
      )}
      style={{ width: expanded ? FULL : RAIL }}
    >
      <div className="flex h-14 w-64 items-center gap-2 px-4">
        <Logo />
        <span className={cn('font-semibold', fade)}>Tasks</span>
        <Menu onOpenChange={trackMenu}>
          <MenuTrigger className={cn('ml-auto cursor-pointer rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground', fade)} aria-label="Settings">
            <MoreHorizontal className="size-4" />
          </MenuTrigger>
          <MenuContent align="start">
            <MenuItem onSelect={toggle}>
              {theme === 'dark' ? <Sun /> : <Moon />} {theme === 'dark' ? 'Light mode' : 'Dark mode'}
            </MenuItem>
            <MenuItem onSelect={(e) => (e.preventDefault(), startHere.toggle())} title="Try-out feature: pick how much time you have and get a task to start with">
              <Clock /> {startHere.label}
              <span className={cn('ml-auto rounded px-1.5 text-[11px] font-medium', startHere.on ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground')}>
                {startHere.on ? 'On' : 'Off'}
              </span>
            </MenuItem>
            {/* AI estimates need the hosted database (they run on a Supabase server function). */}
            {backend.kind === 'supabase' && (
              <MenuItem
                onSelect={(e) => (e.preventDefault(), aiEstimates.toggle())}
                title="Try-out feature: Claude guesses effort and priority for tasks you leave blank. When off, the app makes no AI calls."
              >
                <Sparkles /> {aiEstimates.label}
                <span className={cn('ml-auto rounded px-1.5 text-[11px] font-medium', aiEstimates.on ? 'bg-primary text-primary-foreground' : 'bg-secondary text-muted-foreground')}>
                  {aiEstimates.on ? 'On' : 'Off'}
                </span>
              </MenuItem>
            )}
            <MenuSeparator />
            <MenuItem onSelect={() => exportBackup(projects, tasks)}>
              <Download /> Download backup
            </MenuItem>
            <MenuItem onSelect={() => fileRef.current?.click()}>
              <Upload /> Restore from backup…
            </MenuItem>
            {onSignOut && (
              <>
                <MenuSeparator />
                <MenuItem onSelect={onSignOut}>
                  <LogOut /> Sign out
                </MenuItem>
              </>
            )}
          </MenuContent>
        </Menu>
        {collapsible && (
          <button
            onClick={togglePinned}
            className={cn('cursor-pointer rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground', fade)}
            aria-label={pinned ? 'Collapse sidebar' : 'Keep sidebar open'}
            title={pinned ? 'Collapse sidebar ( [ )' : 'Keep sidebar open ( [ )'}
          >
            {pinned ? <PanelLeftClose className="size-4" /> : <PanelLeftOpen className="size-4" />}
          </button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            try {
              const data = await readBackup(f)
              if (confirm(`Add ${data.projects.length} projects and ${data.tasks.length} tasks from this backup?`)) await store.importData(data)
            } catch (err) {
              alert(`That file couldn't be read: ${(err as Error).message}`)
            }
          }}
        />
      </div>

      <div className={cn('scroll-thin w-64 flex-1 space-y-0.5 overflow-x-hidden px-2', expanded ? 'overflow-y-auto' : 'overflow-y-hidden')}>
        <NavItem active={selected === null} onClick={() => onSelect(null)} label="All tasks" fade={fade} {...stats(null)} />

        <div className="relative flex items-center justify-between px-2 pt-5 pb-1">
          {/* In the collapsed rail, a short line stands in for the "Projects" heading. */}
          <span className={cn('absolute top-[26px] left-4 h-px w-6 bg-border transition-opacity', expanded ? 'opacity-0' : 'opacity-100')} />
          <span className={cn('text-xs font-medium text-muted-foreground', fade)}>Projects</span>
          <button
            onClick={() => setEditing('new')}
            className={cn('cursor-pointer rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground', fade)}
            aria-label="New project"
          >
            <Plus className="size-3.5" />
          </button>
        </div>

        {projects.length === 0 && expanded && (
          <button
            onClick={() => setEditing('new')}
            className="w-full cursor-pointer rounded-md border border-dashed px-3 py-3 text-left text-xs text-muted-foreground hover:bg-accent"
          >
            Group related tasks under a project, like stories under an epic. <span className="text-foreground underline">Create one</span>
          </button>
        )}

        {projects.map((p) => (
          <NavItem
            key={p.id}
            active={selected === p.id}
            onClick={() => onSelect(p.id)}
            label={p.name}
            emoji={p.emoji}
            fade={fade}
            {...stats(p.id)}
            menu={
              <Menu onOpenChange={trackMenu}>
                <MenuTrigger
                  onClick={(e) => e.stopPropagation()}
                  className="cursor-pointer rounded p-0.5 text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-foreground focus:opacity-100 data-[state=open]:opacity-100"
                  aria-label={`${p.name} options`}
                >
                  <MoreHorizontal className="size-4" />
                </MenuTrigger>
                <MenuContent>
                  <MenuItem onSelect={() => setEditing(p)}>
                    <Pencil /> Edit project
                  </MenuItem>
                  <MenuItem destructive onSelect={() => setConfirmDelete(p)}>
                    <Trash2 /> Delete project
                  </MenuItem>
                </MenuContent>
              </Menu>
            }
          />
        ))}
      </div>

      <div
        className="flex w-64 items-center gap-2 border-t px-4 py-3 text-xs text-muted-foreground"
        title={backend.kind === 'supabase' ? 'Synced to your database' : 'Saved in this browser'}
      >
        <span className="flex w-6 shrink-0 justify-center">
          {backend.kind === 'supabase' ? <Cloud className="size-3.5" /> : <HardDrive className="size-3.5" />}
        </span>
        <span className={fade}>{backend.kind === 'supabase' ? 'Synced to your database' : 'Saved in this browser'}</span>
      </div>

      <ProjectDialog
        open={editing !== null}
        project={editing && editing !== 'new' ? editing : undefined}
        onClose={() => setEditing(null)}
        onCreated={(p) => onSelect(p.id)}
      />

      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onClick={() => setConfirmDelete(null)}>
          <div className="w-full max-w-sm space-y-3 rounded-xl border bg-popover p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <h3 className="font-semibold">Delete “{confirmDelete.name}”?</h3>
            <p className="text-sm text-muted-foreground">Its tasks stay on the board; they just won't belong to a project anymore.</p>
            <div className="flex justify-end gap-2">
              <button className="cursor-pointer rounded-md px-3 py-1.5 text-sm hover:bg-accent" onClick={() => setConfirmDelete(null)}>
                Cancel
              </button>
              <button
                className="cursor-pointer rounded-md bg-destructive px-3 py-1.5 text-sm text-white"
                onClick={() => {
                  store.deleteProject(confirmDelete.id)
                  if (selected === confirmDelete.id) onSelect(null)
                  setConfirmDelete(null)
                }}
              >
                Delete project
              </button>
            </div>
          </div>
        </div>
      )}
    </nav>
    </div>
  )
}

function NavItem({
  active,
  onClick,
  label,
  emoji,
  total,
  done,
  counts,
  menu,
  fade,
}: {
  fade: string
  active: boolean
  onClick: () => void
  label: string
  emoji?: string
  total: number
  done: number
  counts: Record<Status, number>
  menu?: React.ReactNode
}) {
  return (
    <div
      role="button"
      tabIndex={0}
      title={label}
      onClick={onClick}
      onKeyDown={(e) => e.key === 'Enter' && onClick()}
      className={cn(
        // A little extra room on the right (12px vs 8px) balances the emoji on the left optically.
        'group flex cursor-pointer flex-col gap-1.5 rounded-md py-1.5 pr-3 pl-2 text-sm transition-colors hover:bg-accent',
        active && 'bg-accent font-medium',
      )}
    >
      <div className="flex items-center gap-2">
        <span className="flex w-6 shrink-0 items-center justify-center text-base leading-none">
          {emoji ?? <LayoutGrid className="size-4 text-muted-foreground" />}
        </span>
        <span className={cn('flex-1 truncate', fade)}>{label}</span>
        <span className={cn('flex items-center gap-2', fade)}>
          {menu}
          <span className="text-xs font-normal text-muted-foreground tabular-nums">
            {done}/{total}
          </span>
        </span>
      </div>
      {emoji && total > 0 && (
        // A thin bar split by status colour, so you can see progress at a glance.
        <div className={cn('ml-8 flex h-1 gap-px overflow-hidden rounded-full bg-muted', fade)} title={STATUSES.map((s) => `${s.label}: ${counts[s.id]}`).join(' · ')}>
          {STATUSES.map((s) => (counts[s.id] ? <div key={s.id} className={cn('h-full transition-all', s.bar)} style={{ width: `${(counts[s.id] / total) * 100}%` }} /> : null))}
        </div>
      )}
    </div>
  )
}
