import { effortInfo, type Task } from './types'
import { effectiveEffort, effectivePriority } from './estimate'

/*
  How Start Here picks a task. No AI: just points added up, so every pick can be explained.

  1. Only tasks that are Not Started or In Progress are considered (Backlog is "someday").
  2. A task has to fit in the time you have, judged by its T-shirt size.
     Tasks without a size use Claude's guess if there is one (AI estimates), otherwise Medium (about 1 hour).
     The same goes for priority: a blank priority uses Claude's guess when there is one.
  3. Each task that fits gets points, and the highest total wins.
*/

export const TIME_OPTIONS = [
  { minutes: 15, label: '15 min' },
  { minutes: 30, label: '30 min' },
  { minutes: 60, label: '1 hour' },
  { minutes: 120, label: '2 hours' },
  { minutes: 240, label: 'Half day' },
] as const

const UNSIZED_MINUTES = 60

const PRIORITY_POINTS: Record<Task['priority'], number> = { urgent: 40, high: 30, medium: 20, low: 10, none: 0 }

export interface Scored {
  task: Task
  score: number
  /** The score without the time-fit bonus: how important the task is on its own. */
  base: number
  minutes: number
  /** Short phrases that explain the score, most important first. */
  reasons: string[]
}

const DAY = 24 * 60 * 60 * 1000

function daysUntil(date: string, today: Date) {
  return Math.round((new Date(date + 'T00:00:00').getTime() - today.getTime()) / DAY)
}

export function taskMinutes(t: Task) {
  return effortInfo(effectiveEffort(t))?.minutes ?? UNSIZED_MINUTES
}

/** Score one task. `available` is how many minutes you have. */
export function scoreTask(t: Task, available: number, now = new Date()): Scored {
  const today = new Date(now)
  today.setHours(0, 0, 0, 0)
  const reasons: { text: string; pts: number }[] = []
  const add = (pts: number, text: string) => pts > 0 && reasons.push({ pts, text })

  const priority = effectivePriority(t)
  const guessed = priority !== t.priority
  add(PRIORITY_POINTS[priority], priority === 'urgent' ? `it’s ${guessed ? 'probably ' : ''}urgent` : `it’s ${guessed ? 'probably ' : ''}${priority} priority`)

  if (t.dueDate) {
    const d = daysUntil(t.dueDate, today)
    if (d < 0) add(35, 'it’s overdue')
    else if (d === 0) add(32, 'it’s due today')
    else if (d === 1) add(30, 'it’s due tomorrow')
    else if (d <= 3) add(20, `it’s due in ${d} days`)
    else if (d <= 7) add(10, 'it’s due this week')
  }

  if (t.status === 'in_progress') add(15, 'you’ve already started it')
  if (t.stakeholders.length) add(5, `${t.stakeholders[0]}${t.stakeholders.length > 1 ? ' and others are' : ' is'} involved`)

  const waited = Math.floor((now.getTime() - new Date(t.createdAt).getTime()) / DAY)
  if (waited >= 7) add(Math.min(waited, 21) * 0.5, `it’s been waiting ${waited >= 14 ? `${Math.floor(waited / 7)} weeks` : 'over a week'}`)

  // A small bonus for using your time well: with 2 hours free, a 2-hour task beats a 15-minute one.
  const minutes = taskMinutes(t)
  const fitBonus = Math.round(10 * Math.min(1, minutes / available))

  const base = reasons.reduce((s, r) => s + r.pts, 0)
  return { task: t, score: base + fitBonus, base, minutes, reasons: reasons.sort((a, b) => b.pts - a.pts).map((r) => r.text) }
}

export interface Recommendation {
  /** Tasks that fit, best first. */
  ranked: Scored[]
  /** The best task that didn't fit, if it would have beaten the top pick. */
  needsMoreTime: Scored | null
}

export function recommend(tasks: Task[], available: number, now = new Date()): Recommendation {
  const open = tasks.filter((t) => t.status === 'not_started' || t.status === 'in_progress')
  const scored = open.map((t) => scoreTask(t, available, now)).sort((a, b) => b.score - a.score || a.minutes - b.minutes)
  const ranked = scored.filter((s) => s.minutes <= available)
  // Mention the most important task that didn't fit, but only if it matters more than the pick.
  const tooBig = scored.filter((s) => s.minutes > available).sort((a, b) => b.base - a.base)[0] ?? null
  const needsMoreTime = tooBig && tooBig.base > 0 && (!ranked[0] || tooBig.base > ranked[0].base) ? tooBig : null
  return { ranked, needsMoreTime }
}

/** "a, b and c" */
export function joinReasons(r: string[]) {
  if (r.length <= 1) return r[0] ?? ''
  return `${r.slice(0, -1).join(', ')} and ${r[r.length - 1]}`
}
