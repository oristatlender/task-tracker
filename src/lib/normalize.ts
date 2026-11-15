import { DEFAULT_PROJECT_EMOJI, type AppData } from './types'

/** Fill in fields that older saved data (or old backups) didn't have yet. */
export function normalize(d: AppData): AppData {
  return {
    projects: d.projects.map((p) => ({ ...p, emoji: p.emoji || DEFAULT_PROJECT_EMOJI, description: p.description ?? '' })),
    tasks: d.tasks.map((t) => ({
      ...t,
      effort: t.effort ?? null,
      aiGuess: t.aiGuess ?? null,
      tags: t.tags ?? [],
      stakeholders: t.stakeholders ?? [],
      links: t.links ?? [],
      images: t.images ?? [],
      checklist: t.checklist ?? [],
      comments: t.comments ?? [],
    })),
  }
}
