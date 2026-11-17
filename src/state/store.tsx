import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { StorageBackend } from '@/lib/storage/types'
import type { AppData, Project, Status, Task, TaskImage, TimeCode, TimeEntry } from '@/lib/types'
import { DEFAULT_PROJECT_EMOJI, PRIORITY_RANK } from '@/lib/types'
import { normalize } from '@/lib/normalize'
import { newId, now } from '@/lib/utils'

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
  /* Time tracking */
  timeCodes: TimeCode[]
  timeEntries: TimeEntry[]
  addTimeCodes(codes: Array<Omit<TimeCode, 'id' | 'createdAt' | 'archived'>>): TimeCode[]
  updateTimeCode(id: string, patch: Partial<TimeCode>): void
  /** Removes a code for good. Time already logged against it stays, just without a code. */
  deleteTimeCode(id: string): void
  logTime(fields: Omit<TimeEntry, 'id' | 'createdAt'>): TimeEntry
  updateTimeEntry(id: string, patch: Partial<TimeEntry>): void
  deleteTimeEntry(id: string): void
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
  const [timeCodes, setTimeCodes] = useState<TimeCode[]>([])
  const [timeEntries, setTimeEntries] = useState<TimeEntry[]>([])
  const timeCodesRef = useRef(timeCodes)
  timeCodesRef.current = timeCodes
  const timeEntriesRef = useRef(timeEntries)
  timeEntriesRef.current = timeEntries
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
        setTimeCodes(d.timeCodes)
        setTimeEntries(d.timeEntries)
      })
      .catch((e) => setError(`Couldn't load your board: ${e.message}`))
      .finally(() => setReady(true))
  }, [backend])

  const save = useCallback((p: Promise<unknown>) => {
    p.catch((e: Error) => setError(`Couldn't save: ${e.message}`))
  }, [])

  const createTask = useCallback<Store['createTask']>(
    (fields, placement = 'top') => {
      const status = fields.status ?? 'backlog'
      const positions = tasksRef.current.filter((t) => t.status === status).map((t) => t.position)
      const position = !positions.length ? 0 : placement === 'top' ? Math.min(...positions) - 1000 : Math.max(...positions) + 1000
      // A new task in a project starts with that project's default time codes.
      const projectCodes = projectsRef.current.find((p) => p.id === fields.projectId)?.timeCodeIds ?? []
      const task: Task = {
        description: '',
        projectId: null,
        priority: 'none',
        effort: null,
        dueDate: null,
        tags: [],
        stakeholders: [],
        links: [],
        images: [],
        checklist: [],
        comments: [],
        timeCodeIds: [...projectCodes],
        ...fields,
        id: newId(),
        status,
        position,
        createdAt: now(),
        updatedAt: now(),
      }
      tasksRef.current = [...tasksRef.current, task]
      setTasks((ts) => [...ts, task])
      save(backend.saveTask(task))
      return task
    },
    [backend, save],
  )

  const updateTask = useCallback<Store['updateTask']>(
    (id, patch) => {
      const current = tasksRef.current.find((t) => t.id === id)
      if (!current) return
      const next = { ...current, ...patch, updatedAt: now() }
      setTasks((ts) => ts.map((t) => (t.id === id ? next : t)))
      save(backend.saveTask(next))
    },
    [backend, save],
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
      save(backend.saveTask(updated))
    },
    [backend, save],
  )

  const deleteTask = useCallback<Store['deleteTask']>(
    (id) => {
      const task = tasksRef.current.find((t) => t.id === id)
      setTasks((ts) => ts.filter((t) => t.id !== id))
      // Time logged on it is kept (it still counts toward the week), it just isn't linked to a task anymore.
      // Its title becomes the note, so the weekly summary can still say what the time was for.
      const orphaned = timeEntriesRef.current.filter((e) => e.taskId === id).map((e) => ({ ...e, taskId: null, note: e.note || task?.title || '' }))
      if (orphaned.length) setTimeEntries((es) => es.map((e) => orphaned.find((o) => o.id === e.id) ?? e))
      save(Promise.all(orphaned.map((e) => backend.saveTimeEntry(e))).then(() => backend.deleteTask(id)))
      task?.images.forEach((img) => save(backend.deleteImage(img)))
    },
    [backend, save],
  )

  const createProject = useCallback<Store['createProject']>(
    (fields) => {
      const project: Project = {
        description: '',
        emoji: DEFAULT_PROJECT_EMOJI,
        timeCodeIds: [],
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
      if (data.timeCodes.length) await backend.saveTimeCodes(data.timeCodes)
      for (const e of data.timeEntries) await backend.saveTimeEntry(e)
      const fresh = normalize(await backend.load())
      setProjects(fresh.projects)
      setTasks(fresh.tasks)
      setTimeCodes(fresh.timeCodes)
      setTimeEntries(fresh.timeEntries)
    },
    [backend],
  )

  /* ---------- Time tracking ---------- */

  const addTimeCodes = useCallback<Store['addTimeCodes']>(
    (drafts) => {
      const made = drafts.map((d) => ({ ...d, id: newId(), archived: false, createdAt: now() }))
      timeCodesRef.current = [...timeCodesRef.current, ...made]
      setTimeCodes((cs) => [...cs, ...made])
      save(backend.saveTimeCodes(made))
      return made
    },
    [backend, save],
  )

  const updateTimeCode = useCallback<Store['updateTimeCode']>(
    (id, patch) => {
      const current = timeCodesRef.current.find((c) => c.id === id)
      if (!current) return
      const next = { ...current, ...patch }
      setTimeCodes((cs) => cs.map((c) => (c.id === id ? next : c)))
      save(backend.saveTimeCodes([next]))
    },
    [backend, save],
  )

  const deleteTimeCode = useCallback<Store['deleteTimeCode']>(
    (id) => {
      setTimeCodes((cs) => cs.filter((c) => c.id !== id))
      setTimeEntries((es) => es.map((e) => (e.codeId === id ? { ...e, codeId: null } : e)))
      // Take it off any task or project that pointed at it.
      const tasksUsing = tasksRef.current.filter((t) => t.timeCodeIds.includes(id))
      const strippedTasks = tasksUsing.map((t) => ({ ...t, timeCodeIds: t.timeCodeIds.filter((c) => c !== id) }))
      if (strippedTasks.length) {
        setTasks((ts) => ts.map((t) => strippedTasks.find((x) => x.id === t.id) ?? t))
        save(backend.saveTasks(strippedTasks))
      }
      projectsRef.current
        .filter((p) => p.timeCodeIds.includes(id))
        .forEach((p) => {
          const next = { ...p, timeCodeIds: p.timeCodeIds.filter((c) => c !== id) }
          setProjects((ps) => ps.map((x) => (x.id === p.id ? next : x)))
          save(backend.saveProject(next))
        })
      save(backend.deleteTimeCode(id))
    },
    [backend, save],
  )

  const logTime = useCallback<Store['logTime']>(
    (fields) => {
      const entry: TimeEntry = { ...fields, id: newId(), createdAt: now() }
      setTimeEntries((es) => [...es, entry])
      save(backend.saveTimeEntry(entry))
      return entry
    },
    [backend, save],
  )

  const updateTimeEntry = useCallback<Store['updateTimeEntry']>(
    (id, patch) => {
      const current = timeEntriesRef.current.find((e) => e.id === id)
      if (!current) return
      const next = { ...current, ...patch }
      setTimeEntries((es) => es.map((e) => (e.id === id ? next : e)))
      save(backend.saveTimeEntry(next))
    },
    [backend, save],
  )

  const deleteTimeEntry = useCallback<Store['deleteTimeEntry']>(
    (id) => {
      setTimeEntries((es) => es.filter((e) => e.id !== id))
      save(backend.deleteTimeEntry(id))
    },
    [backend, save],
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
      timeCodes,
      timeEntries,
      addTimeCodes,
      updateTimeCode,
      deleteTimeCode,
      logTime,
      updateTimeEntry,
      deleteTimeEntry,
    }),
    [
      ready, backend, projects, tasks, error, createTask, updateTask, moveTask, deleteTask, createProject, updateProject, deleteProject, uploadImage, removeImage, importData,
      timeCodes, timeEntries, addTimeCodes, updateTimeCode, deleteTimeCode, logTime, updateTimeEntry, deleteTimeEntry,
    ],
  )

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
