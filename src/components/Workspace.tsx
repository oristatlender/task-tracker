import { Clock, Menu as MenuIcon, Plus, Search, Users, X } from 'lucide-react'
import { htmlToText } from './RichText'
import { AnimatePresence, motion } from 'motion/react'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { FullScreenSpinner } from './Spinner'
import { useStore } from '@/state/store'
import { Board } from './Board'
import { CardViewMenu } from './CardViewMenu'
import { EmojiButton } from './EmojiPicker'
import { SettingsDialog } from './SettingsDialog'
import { Sidebar } from './Sidebar'
import { StartHere } from './StartHere'
import { useFeature } from '@/state/features'
import { useTheme } from '@/state/theme'
import type { Account } from '@/lib/account'
import { CompletedNote, TaskDialog, type JustCompleted } from './TaskDialog'
import { Button } from './ui/button'
import { Input } from './ui/input'
import { QuickLogDialog } from './time/QuickLogDialog'
import { Timesheet } from './time/Timesheet'
import { TaskTimer, TimerPill } from './timer/TaskTimer'

const SELECTED_KEY = 'selected-project'

/** The main screen: project list on the left, board on the right. */
export function Workspace({ account }: { account?: Account }) {
  const { ready, tasks, projects, createTask, updateTask, updateProject, error, clearError } = useStore()
  const [selected, setSelected] = useState<string | null>(() => {
    try {
      return localStorage.getItem(SELECTED_KEY)
    } catch {
      return null
    }
  })
  const [openTask, setOpenTask] = useState<string | null>(null)
  const [query, setQuery] = useState('')
  const [justCompleted, setJustCompleted] = useState<JustCompleted | null>(null)
  const dismissCompleted = useCallback(() => setJustCompleted(null), [])
  const undoCompleted = () => {
    if (justCompleted) updateTask(justCompleted.id, { status: justCompleted.prevStatus })
    setJustCompleted(null)
  }
  const [navOpen, setNavOpen] = useState(false)
  const startHere = useFeature('startHere')
  const [settingsOpen, setSettingsOpen] = useState(false)
  const timeTracking = useFeature('timeTracking')
  const [timesheetOpen, setTimesheetOpen] = useState(false)
  const showTimesheet = timeTracking.on && timesheetOpen
  const [quickLogOpen, setQuickLogOpen] = useState(false)
  // The timer is part of time tracking: it only shows when both switches are on.
  const taskTimer = { on: useFeature('taskTimer').on && timeTracking.on }
  // Picking a project (or All tasks) in the sidebar goes back to the board.
  const select = (id: string | null) => {
    setSelected(id)
    setTimesheetOpen(false)
  }
  const sidebarTime = timeTracking.on ? { onOpenTimesheet: () => setTimesheetOpen(true), timesheetActive: showTimesheet } : {}
  useTheme() // keeps "System" theme following the computer while the app is open

  const project = projects.find((p) => p.id === selected) ?? null

  useEffect(() => {
    try {
      if (selected) localStorage.setItem(SELECTED_KEY, selected)
      else localStorage.removeItem(SELECTED_KEY)
    } catch {
      /* ignore */
    }
  }, [selected])

  // Start Here looks at the whole project (or everything), ignoring the search box.
  const projectTasks = useMemo(() => (project ? tasks.filter((t) => t.projectId === project.id) : tasks), [tasks, project])

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return tasks.filter(
      (t) =>
        (!project || t.projectId === project.id) &&
        (!q ||
          t.title.toLowerCase().includes(q) ||
          htmlToText(t.description).toLowerCase().includes(q) ||
          t.tags.some((g) => g.toLowerCase().includes(q)) ||
          t.stakeholders.some((g) => g.toLowerCase().includes(q))),
    )
  }, [tasks, project, query])

  // Everyone named on this project's tasks, with how many tasks each appears on.
  const stakeholders = useMemo(() => {
    if (!project) return []
    const counts = new Map<string, number>()
    tasks.filter((t) => t.projectId === project.id).forEach((t) => t.stakeholders.forEach((n) => counts.set(n, (counts.get(n) ?? 0) + 1)))
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  }, [tasks, project])

  const newTask = () => {
    const t = createTask({ title: 'Untitled task', projectId: project?.id ?? null, status: 'not_started' })
    setOpenTask(t.id)
  }

  // Press "N" anywhere (outside a text box) to add a task.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      // ⌘, (Ctrl+, on Windows) opens Settings, like most desktop apps.
      if (e.key === ',' && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setSettingsOpen(true)
        return
      }
      if (e.key.toLowerCase() === 'n' && !e.metaKey && !e.ctrlKey && !el.closest('input,textarea,select,[contenteditable],[role=dialog]')) {
        e.preventDefault()
        newTask()
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  })

  if (!ready) return <FullScreenSpinner />

  return (
    <div className="flex h-full">
      <div className="hidden h-full md:block">
        <Sidebar selected={project?.id ?? null} onSelect={select} account={account} onOpenSettings={() => setSettingsOpen(true)} collapsible {...sidebarTime} />
      </div>

      {/* Phone / narrow screens: sidebar slides in */}
      <AnimatePresence>
        {navOpen && (
          <>
            <motion.div className="fixed inset-0 z-40 bg-black/40 md:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setNavOpen(false)} />
            <motion.div className="fixed inset-y-0 left-0 z-40 md:hidden" initial={{ x: -264 }} animate={{ x: 0 }} exit={{ x: -264 }} transition={{ type: 'spring', damping: 30, stiffness: 300 }}>
              <Sidebar
                selected={project?.id ?? null}
                onSelect={(id) => {
                  select(id)
                  setNavOpen(false)
                }}
                {...(timeTracking.on && {
                  onOpenTimesheet: () => {
                    setTimesheetOpen(true)
                    setNavOpen(false)
                  },
                  timesheetActive: showTimesheet,
                })}
                account={account}
                onOpenSettings={() => {
                  setNavOpen(false)
                  setSettingsOpen(true)
                }}
              />
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <main className="flex min-w-0 flex-1 flex-col">
        {showTimesheet ? (
          <Timesheet onOpenTask={setOpenTask} onOpenNav={() => setNavOpen(true)} />
        ) : (
        <>
        <header className="flex flex-wrap items-center gap-3 px-4 pt-4 pb-3 md:px-6 md:pt-5">
          <Button variant="ghost" size="icon" className="md:hidden" onClick={() => setNavOpen(true)} aria-label="Open menu">
            <MenuIcon />
          </Button>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              {project && (
                <EmojiButton value={project.emoji} onChange={(emoji) => updateProject(project.id, { emoji })} className="size-9 text-2xl" label="Change project emoji" />
              )}
              <h1 className="truncate text-xl font-semibold tracking-tight">{project?.name ?? 'All tasks'}</h1>
            </div>
            {project?.description && <p className="mt-0.5 truncate text-sm text-muted-foreground">{project.description}</p>}
            {project && stakeholders.length > 0 && (
              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                <span className="flex items-center gap-1 text-muted-foreground">
                  <Users className="size-3.5" /> Stakeholders:
                </span>
                {stakeholders.map(([name, n]) => (
                  <button
                    key={name}
                    onClick={() => setQuery(name)}
                    title={`Show the ${n} task${n === 1 ? '' : 's'} involving ${name}`}
                    className="cursor-pointer rounded-full bg-secondary px-2 py-0.5 hover:bg-accent"
                  >
                    {name} <span className="text-muted-foreground tabular-nums">{n}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
          <CardViewMenu />
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search tasks" className="h-9 pl-8" />
          </div>
          {taskTimer.on && <TimerPill onOpenTask={setOpenTask} />}
          {timeTracking.on && (
            <Button variant="outline" onClick={() => setQuickLogOpen(true)} title="Log time for a meeting, admin, or any task">
              <Clock /> Log time
            </Button>
          )}
          <Button onClick={newTask} title="New task (N)">
            <Plus /> New task
          </Button>
        </header>

        {startHere.on && <StartHere tasks={projectTasks} onOpenTask={setOpenTask} />}

        <div className="min-h-0 flex-1">
          <Board tasks={visible} projectId={project?.id ?? null} onOpenTask={setOpenTask} />
        </div>
        </>
        )}
      </main>

      <TaskDialog
        taskId={openTask}
        navTasks={visible}
        onNavigate={setOpenTask}
        onCompleted={setJustCompleted}
        justCompleted={justCompleted}
        onUndoComplete={undoCompleted}
        onDismissComplete={dismissCompleted}
        onClose={() => setOpenTask(null)}
      />

      <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} account={account} />
      {timeTracking.on && <QuickLogDialog open={quickLogOpen} onOpenChange={setQuickLogOpen} />}
      {taskTimer.on && <TaskTimer openTaskId={openTask} onOpenTask={setOpenTask} />}

      {/* If you close the window right after completing a task, the Undo note stays on the board for its last few seconds. */}
      {justCompleted && !openTask && (
        <CompletedNote item={justCompleted} onUndo={undoCompleted} onDismiss={dismissCompleted} className="fixed bottom-4 left-1/2 -translate-x-1/2" />
      )}

      <AnimatePresence>
        {error && (
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 16 }}
            className="fixed bottom-4 left-1/2 z-[70] flex max-w-[calc(100%-2rem)] -translate-x-1/2 items-center gap-3 rounded-lg border bg-popover px-4 py-3 text-sm shadow-lg"
            role="alert"
          >
            <span className="text-destructive">{error}</span>
            <button onClick={clearError} className="cursor-pointer text-muted-foreground hover:text-foreground" aria-label="Dismiss">
              <X className="size-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
