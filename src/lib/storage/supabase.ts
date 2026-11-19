import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { DEFAULT_PROJECT_EMOJI, type AppData, type Project, type ProjectGroup, type Task, type TaskImage, type TimeCode, type TimeEntry } from '../types'
import { compressImage, newId } from '../utils'
import type { StorageBackend } from './types'

/*
  Hosted database (Supabase). Your data lives on Supabase's servers, so any device
  you sign in from sees the same board. Settings come from environment variables,
  which you paste into a .env.local file (on your computer) or into Vercel.
*/
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const supabaseConfigured = Boolean(url && key)
export const supabase: SupabaseClient | null = supabaseConfigured ? createClient(url!, key!) : null

const BUCKET = 'task-images'
const SIGNED_URL_SECONDS = 60 * 60 * 24 * 7

// Database columns use snake_case; the app uses camelCase. These translate between them.
type TaskRow = {
  id: string
  title: string
  description: string
  status: Task['status']
  project_id: string | null
  priority: Task['priority']
  effort: Task['effort']
  due_date: string | null
  tags: string[]
  stakeholders: string[]
  links: Task['links']
  images: TaskImage[]
  checklist: Task['checklist']
  comments: Task['comments']
  time_code_ids: string[]
  position: number
  created_at: string
  updated_at: string
}

const toRow = (t: Task): TaskRow => ({
  id: t.id,
  title: t.title,
  description: t.description,
  status: t.status,
  project_id: t.projectId,
  priority: t.priority,
  effort: t.effort,
  due_date: t.dueDate,
  tags: t.tags,
  stakeholders: t.stakeholders,
  links: t.links,
  images: t.images.map(({ url: _u, ...rest }) => rest),
  checklist: t.checklist,
  comments: t.comments,
  time_code_ids: t.timeCodeIds,
  position: t.position,
  created_at: t.createdAt,
  updated_at: t.updatedAt,
})

const fromRow = (r: TaskRow): Task => ({
  id: r.id,
  title: r.title,
  description: r.description ?? '',
  status: r.status,
  projectId: r.project_id,
  priority: r.priority ?? 'none',
  effort: r.effort ?? null,
  dueDate: r.due_date,
  tags: r.tags ?? [],
  stakeholders: r.stakeholders ?? [],
  links: r.links ?? [],
  images: r.images ?? [],
  checklist: r.checklist ?? [],
  comments: r.comments ?? [],
  timeCodeIds: r.time_code_ids ?? [],
  position: r.position,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
})

type TimeCodeRow = { id: string; nickname: string; time_code: string; application: string; project: string; activity: string; archived: boolean; created_at: string }
type TimeEntryRow = { id: string; date: string; minutes: number; time_code_id: string | null; task_id: string | null; note: string; created_at: string }

const codeToRow = (c: TimeCode): TimeCodeRow => ({
  id: c.id,
  nickname: c.nickname,
  time_code: c.timeCode,
  application: c.application,
  project: c.project,
  activity: c.activity,
  archived: c.archived,
  created_at: c.createdAt,
})
const codeFromRow = (r: TimeCodeRow): TimeCode => ({
  id: r.id,
  nickname: r.nickname ?? '',
  timeCode: r.time_code ?? '',
  application: r.application ?? '',
  project: r.project ?? '',
  activity: r.activity ?? '',
  archived: !!r.archived,
  createdAt: r.created_at,
})
const entryToRow = (e: TimeEntry): TimeEntryRow => ({
  id: e.id,
  date: e.date,
  minutes: e.minutes,
  time_code_id: e.codeId,
  task_id: e.taskId,
  note: e.note,
  created_at: e.createdAt,
})
const entryFromRow = (r: TimeEntryRow): TimeEntry => ({
  id: r.id,
  date: r.date,
  minutes: r.minutes,
  codeId: r.time_code_id,
  taskId: r.task_id,
  note: r.note ?? '',
  createdAt: r.created_at,
})

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data
}

type ProjectRow = {
  id: string
  name: string
  description: string
  emoji: string | null
  time_code_ids: string[] | null
  group_id?: string | null
  pinned?: boolean | null
  position?: number | null
  created_at: string
}
type GroupRow = { id: string; name: string; position: number; collapsed: boolean; created_at: string }

