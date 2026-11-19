import type { Project, ProjectGroup } from './types'

/*
  How projects are laid out in the sidebar.

  The sidebar is a stack of "sections":
    1. Pinned      – projects you've pinned (only shown when there are some)
    2. Projects    – everything that isn't in a group
    3. Your groups – one section per group, in the order you've dragged them into

  Each section is just a list of project ids, top to bottom. The store saves a project's
  section and spot by writing its `pinned`, `groupId` and `position` fields.
*/
export const PINNED = 'pinned'
export const UNGROUPED = 'ungrouped'

export type Sections = Record<string, string[]>

const byPosition = <T extends { position: number; createdAt: string }>(a: T, b: T) => a.position - b.position || a.createdAt.localeCompare(b.createdAt)

export const sortGroups = (groups: ProjectGroup[]) => [...groups].sort(byPosition)

/** Which section a project shows in. A project whose group was deleted falls back to "Projects". */
export function sectionOf(p: Project, groupIds: Set<string>): string {
  if (p.pinned) return PINNED
  return p.groupId && groupIds.has(p.groupId) ? p.groupId : UNGROUPED
}

export function projectSections(projects: Project[], groups: ProjectGroup[]): Sections {
  const groupIds = new Set(groups.map((g) => g.id))
  const sections: Sections = { [PINNED]: [], [UNGROUPED]: [] }
  groups.forEach((g) => (sections[g.id] = []))
  ;[...projects].sort(byPosition).forEach((p) => sections[sectionOf(p, groupIds)].push(p.id))
  return sections
}

/** All projects in the order the sidebar shows them. Other project pickers use this too, so the order matches everywhere. */
export function sidebarOrder(projects: Project[], groups: ProjectGroup[]): Project[] {
  const sections = projectSections(projects, groups)
  const byId = new Map(projects.map((p) => [p.id, p]))
  return [PINNED, UNGROUPED, ...sortGroups(groups).map((g) => g.id)].flatMap((s) => sections[s].map((id) => byId.get(id)!))
}
