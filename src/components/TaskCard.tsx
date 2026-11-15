import { CalendarDays, CheckSquare, Link2, MessageSquare, Users } from 'lucide-react'
import { motion } from 'motion/react'
import type { Task } from '@/lib/types'
import { cn, formatDue, isOverdue } from '@/lib/utils'
import { useStore } from '@/state/store'
import { PriorityTag } from './PriorityTag'
import { htmlToText } from './RichText'
import { EffortBadge } from './EffortBadge'
import { useFeature } from '@/state/features'
import { useCardView } from '@/state/cardView'

/** One card on the board. Only shows a summary; click it to see everything. */
export function TaskCard({ task, overlay }: { task: Task; overlay?: boolean }) {
  const { projects } = useStore()
  const project = projects.find((p) => p.id === task.projectId)
  const cover = task.images[0]?.url
  const done = task.checklist.filter((c) => c.done).length
  const completed = task.status === 'completed'
  const overdue = task.dueDate && !completed && isOverdue(task.dueDate)
  const { fields } = useCardView()
  const has = (f: (typeof fields)[number]) => fields.includes(f)
  const sizesOn = useFeature('startHere').on
  // Only project and/or priority picked: a slimmer card with the priority tag beside the title.
  const compact = fields.every((f) => f === 'project' || f === 'priority')
  const showEffort = has('effort') && sizesOn && !!task.effort
  const showPriority = has('priority') && task.priority !== 'none'
  const notes = has('notes') && task.description ? htmlToText(task.description) : ''
  const show = {
    due: has('due') && !!task.dueDate,
    checklist: has('checklist') && task.checklist.length > 0,
    links: has('links') && task.links.length > 0,
    comments: has('comments') && task.comments.length > 0,
    people: has('people') && task.stakeholders.length > 0,
  }
  const hasMeta = showPriority || showEffort || Object.values(show).some(Boolean)

  return (
    <motion.article
      initial={overlay ? false : { opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0, rotate: overlay ? 1.5 : 0, scale: overlay ? 1.02 : 1 }}
      transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
      className={cn(
        'group cursor-pointer overflow-hidden rounded-lg border bg-card text-card-foreground shadow-xs transition-shadow hover:shadow-md',
        overlay && 'cursor-grabbing shadow-xl',
      )}
    >
      {cover && has('cover') && <img src={cover} alt="" className="h-28 w-full object-cover" draggable={false} />}
      <div className={cn(compact ? 'space-y-0.5 px-3 py-2' : 'space-y-2 p-3')}>
        {project && has('project') && (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            {!compact && <span className="text-xs leading-none">{project.emoji}</span>}
            <span className="truncate">{project.name}</span>
          </div>
        )}
        <div className="flex items-start gap-2">
          <h3 className={cn('flex-1 text-sm leading-snug font-medium break-words', completed && 'text-muted-foreground line-through')}>
            {task.title}
          </h3>
          {compact && <PriorityTag priority={task.priority} />}
        </div>

        {notes && <p className="-mt-1 line-clamp-2 text-xs leading-relaxed text-muted-foreground">{notes}</p>}

        {has('tags') && task.tags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {task.tags.map((tag) => (
              <span key={tag} className="rounded bg-secondary px-1.5 py-0.5 text-[11px] text-secondary-foreground">
                {tag}
              </span>
            ))}
          </div>
        )}

        {!compact && hasMeta && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {showPriority && <PriorityTag priority={task.priority} className={cn('-mr-1.5', completed && 'opacity-60')} />}
            {showEffort && <EffortBadge effort={task.effort} className={cn(completed && 'opacity-60')} />}
            {show.due && (
              <span className={cn('flex items-center gap-1', overdue && 'font-medium text-destructive')}>
                <CalendarDays className="size-3.5" />
                {formatDue(task.dueDate!)}
              </span>
            )}
            {show.checklist && (
              <span className={cn('flex items-center gap-1', done === task.checklist.length && 'text-emerald-600 dark:text-emerald-400')}>
                <CheckSquare className="size-3.5" />
                {done}/{task.checklist.length}
              </span>
            )}
            {show.links && (
              <span className="flex items-center gap-1">
                <Link2 className="size-3.5" />
                {task.links.length}
              </span>
            )}
            {show.comments && (
              <span className="flex items-center gap-1" title={`${task.comments.length} comments`}>
                <MessageSquare className="size-3.5" />
                {task.comments.length}
              </span>
            )}
            {show.people && (
              <span className="flex items-center gap-1" title={task.stakeholders.join(', ')}>
                <Users className="size-3.5" />
                {task.stakeholders.length}
              </span>
            )}
          </div>
        )}
      </div>
    </motion.article>
  )
}