export function createSupabaseBackend(client: SupabaseClient): StorageBackend {
  // Whether the "sidebar groups" database update (migration 005) has been run. Until it has,
  // we save projects without the new group / pin / order fields so nothing breaks.
  let hasGroups = true
  const projectToRow = (p: Project) => ({
    id: p.id,
    name: p.name,
    description: p.description,
    emoji: p.emoji,
    time_code_ids: p.timeCodeIds,
    created_at: p.createdAt,
    ...(hasGroups ? { group_id: p.groupId, pinned: p.pinned, position: p.position } : {}),
  })
  const groupToRow = (g: ProjectGroup): GroupRow => ({ id: g.id, name: g.name, position: g.position, collapsed: g.collapsed, created_at: g.createdAt })

  return {
    kind: 'supabase',
    async load(): Promise<AppData> {
      const [projects, tasks, codes, entries, groups] = await Promise.all([
        client.from('projects').select('*').order('created_at'),
        client.from('tasks').select('*').order('position'),
        client.from('time_codes').select('*').order('created_at'),
        client.from('time_entries').select('*').order('date'),
        client.from('project_groups').select('*').order('position'),
      ])
      const ps = check(projects) as ProjectRow[]
      hasGroups = !groups.error
      const projectGroups = groups.error
        ? []
        : (groups.data as GroupRow[]).map((g) => ({ id: g.id, name: g.name, position: g.position ?? 0, collapsed: !!g.collapsed, createdAt: g.created_at }))
      // If the time-tracking database update hasn't been run yet, these tables don't exist.
      // Carry on without them so the board still loads.
      const timeCodes = codes.error ? [] : (codes.data as TimeCodeRow[]).map(codeFromRow)
      const timeEntries = entries.error ? [] : (entries.data as TimeEntryRow[]).map(entryFromRow)
      const ts = (check(tasks) as TaskRow[]).map(fromRow)

      // Pictures are stored privately, so we ask Supabase for temporary viewing links.
      const paths = ts.flatMap((t) => t.images.map((i) => i.src))
      if (paths.length) {
        const { data } = await client.storage.from(BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS)
        const byPath = new Map((data ?? []).map((d) => [d.path, d.signedUrl]))
        ts.forEach((t) => t.images.forEach((i) => (i.url = byPath.get(i.src) ?? undefined)))
      }

      return {
        projects: ps.map((p) => ({
          id: p.id,
          name: p.name,
          description: p.description ?? '',
          emoji: p.emoji || DEFAULT_PROJECT_EMOJI,
          timeCodeIds: p.time_code_ids ?? [],
          groupId: p.group_id ?? null,
          pinned: !!p.pinned,
          position: p.position ?? 0,
          createdAt: p.created_at,
        })),
        projectGroups,
        tasks: ts,
        timeCodes,
        timeEntries,
      }
    },
    async saveTask(task) {
      check(await client.from('tasks').upsert(toRow(task)))
    },
    async saveTasks(tasks) {
      if (tasks.length) check(await client.from('tasks').upsert(tasks.map(toRow)))
    },
    async deleteTask(id) {
      check(await client.from('tasks').delete().eq('id', id))
    },
    async saveProject(p: Project) {
      check(await client.from('projects').upsert(projectToRow(p)))
    },
    async saveProjects(ps) {
      if (ps.length) check(await client.from('projects').upsert(ps.map(projectToRow)))
    },
    async saveProjectGroups(gs) {
      if (!hasGroups) throw new Error('Groups need a quick database update first (migration 005_project_groups.sql).')
      if (gs.length) check(await client.from('project_groups').upsert(gs.map(groupToRow)))
    },
    async deleteProjectGroup(id) {
      check(await client.from('project_groups').delete().eq('id', id))
    },
    async deleteProject(id) {
      check(await client.from('projects').delete().eq('id', id))
    },
    async uploadImage(file): Promise<TaskImage> {
      const blob = await compressImage(file)
      const { data: user } = await client.auth.getUser()
      const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/jpeg' ? 'jpg' : (file.name.split('.').pop() ?? 'bin')
      const path = `${user.user?.id}/${newId()}.${ext}`
      check(await client.storage.from(BUCKET).upload(path, blob, { contentType: blob.type }))
      const { data } = await client.storage.from(BUCKET).createSignedUrl(path, SIGNED_URL_SECONDS)
      return { id: newId(), name: file.name || 'image', src: path, url: data?.signedUrl }
    },
    async deleteImage(image) {
      await client.storage.from(BUCKET).remove([image.src])
    },
    async saveTimeCodes(codes) {
      if (codes.length) check(await client.from('time_codes').upsert(codes.map(codeToRow)))
    },
    async deleteTimeCode(id) {
      check(await client.from('time_codes').delete().eq('id', id))
    },
    async saveTimeEntry(entry) {
      check(await client.from('time_entries').upsert(entryToRow(entry)))
    },
    async deleteTimeEntry(id) {
      check(await client.from('time_entries').delete().eq('id', id))
    },
  }
}
