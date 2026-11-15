import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { StorageBackend } from '@/lib/storage/types'
import type { AppData, Project, Status, Task, TaskImage } from '@/lib/types'
import { DEFAULT_PROJECT_EMOJI, PRIORITY_RANK } from '@/lib/types'
import { normalize } from '@/lib/normalize'
import { newId, now } from '@/lib/utils'
import { fingerprint, hasBlanks, requestEstimate } from '@/lib/estimate'
import { isFeatureOn } from './features'

/*
  The "store" is the app's single source of truth while it runs.
  Every change updates the screen instantly, then saves in the background.
  If a save fails, you'll see a message at the bottom of the screen.
*/

interface Store {
  ready: boolean
  backend: StorageBackend
  projects: Project[]
  tasks: Task[]
  error: string | null
  clearError(): void
  createTask(fields: Partial<Task> & { title: string }, placement?: 'top' | 'bottom'): Task
  updateTask(id: string, patch: Partial<Task>): void
  moveTask(id: string, status: Status, beforeId: string | null): void
  deleteTask(id: string): void
  createProject(fields: Partial<Project> & { name: string }): Project
  updateProject(id: string, patch: Partial<Project>): void
  deleteProject(id: string): void
  uploadImage(file: File): Promise<TaskImage>
  removeImage(image: TaskImage): void
  importData(data: AppData): Promise<void>
}

const Ctx = createContext<Store | null>(null)

export function useStore() {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore must be used inside <StoreProvider>')
  return s
}

const byPosition = (a: Task, b: Task) => a.position - b.position

