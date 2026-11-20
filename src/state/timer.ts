import { useEffect, useState, useSyncExternalStore } from 'react'
import { newId } from '@/lib/utils'

/*
  The task timer.

  We never count seconds. We remember *when* the timer started, and work out how long it's been
  from the clock. So a laptop going to sleep, a closed tab or a refresh can't lose time.

  Two things are kept in this browser (localStorage), so the timer survives a reload and every open tab agrees:
  - `running`: the task being timed right now, and when it started.
  - `sessions`: timers that have stopped but you haven't dealt with yet. Each one waits for you to
    add a note and log it (or discard it). Nothing reaches the timesheet until you press Log.
*/

export const AUTO_STOP_MS = 8 * 60 * 60 * 1000
export const HOUR_MS = 60 * 60 * 1000

export interface RunningTimer {
  taskId: string
  /** Kept so the timer still has a name if the task is deleted while it runs. */
  title: string
  startedAt: number
  /** How many hourly reminders have been sent, so each hour is only announced once. */
  reminded: number
}

export interface StoppedSession {
  id: string
  taskId: string
  title: string
  startedAt: number
  endedAt: number
  /** True when the 8-hour limit stopped it, rather than you. */
  autoStopped: boolean
  /** Stopped from the pop-out, so the note is written there instead of in the main window. */
  inPopout?: boolean
}

interface TimerState {
  running: RunningTimer | null
  sessions: StoppedSession[]
  /** The last task you timed, so the shortcut can start it again. */
  lastTaskId: string | null
}

const KEY = 'timer:v1'
const EMPTY: TimerState = { running: null, sessions: [], lastTaskId: null }
const listeners = new Set<() => void>()

let cache: TimerState = load()

function load(): TimerState {
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return EMPTY
    const v = JSON.parse(raw) as Partial<TimerState>
    return { running: v.running ?? null, sessions: Array.isArray(v.sessions) ? v.sessions : [], lastTaskId: v.lastTaskId ?? null }
  } catch {
    return EMPTY
  }
}

function write(next: TimerState) {
  cache = next
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    /* private mode: the timer still works until the page is closed */
  }
  listeners.forEach((l) => l())
}

// Another tab started or stopped the timer: pick up its change.
if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key !== KEY) return
    cache = load()
    listeners.forEach((l) => l())
  })
}

const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

export function useTimer() {
  return useSyncExternalStore(subscribe, () => cache)
}

export function getTimer() {
  return cache
}

/** Turn the running timer into a stopped session that waits for a note. */
function stopped(r: RunningTimer, endedAt: number, inPopout = false, autoStopped = false): StoppedSession {
  return { id: newId(), taskId: r.taskId, title: r.title, startedAt: r.startedAt, endedAt, autoStopped, inPopout }
}

/** Start timing a task. If another task was running, it stops and waits for its note. */
export function startTimer(taskId: string, title: string, inPopout = false) {
  const s = cache
  if (s.running?.taskId === taskId) return
  const now = Date.now()
  const sessions = s.running ? [...s.sessions, stopped(s.running, now, inPopout)] : s.sessions
  write({ running: { taskId, title, startedAt: now, reminded: 0 }, sessions, lastTaskId: taskId })
  askForNotifications()
}

/** Stop the timer. Returns the stopped session, ready for a note. */
export function stopTimer(inPopout = false): StoppedSession | null {
  const s = cache
  if (!s.running) return null
  const session = stopped(s.running, Date.now(), inPopout)
  write({ ...s, running: null, sessions: [...s.sessions, session] })
  return session
}

/** Remember which task the pop-out should offer to start next. */
export function setLastTask(taskId: string) {
  if (cache.lastTaskId !== taskId) write({ ...cache, lastTaskId: taskId })
}

/** Remove a stopped session: after it's been logged, or when you discard it. */
export function closeSession(id: string) {
  write({ ...cache, sessions: cache.sessions.filter((x) => x.id !== id) })
}

/** Keep the saved task name current, in case you rename the task while it's being timed. */
export function renameRunning(title: string) {
  if (cache.running && cache.running.title !== title) write({ ...cache, running: { ...cache.running, title } })
}

/*
  Housekeeping, run every few seconds while the app is open (and once when it opens):
  - after 8 hours the timer stops itself, ending exactly at the 8-hour mark (you can change the end time);
  - once an hour it sends a "still running" notification.
*/
export function checkTimer(popoutOpen: boolean, now = Date.now()) {
  const s = cache
  const r = s.running
  if (!r) return
  const elapsed = now - r.startedAt
  if (elapsed >= AUTO_STOP_MS) {
    write({ ...s, running: null, sessions: [...s.sessions, stopped(r, r.startedAt + AUTO_STOP_MS, popoutOpen, true)] })
    notify('Timer stopped after 8 hours', `${r.title}. Check the end time before logging it.`)
    return
  }
  const hours = Math.floor(elapsed / HOUR_MS)
  if (hours > r.reminded) {
    // Save first, so a second open tab doesn't send the same reminder.
    write({ ...s, running: { ...r, reminded: hours } })
    notify('Timer still running', `${r.title} · ${hours} hour${hours === 1 ? '' : 's'}`)
  }
}

function askForNotifications() {
  try {
    if ('Notification' in window && Notification.permission === 'default') void Notification.requestPermission()
  } catch {
    /* not supported */
  }
}

function notify(title: string, body: string) {
  try {
    if (!('Notification' in window) || Notification.permission !== 'granted') return
    // The same tag means a newer reminder replaces an older one instead of piling up.
    const n = new Notification(title, { body, tag: 'task-timer', icon: '/favicon.svg' })
    n.onclick = () => {
      window.focus()
      n.close()
    }
  } catch {
    /* some browsers only allow notifications from a service worker; the pop-out still shows the time */
  }
}

/** The current time, updated every `ms` milliseconds. Used to redraw the running clock. */
export function useNow(ms = 1000, active = true) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (!active) return
    setNow(Date.now())
    const t = setInterval(() => setNow(Date.now()), ms)
    return () => clearInterval(t)
  }, [ms, active])
  return now
}

/** 2530000 ms → "0:42:10". */
export function clock(ms: number) {
  const total = Math.max(0, Math.floor(ms / 1000))
  const h = Math.floor(total / 3600)
  const m = Math.floor((total % 3600) / 60)
  const sec = total % 60
  return `${h}:${String(m).padStart(2, '0')}:${String(sec).padStart(2, '0')}`
}

/** 2530000 ms → "0:42" (hours and minutes only), for the small header pill. */
export function shortClock(ms: number) {
  const mins = Math.max(0, Math.floor(ms / 60000))
  return `${Math.floor(mins / 60)}:${String(mins % 60).padStart(2, '0')}`
}
