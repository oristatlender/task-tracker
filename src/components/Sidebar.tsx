import { Cloud, Download, HardDrive, LayoutGrid, LogOut, Moon, MoreHorizontal, Pencil, Plus, Sun, Trash2, Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { exportBackup, readBackup } from '@/lib/backup'
import { STATUSES, type Project, type Status } from '@/lib/types'
import { cn } from '@/lib/utils'
import { useStore } from '@/state/store'
import { useTheme } from '@/state/theme'
import { ProjectDialog } from './ProjectDialog'
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from './ui/dropdown'

/** Left-hand list of projects. Picking one filters the board to that project's tasks. */
export function Sidebar({
  selected,
  onSelect,
  onSignOut,
}: {
  selected: string | null
  onSelect: (id: string | null) => void
  onSignOut?: () => void
}) {
  const store = useStore()
  const { projects, tasks, backend } = store
  const { theme, toggle } = useTheme()
  const [editing, setEditing] = useState<Project | 'new' | null>(null)
  const [confirmDelete, setConfirmDelete] = useState<Project | null>(null)
  const fileRef = useRef<HTMLInputElement>(null)

  const stats = (pid: string | null) => {
    const list = pid ? tasks.filter((t) => t.projectId === pid) : tasks
    const counts = Object.fromEntries(STATUSES.map((s) => [s.id, list.filter((t) => t.status === s.id).length])) as Record<Status, number>
    return { total: list.length, done: counts.completed, counts }
  }

  return (
    <nav className="flex h-full w-64 flex-col border-r bg-background">
      <div className="flex h-14 items-center gap-2 px-4">
        <div className="flex size-6 items-center justify-center rounded-md bg-primary text-primary-foreground">
          <LayoutGrid className="size-3.5" />
        </div>
        <span className="font-semibold">Tasks</span>
        <Menu>
          <MenuTrigger className="ml-auto cursor-pointer rounded-md p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground" aria-label="Settings">
            <MoreHorizontal className="size-4" />
          </MenuTrigger>
          <MenuContent align="start">
            <MenuItem onSelect={toggle}>
              {theme === 'dark' ? <Sun /> : <Moon />} {theme === 'dark' ? 'Light mode' : 'Dark mode'}
            </MenuItem>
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

      <div className="scroll-thin flex-1 space-y-0.5 overflow-y-auto px-2">
        <NavItem active={selected === null} onClick={() => onSelect(null)} label="All tasks" {...stats(null)} />

        <div className="flex items-center justify-between px-2 pt-5 pb-1">
          <span className="text-xs font-medium text-muted-foreground">Projects</span>
          <button
            onClick={() => setEditing('new')}
            className="cursor-pointer rounded-md p-1 text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-label="New project"
          >
            <Plus className="size-3.5" />
          </button>
        </div>

        {projects.length === 0 && (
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
            {...stats(p.id)}
            menu={
              <Menu>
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

      <div className="flex items-center gap-2 border-t px-4 py-3 text-xs text-muted-foreground">
        {backend.kind === 'supabase' ? <Cloud className="size-3.5" /> : <HardDrive className="size-3.5" />}
        {backend.kind === 'supabase' ? 'Synced to your database' : 'Saved in this browser'}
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
}: {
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
      onClick={onClick}
      onKeyDown={(e) => e.key === 'Enter' && onClick()}
      className={cn(
        'group flex cursor-pointer flex-col gap-1.5 rounded-md px-2 py-1.5 text-sm transition-colors hover:bg-accent',
        active && 'bg-accent font-medium',
      )}
    >
      <div className="flex items-center gap-2">
        {emoji ? <span className="w-4 shrink-0 text-center text-sm leading-none">{emoji}</span> : <LayoutGrid className="size-3.5 text-muted-foreground" />}
        <span className="flex-1 truncate">{label}</span>
        {menu}
        <span className="text-xs font-normal text-muted-foreground tabular-nums">
          {done}/{total}
        </span>
      </div>
      {emoji && total > 0 && (
        // A thin bar split by status colour, so you can see progress at a glance.
        <div className="ml-6 flex h-1 gap-px overflow-hidden rounded-full bg-muted" title={STATUSES.map((s) => `${s.label}: ${counts[s.id]}`).join(' · ')}>
          {STATUSES.map((s) => (counts[s.id] ? <div key={s.id} className={cn('h-full transition-all', s.bar)} style={{ width: `${(counts[s.id] / total) * 100}%` }} /> : null))}
        </div>
      )}
    </div>
  )
}
