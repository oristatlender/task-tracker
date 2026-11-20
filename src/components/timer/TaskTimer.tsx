import { NotebookPen, Play, Square } from 'lucide-react'
import { useEffect } from 'react'
import { createPortal } from 'react-dom'
import { STATUSES, type Task } from '@/lib/types'
import { cn } from '@/lib/utils'
import { useStore } from '@/state/store'
import {
  HOUR_MS,
  checkTimer,
  clock,
  getTimer,
  renameRunning,
  setLastTask,
  shortClock,
  startTimer,
  stopTimer,
  useNow,
  useTimer,
  type StoppedSession,
} from '@/state/timer'
import { Button } from '../ui/button'
import { Dialog, DialogContent } from '../ui/dialog'
import { POPOUT_SIZE, canPopOut, getTimerUi, openPopOut, resizePopOut, setSnoozed, togglePopOut, useTimerUi } from './popout'
import { StopForm } from './StopForm'

/*
  Everything the task timer adds to the app, in one place:
  - the header pill while a timer runs (click it to pop the timer out);
  - the Start / Stop button in a task's window;
  - the pop-out window itself;
  - the "what did you do?" window when a timer stops;
  - keyboard shortcuts, the 8-hour auto-stop and the hourly reminder.
*/

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
export const SHORTCUTS = {
  toggle: isMac ? '⌥⇧S' : 'Alt+Shift+S',
  popout: isMac ? '⌥⇧P' : 'Alt+Shift+P',
}

/** Sessions waiting for a note: the ones stopped in the pop-out are shown there while it's open. */
function mainWindowSessions(sessions: StoppedSession[], popoutOpen: boolean) {
  return popoutOpen ? sessions.filter((s) => !s.inPopout) : sessions
}

/** Tasks you can switch to: anything not completed, In Progress first. */
function switchable(tasks: Task[], keep?: string) {
  const order = ['in_progress', 'not_started', 'backlog']
  return tasks
    .filter((t) => t.status !== 'completed' || t.id === keep)
    .sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status) || a.title.localeCompare(b.title))
}

/** Rendered once, near the top of the app. Takes care of everything that isn't a button somewhere. */
export function TaskTimer({ openTaskId, onOpenTask }: { openTaskId: string | null; onOpenTask: (id: string) => void }) {
  const { tasks, moveTask } = useStore()
  const { running, sessions } = useTimer()
  const { popout, snoozed } = useTimerUi()

  // Auto-stop and hourly reminders: check now, then every 15 seconds.
  useEffect(() => {
    if (!running) return
    const check = () => checkTimer(!!getTimerUi().popout)
    check()
    const t = setInterval(check, 15_000)
    return () => clearInterval(t)
  }, [running])

  // Keep the timer's saved name current if you rename the task.
  const runningTask = running ? tasks.find((t) => t.id === running.taskId) : undefined
  useEffect(() => {
    if (runningTask) renameRunning(runningTask.title)
  }, [runningTask])

  // Starting a timer on a Backlog or Not Started task moves it to In Progress, since you're now working on it.
  const startedId = running?.taskId
  useEffect(() => {
    if (!startedId) return
    const t = tasks.find((x) => x.id === startedId)
    if (t && (t.status === 'backlog' || t.status === 'not_started')) moveTask(t.id, 'in_progress', null)
    // Only when a new timer starts, not every time a task changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [startedId])

  // A new stopped session always gets your attention, even if you'd closed the window for an earlier one.
  const waiting = mainWindowSessions(sessions, !!popout)
  useEffect(() => {
    if (waiting.length) setSnoozed(false)
  }, [waiting.length])

  // Shortcuts, in the main window and in the pop-out.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!e.altKey || !e.shiftKey || e.metaKey || e.ctrlKey) return
      // `code` is the physical key, so it works even though ⌥ changes the letter typed on a Mac.
      if (e.code === 'KeyS') {
        e.preventDefault()
        const inPopout = e.view !== window
        if (getTimer().running) return void stopTimer(inPopout)
        const id = openTaskId ?? getTimer().lastTaskId
        const task = tasks.find((t) => t.id === id)
        if (task) startTimer(task.id, task.title, inPopout)
      } else if (e.code === 'KeyP') {
        e.preventDefault()
        togglePopOut()
      }
    }
    window.addEventListener('keydown', onKey)
    popout?.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('keydown', onKey)
      popout?.removeEventListener('keydown', onKey)
    }
  }, [openTaskId, tasks, popout])

  const current = waiting[0]
  return (
    <>
      <Dialog open={!!current && !snoozed} onOpenChange={(o) => !o && setSnoozed(true)}>
        {current && (
          <DialogContent title="Timer stopped" className="max-w-md">
            <StopForm key={current.id} session={current} />
          </DialogContent>
        )}
      </Dialog>
      {popout && createPortal(<PopOutView onOpenTask={onOpenTask} />, popout.document.body)}
    </>
  )
}

