import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { DEFAULT_PROJECT_EMOJI, type AppData, type Project, type Task, type TaskImage } from '../types'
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
  ai_guess: Task['aiGuess']
  due_date: string | null
  tags: string[]
  stakeholders: string[]
  links: Task['links']
  images: TaskImage[]
  checklist: Task['checklist']
  comments: Task['comments']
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
  ai_guess: t.aiGuess,
  due_date: t.dueDate,
  tags: t.tags,
  stakeholders: t.stakeholders,
  links: t.links,
  images: t.images.map(({ url: _u, ...rest }) => rest),
  checklist: t.checklist,
  comments: t.comments,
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
  aiGuess: r.ai_guess ?? null,
  dueDate: r.due_date,
  tags: r.tags ?? [],
  stakeholders: r.stakeholders ?? [],
  links: r.links ?? [],
  images: r.images ?? [],
  checklist: r.checklist ?? [],
  comments: r.comments ?? [],
  position: r.position,
  createdAt: r.created_at,
  updatedAt: r.updated_at,
})

function check<T>(res: { data: T; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message)
  return res.data
}

export function createSupabaseBackend(client: SupabaseClient): StorageBackend {
  return {
    kind: 'supabase',
    async load(): Promise<AppData> {
      const [projects, tasks] = await Promise.all([
        client.from('projects').select('*').order('created_at'),
        client.from('tasks').select('*').order('position'),
      ])
      const ps = check(projects) as Array<{ id: string; name: string; description: string; emoji: string | null; created_at: string }>
      const ts = (check(tasks) as TaskRow[]).map(fromRow)

      // Pictures are stored privately, so we ask Supabase for temporary viewing links.
      const paths = ts.flatMap((t) => t.images.map((i) => i.src))
      if (paths.length) {
        const { data } = await client.storage.from(BUCKET).createSignedUrls(paths, SIGNED_URL_SECONDS)
        const byPath = new Map((data ?? []).map((d) => [d.path, d.signedUrl]))
        ts.forEach((t) => t.images.forEach((i) => (i.url = byPath.get(i.src) ?? undefined)))
      }

      return {
        projects: ps.map((p) => ({ id: p.id, name: p.name, description: p.description ?? '', emoji: p.emoji || DEFAULT_PROJECT_EMOJI, createdAt: p.created_at })),
        tasks: ts,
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
      check(
        await client
          .from('projects')
          .upsert({ id: p.id, name: p.name, description: p.description, emoji: p.emoji, created_at: p.createdAt }),
      )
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
  }
}