export function StoreProvider({ backend, children }: { backend: StorageBackend; children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [projects, setProjects] = useState<Project[]>([])
  const [tasks, setTasks] = useState<Task[]>([])
  const [error, setError] = useState<string | null>(null)
  const tasksRef = useRef(tasks)
  tasksRef.current = tasks
  const projectsRef = useRef(projects)
  projectsRef.current = projects

  useEffect(() => {
    backend
      .load()
      .then((raw) => {
        const d = normalize(raw)
        setProjects(d.projects)
        setTasks(d.tasks)
      })
      .catch((e) => setError(`Couldn't load your board: ${e.message}`))
      .finally(() => setReady(true))
  }, [backend])

  const save = useCallback((p: Promise<unknown>) => {
    p.catch((e: Error) => setError(`Couldn't save: ${e.message}`))
  }, [])

  // The latest save for each task, so an AI estimate can wait until the database has the new text.
  const pendingSaves = useRef(new Map<string, Promise<unknown>>())
  const saveTask = useCallback(
    (task: Task) => {
      const p = backend.saveTask(task)
      pendingSaves.current.set(task.id, p)
      save(p)
    },
    [backend, save],
  )

  /*
    AI estimates (only when that feature is switched on and you're using Supabase).
    After a task is saved with a blank effort or priority, wait 2 seconds for things to settle,
    then ask for a guess, but only if the title or description changed since the last guess.
    Each save restarts the wait, so a burst of edits leads to at most one request.
  */
  const estimateTimers = useRef(new Map<string, number>())
  const scheduleEstimate = useCallback(
    (task: Task) => {
      if (backend.kind !== 'supabase' || !isFeatureOn('aiEstimates') || !hasBlanks(task)) return
      const id = task.id
      window.clearTimeout(estimateTimers.current.get(id))
      estimateTimers.current.set(
        id,
        window.setTimeout(async () => {
          estimateTimers.current.delete(id)
          const current = tasksRef.current.find((t) => t.id === id)
          if (!current || !hasBlanks(current) || !isFeatureOn('aiEstimates')) return
          const hash = await fingerprint(current.title, current.description)
          if (current.aiGuess?.hash === hash) return
          await pendingSaves.current.get(id)?.catch(() => {})
          const guess = await requestEstimate(id)
          if (!guess) return
          const latest = tasksRef.current.find((t) => t.id === id)
          if (!latest || latest.aiGuess?.hash === guess.hash) return
          // If the text changed while we waited, this guess is stale; a fresh one is already scheduled.
          if ((await fingerprint(latest.title, latest.description)) !== guess.hash) return
          // A guess isn't your edit, so "Updated" doesn't change.
          const next = { ...latest, aiGuess: guess }
          tasksRef.current = tasksRef.current.map((t) => (t.id === id ? next : t))
          setTasks((ts) => ts.map((t) => (t.id === id ? next : t)))
          saveTask(next)
        }, 2000),
      )
    },
    [backend, saveTask],
  )

  const createTask = useCallback<Store['createTask']>(
    (fields, placement = 'top') => {
      const status = fields.status ?? 'backlog'
      const positions = tasksRef.current.filter((t) => t.status === status).map((t) => t.position)
      const position = !positions.length ? 0 : placement === 'top' ? Math.min(...positions) - 1000 : Math.max(...positions) + 1000
      const task: Task = {
        description: '',
        projectId: null,
        priority: 'none',
        effort: null,
        aiGuess: null,
        dueDate: null,
        tags: [],
        stakeholders: [],
        links: [],
        images: [],
        checklist: [],
        comments: [],
        ...fields,
        id: newId(),
        status,
        position,
        createdAt: now(),
        updatedAt: now(),
      }
      tasksRef.current = [...tasksRef.current, task]
      setTasks((ts) => [...ts, task])
      saveTask(task)
      scheduleEstimate(task)
      return task
    },
    [saveTask, scheduleEstimate],
  )

  const updateTask = useCallback<Store['updateTask']>(
    (id, patch) => {
      const current = tasksRef.current.find((t) => t.id === id)
      if (!current) return
      const next = { ...current, ...patch, updatedAt: now() }
      tasksRef.current = tasksRef.current.map((t) => (t.id === id ? next : t))
      setTasks((ts) => ts.map((t) => (t.id === id ? next : t)))
      saveTask(next)
      scheduleEstimate(next)
    },
    [saveTask, scheduleEstimate],
  )

  /**
   * Put a task into `status`, just above `beforeId` (or at the bottom when null).
   * Columns are sorted by priority first, so we only reorder among tasks with the same priority.
   */
  const moveTask = useCallback<Store['moveTask']>(
    (id, status, beforeId) => {
      const all = tasksRef.current
      const moving = all.find((t) => t.id === id)
      if (!moving) return
      const rank = PRIORITY_RANK[moving.priority]
      const column = all.filter((t) => t.status === status && t.id !== id && PRIORITY_RANK[t.priority] === rank).sort(byPosition)
      const idx = beforeId ? column.findIndex((t) => t.id === beforeId) : column.length
      const insertAt = idx === -1 ? column.length : idx
      const prev = column[insertAt - 1]
      const next = column[insertAt]
      let position: number
      if (prev && next) position = (prev.position + next.position) / 2
      else if (prev) position = prev.position + 1000
      else if (next) position = next.position - 1000
      else position = 0
      if (moving.status === status && moving.position === position) return
      const updated = { ...moving, status, position, updatedAt: now() }
      setTasks((ts) => ts.map((t) => (t.id === id ? updated : t)))
      saveTask(updated)
    },
    [saveTask],
  )

  const deleteTask = useCallback<Store['deleteTask']>(
    (id) => {
      const task = tasksRef.current.find((t) => t.id === id)
      setTasks((ts) => ts.filter((t) => t.id !== id))
      save(backend.deleteTask(id))
      task?.images.forEach((img) => save(backend.deleteImage(img)))
    },
    [backend, save],
  )

  const createProject = useCallback<Store['createProject']>(
    (fields) => {
      const project: Project = {
        description: '',
        emoji: DEFAULT_PROJECT_EMOJI,
        ...fields,
        id: newId(),
        createdAt: now(),
      }
      setProjects((ps) => [...ps, project])
      save(backend.saveProject(project))
      return project
    },
    [backend, save],
  )

  const updateProject = useCallback<Store['updateProject']>(
    (id, patch) => {
      const current = projectsRef.current.find((p) => p.id === id)
      if (!current) return
      const next = { ...current, ...patch }
      setProjects((ps) => ps.map((p) => (p.id === id ? next : p)))
      save(backend.saveProject(next))
    },
    [backend, save],
  )

  const deleteProject = useCallback<Store['deleteProject']>(
    (id) => {
      setProjects((ps) => ps.filter((p) => p.id !== id))
      setTasks((ts) => ts.map((t) => (t.projectId === id ? { ...t, projectId: null } : t)))
      save(backend.deleteProject(id))
    },
    [backend, save],
  )

  const uploadImage = useCallback((file: File) => backend.uploadImage(file), [backend])
  const removeImage = useCallback((img: TaskImage) => save(backend.deleteImage(img)), [backend, save])

  /** Add projects and tasks from a backup file. Existing items with the same id are replaced. */
  const importData = useCallback(
    async (raw: AppData) => {
      const data = normalize(raw)
      for (const p of data.projects) await backend.saveProject(p)
      // Pictures in a backup are embedded data URLs; re-upload them when using Supabase.
      const tasksToSave: Task[] = []
      for (const t of data.tasks) {
        const images: TaskImage[] = []
        for (const img of t.images) {
          if (backend.kind === 'supabase' && img.src.startsWith('data:')) {
            const blob = await (await fetch(img.src)).blob()
            images.push(await backend.uploadImage(new File([blob], img.name, { type: blob.type })))
          } else images.push(img)
        }
        tasksToSave.push({ ...t, images })
      }
      await backend.saveTasks(tasksToSave)
      const fresh = normalize(await backend.load())
      setProjects(fresh.projects)
      setTasks(fresh.tasks)
    },
    [backend],
  )

  const value = useMemo<Store>(
    () => ({
      ready,
      backend,
      projects,
      tasks,
      error,
      clearError: () => setError(null),
      createTask,
      updateTask,
      moveTask,
      deleteTask,
      createProject,
      updateProject,
      deleteProject,
      uploadImage,
      removeImage,
      importData,
    }),
    [ready, backend, projects, tasks, error, createTask, updateTask, moveTask, deleteTask, createProject, updateProject, deleteProject, uploadImage, removeImage, importData],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
