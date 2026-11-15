/*
  The "shape" of the data the app works with.
  A Project is like an epic; a Task is like a story that can belong to one project.
*/

/*
  Each status has its own colour. `dot` is the solid colour; `tint` is a soft wash for backgrounds;
  `text` is readable text in that colour. Tailwind class names, so they work in light and dark mode.
*/
export const STATUSES = [
  { id: 'backlog', label: 'Backlog', dot: 'bg-zinc-400', tint: 'bg-zinc-500/10', text: 'text-zinc-600 dark:text-zinc-300', bar: 'bg-zinc-400' },
  { id: 'not_started', label: 'Not Started', dot: 'bg-sky-500', tint: 'bg-sky-500/10', text: 'text-sky-700 dark:text-sky-300', bar: 'bg-sky-500' },
  { id: 'in_progress', label: 'In Progress', dot: 'bg-amber-500', tint: 'bg-amber-500/10', text: 'text-amber-700 dark:text-amber-300', bar: 'bg-amber-500' },
  { id: 'completed', label: 'Completed', dot: 'bg-emerald-500', tint: 'bg-emerald-500/10', text: 'text-emerald-700 dark:text-emerald-300', bar: 'bg-emerald-500' },
] as const

export const statusInfo = (id: string) => STATUSES.find((s) => s.id === id) ?? STATUSES[0]

export type Status = (typeof STATUSES)[number]['id']

export const PRIORITIES = [
  { id: 'none', label: 'No priority' },
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
  { id: 'urgent', label: 'Urgent' },
] as const

export type Priority = (typeof PRIORITIES)[number]['id']

/** Higher number = more important. Used to sort each column. */
export const PRIORITY_RANK: Record<Priority, number> = { urgent: 4, high: 3, medium: 2, low: 1, none: 0 }

/*
  Effort, as T-shirt sizes. `minutes` is a rough guess at how long a task of that size takes;
  the Start Here feature uses it to decide which tasks fit in the time you have.
*/
export const EFFORTS = [
  { id: 'xs', label: 'XS', hint: 'about 15 min', minutes: 15 },
  { id: 's', label: 'S', hint: 'about 30 min', minutes: 30 },
  { id: 'm', label: 'M', hint: 'about 1 hour', minutes: 60 },
  { id: 'l', label: 'L', hint: 'about half a day', minutes: 240 },
  { id: 'xl', label: 'XL', hint: 'a day or more', minutes: 480 },
] as const

export type Effort = (typeof EFFORTS)[number]['id']

export const effortInfo = (id: Effort | null) => EFFORTS.find((e) => e.id === id) ?? null

export interface TaskLink {
  id: string
  url: string
  label: string
}

export interface TaskImage {
  id: string
  name: string
  /** Where the picture lives: a data URL (browser mode) or a storage path (Supabase mode). */
  src: string
  /** A URL the browser can display right now. Filled in when the data loads. */
  url?: string
}

export interface ChecklistItem {
  id: string
  text: string
  done: boolean
}

export interface TaskComment {
  id: string
  text: string
  createdAt: string
  editedAt?: string
}

/**
  Claude's guess at a task's effort and priority (only when the AI feature is on).
  A guess is only shown while you haven't set that field yourself; anything you pick always wins.
  `hash` is a fingerprint of the title + description it was guessing from, so an unchanged task
  is never sent to Claude twice. A guess you dismiss is set to null but keeps its fingerprint.
*/
export interface AiGuess {
  effort: Effort | null
  priority: Exclude<Priority, 'none'> | null
  hash: string
  at: string
}

export interface Task {
  id: string
  title: string
  /** Formatted text, stored as HTML (bold, lists, etc.). Older tasks may hold plain text. */
  description: string
  status: Status
  projectId: string | null
  priority: Priority
  /** How big the task is (T-shirt size). Empty means "not sized yet". */
  effort: Effort | null
  /** Claude's guess for effort/priority, if any. See AiGuess. */
  aiGuess: AiGuess | null
  dueDate: string | null // YYYY-MM-DD
  tags: string[]
  /** People involved, for your records only (nobody is notified). */
  stakeholders: string[]
  links: TaskLink[]
  images: TaskImage[]
  checklist: ChecklistItem[]
  comments: TaskComment[]
  /** Sort order inside a column. Lower numbers appear higher. */
  position: number
  createdAt: string
  updatedAt: string
}

export interface Project {
  id: string
  name: string
  description: string
  emoji: string
  createdAt: string
}

export interface AppData {
  projects: Project[]
  tasks: Task[]
}

export const DEFAULT_PROJECT_EMOJI = '📁'
