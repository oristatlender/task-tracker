import type { AppData, Project, ProjectGroup, Task, TimeCode, TimeEntry } from './types'
import { blobToDataUrl } from './utils'

/*
  Backups are a single .json file with all your projects and tasks (pictures included).
  Handy for safekeeping, and for moving from browser storage to the hosted database.
*/
export async function exportBackup(
  projects: Project[],
  tasks: Task[],
  timeCodes: TimeCode[] = [],
  timeEntries: TimeEntry[] = [],
  projectGroups: ProjectGroup[] = [],
) {
  const withImages = await Promise.all(
    tasks.map(async (t) => ({
      ...t,
      images: await Promise.all(
        t.images.map(async ({ url, ...img }) => {
          if (img.src.startsWith('data:') || !url) return img
          try {
            return { ...img, src: await blobToDataUrl(await (await fetch(url)).blob()) }
          } catch {
            return img
          }
        }),
      ),
    })),
  )
  const data: AppData & { version: number; exportedAt: string } = {
    version: 1,
    exportedAt: new Date().toISOString(),
    projects,
    projectGroups,
    tasks: withImages,
    timeCodes,
    timeEntries,
  }
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `tasks-backup-${new Date().toISOString().slice(0, 10)}.json`
  a.click()
  URL.revokeObjectURL(a.href)
}

export async function readBackup(file: File): Promise<AppData> {
  const data = JSON.parse(await file.text())
  if (!Array.isArray(data?.projects) || !Array.isArray(data?.tasks)) throw new Error('Not a task backup file')
  return { projects: data.projects, projectGroups: data.projectGroups ?? [], tasks: data.tasks, timeCodes: data.timeCodes ?? [], timeEntries: data.timeEntries ?? [] }
}
