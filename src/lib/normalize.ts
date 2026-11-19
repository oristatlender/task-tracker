import { DEFAULT_PROJECT_EMOJI, type AppData } from './types'

type MaybeOld = Omit<AppData, 'timeCodes' | 'timeEntries' | 'projectGroups'> & Partial<Pick<AppData, 'timeCodes' | 'timeEntries' | 'projectGroups'>>

/** Fill in fields that older saved data (or old backups) didn't have yet. */
export function normalize(d: MaybeOld): AppData {
  return {
    projects: d.projects.map((p) => ({
      ...p,
      emoji: p.emoji || DEFAULT_PROJECT_EMOJI,
      description: p.description ?? '',
      timeCodeIds: p.timeCodeIds ?? [],
      groupId: p.groupId ?? null,
      pinned: !!p.pinned,
      position: p.position ?? 0,
    })),
    projectGroups: (d.projectGroups ?? []).map((g) => ({ ...g, collapsed: !!g.collapsed, position: g.position ?? 0 })),
    tasks: d.tasks.map((t) => ({
      ...t,
      effort: t.effort ?? null,
      tags: t.tags ?? [],
      stakeholders: t.stakeholders ?? [],
      links: t.links ?? [],
      images: t.images ?? [],
      checklist: t.checklist ?? [],
      comments: t.comments ?? [],
      timeCodeIds: t.timeCodeIds ?? [],
    })),
    timeCodes: (d.timeCodes ?? []).map((c) => ({ ...c, archived: !!c.archived })),
    timeEntries: d.timeEntries ?? [],
  }
}