/** The small pill in the header: the running timer, or a stopped one still waiting for its note. */
export function TimerPill({ onOpenTask }: { onOpenTask: (id: string) => void }) {
  const { running, sessions } = useTimer()
  const { popout, snoozed } = useTimerUi()
  const now = useNow(1000, !!running)
  const waiting = mainWindowSessions(sessions, !!popout)

  if (running) {
    return (
      <div className="flex h-9 max-w-64 items-center rounded-md border bg-background shadow-xs">
        <button
          onClick={() => (canPopOut() ? void openPopOut() : onOpenTask(running.taskId))}
          title={canPopOut() ? `Pop out the timer (${SHORTCUTS.popout})` : 'Open the task'}
          className="flex h-full min-w-0 cursor-pointer items-center gap-2 rounded-l-md pr-2 pl-3 text-sm hover:bg-accent"
        >
          <span className="size-2 shrink-0 animate-pulse rounded-full bg-red-500" />
          <span className="font-medium tabular-nums">{shortClock(now - running.startedAt)}</span>
          <span className="truncate text-muted-foreground">{running.title}</span>
        </button>
        <button
          onClick={() => stopTimer()}
          title={`Stop (${SHORTCUTS.toggle})`}
          aria-label="Stop timer"
          className="flex h-full cursor-pointer items-center rounded-r-md border-l px-2.5 text-muted-foreground hover:bg-accent hover:text-foreground"
        >
          <Square className="size-3 fill-current" />
        </button>
      </div>
    )
  }

  if (waiting.length && snoozed) {
    const s = waiting[0]
    return (
      <Button variant="outline" onClick={() => setSnoozed(false)} className="max-w-64" title="Add a note and log it">
        <NotebookPen />
        <span className="tabular-nums">{shortClock(s.endedAt - s.startedAt)}</span>
        <span className="truncate text-muted-foreground">{s.title}</span>
        {waiting.length > 1 && <span className="text-muted-foreground tabular-nums">+{waiting.length - 1}</span>}
      </Button>
    )
  }
  return null
}

/** The Start / Stop button in a task's window. */
export function TimerButton({ task }: { task: Task }) {
  const { running } = useTimer()
  const mine = running?.taskId === task.id
  const now = useNow(1000, mine)
  if (mine && running) {
    return (
      <Button variant="outline" className="w-full justify-start" onClick={() => stopTimer()} title={`Stop (${SHORTCUTS.toggle})`}>
        <Square className="size-3! fill-current text-red-500" />
        Stop
        <span className="ml-auto text-muted-foreground tabular-nums">{clock(now - running.startedAt)}</span>
      </Button>
    )
  }
  return (
    <Button variant="outline" className="w-full justify-start" onClick={() => startTimer(task.id, task.title)} title={`Start timer (${SHORTCUTS.toggle})`}>
      <Play className="fill-current" />
      Start timer
    </Button>
  )
}

/** What's drawn inside the pop-out window. */
function PopOutView({ onOpenTask }: { onOpenTask: (id: string) => void }) {
  const { tasks } = useStore()
  const { running, sessions, lastTaskId } = useTimer()
  const now = useNow(1000, !!running)
  const session = sessions.find((s) => s.inPopout)

  // Grow to fit the note form, and shrink back to just the clock afterwards.
  useEffect(() => {
    resizePopOut(session ? POPOUT_SIZE.form : POPOUT_SIZE.timer)
  }, [session])

  if (session) return <StopForm key={session.id} session={session} compact />

  const elapsed = running ? now - running.startedAt : 0
  // For the first five minutes after each full hour, the clock turns red: a quiet "still running?" nudge.
  const nudge = running && elapsed >= HOUR_MS && elapsed % HOUR_MS < 5 * 60_000
  const options = switchable(tasks, running?.taskId)
  const selected = running?.taskId ?? (options.some((t) => t.id === lastTaskId) ? lastTaskId! : (options[0]?.id ?? ''))

  return (
    <div className="flex h-screen flex-col justify-center gap-2 px-4 py-3">
      <button
        onClick={() => running && onOpenTask(running.taskId)}
        title={running ? 'Open the task' : undefined}
        className={cn('cursor-default text-left text-4xl font-semibold tracking-tight tabular-nums', running && 'cursor-pointer', nudge && 'text-red-600 dark:text-red-400', !running && 'text-muted-foreground')}
      >
        {clock(elapsed)}
      </button>
      <select
        value={selected}
        onChange={(e) => {
          const t = tasks.find((x) => x.id === e.target.value)
          // While running, picking another task switches to it; the time so far waits for its note.
          if (t && running) startTimer(t.id, t.title, true)
          else if (t) setLastTask(t.id)
        }}
        aria-label="Task"
        className="w-full cursor-pointer truncate rounded-md bg-transparent py-1 text-sm outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring/40"
      >
        {options.length === 0 && <option value="">No open tasks</option>}
        {STATUSES.filter((s) => options.some((t) => t.status === s.id)).map((s) => (
          <optgroup key={s.id} label={s.label}>
            {options
              .filter((t) => t.status === s.id)
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
      {running ? (
        <Button onClick={() => stopTimer(true)} title={`Stop (${SHORTCUTS.toggle})`}>
          <Square className="size-3! fill-current" /> Stop
        </Button>
      ) : (
        <Button
          disabled={!selected}
          onClick={() => {
            const t = tasks.find((x) => x.id === selected)
            if (t) startTimer(t.id, t.title, true)
          }}
          title={`Start (${SHORTCUTS.toggle})`}
        >
          <Play className="fill-current" /> Start
        </Button>
      )}
    </div>
  )
}
