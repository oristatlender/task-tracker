import { createStore, get, set } from 'idb-keyval'
import type { AppData, Project, Task, TaskImage } from '../types'
import { blobToDataUrl, compressImage, newId } from '../utils'
import type { StorageBackend } from './types'

/*
  Browser storage. Uses IndexedDB (a database built into every browser) rather than
  localStorage because localStorage tops out around 5 MB, which a few screenshots would fill.
  Data stays on this one computer, in this one browser.
*/
const store = createStore('task-tracker', 'data')
const KEY = 'app-data'

async function read(): Promise<AppData> {
  return (await get<AppData>(KEY, store)) ?? { projects: [], tasks: [] }
}

// Writes are queued one after another so two quick saves can't overwrite each other.
let queue = Promise.resolve()
function mutate(fn: (d: AppData) => void): Promise<void> {
  queue = queue.then(async () => {
    const d = await read()
    fn(d)
    await set(KEY, d, store)
  })
  return queue
}

function upsert<T extends { id: string }>(list: T[], item: T) {
  const i = list.findIndex((x) => x.id === item.id)
  if (i === -1) list.push(item)
  else list[i] = item
}

export const localBackend: StorageBackend = {
  kind: 'local',
  async load() {
    const d = await read()
    d.tasks.forEach((t) => t.images.forEach((img) => (img.url = img.src)))
    return d
  },
  saveTask: (task) => mutate((d) => upsert(d.tasks, strip(task))),
  saveTasks: (tasks) => mutate((d) => tasks.forEach((t) => upsert(d.tasks, strip(t)))),
  deleteTask: (id) => mutate((d) => void (d.tasks = d.tasks.filter((t) => t.id !== id))),
  saveProject: (p: Project) => mutate((d) => upsert(d.projects, p)),
  deleteProject: (id) =>
    mutate((d) => {
      d.projects = d.projects.filter((p) => p.id !== id)
      d.tasks.forEach((t) => t.projectId === id && (t.projectId = null))
    }),
  async uploadImage(file): Promise<TaskImage> {
    const src = await blobToDataUrl(await compressImage(file))
    return { id: newId(), name: file.name || 'image', src, url: src }
  },
  async deleteImage() {
    // The picture lives inside the task itself, so removing it from the task is enough.
  },
}

/** Don't store the display-only `url` field twice. */
function strip(task: Task): Task {
  return { ...task, images: task.images.map(({ url: _u, ...rest }) => rest) }
}
