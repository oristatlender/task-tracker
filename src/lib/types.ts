/*
  The "shape" of the data the app works with.
  A Project is like an epic; a Task is like a story that can belong to one project.
*/

export const STATUSES = [
  { id: 'backlog', label: 'Backlog' },
  { id: 'not_started', label: 'Not Started' },
  { id: 'in_progress', label: 'In Progress' },
  { id: 'completed', label: 'Completed' },
] as const

export type Status = (typeof STATUSES)[number]['id']

export const PRIORITIES = [
  { id: 'none', label: 'No priority' },
  { id: 'low', label: 'Low' },
  { id: 'medium', label: 'Medium' },
  { id: 'high', label: 'High' },
  { id: 'urgent', label: 'Urgent' },
] as const

export type Priority = (typeof PRIORITIES)[number]['id']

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

export interface Task {
  id: string
  title: string
  description: string
  status: Status
  projectId: string | null
  priority: Priority
  dueDate: string | null // YYYY-MM-DD
  tags: string[]
  links: TaskLink[]
  images: TaskImage[]
  checklist: ChecklistItem[]
  /** Sort order inside a column. Lower numbers appear higher. */
  position: number
  createdAt: string
  updatedAt: string
}

export interface Project {
  id: string
  name: string
  description: string
  color: string
  createdAt: string
}

export interface AppData {
  projects: Project[]
  tasks: Task[]
}

export const PROJECT_COLORS = [
  '#64748b',
  '#ef4444',
  '#f97316',
  '#eab308',
  '#22c55e',
  '#14b8a6',
  '#3b82f6',
  '#8b5cf6',
  '#ec4899',
]
