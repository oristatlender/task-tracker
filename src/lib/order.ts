import { PRIORITY_RANK, STATUSES, type Status, type Task } from './types'

/*
  The order tasks appear on the board: column by column, left to right,
  and inside each column highest priority first, then your own drag order.
  The board draws its columns this way, and the task window's ← → arrows walk through tasks in the same order,
  so "next" always means "the card below this one" (or the top of the next column).
*/
export const byPriorityThenPosition = (a: Task, b: Task) => PRIORITY_RANK[b.priority] - PRIORITY_RANK[a.priority] || a.position - b.position

export function boardOrder(tasks: Task[], hidden: Set<Status> = new Set()): Task[] {
  return STATUSES.filter((s) => !hidden.has(s.id)).flatMap((s) => tasks.filter((t) => t.status === s.id).sort(byPriorityThenPosition))
}

/** Which board columns are folded away. Saved in this browser so the board looks the same next time. */
export const COLLAPSED_KEY = 'collapsed-columns'

export function loadCollapsedColumns(): Set<Status> {
  try {
    const saved = JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? '[]')
    const ids = new Set<string>(STATUSES.map((s) => s.id))
    return new Set(Array.isArray(saved) ? saved.filter((id): id is Status => ids.has(id)) : [])
  } catch {
    return new Set()
  }
}
