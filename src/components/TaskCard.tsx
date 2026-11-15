import { CalendarDays, CheckSquare, Image as ImageIcon, Link2, AlignLeft, MessageSquare, Users } from 'lucide-react'
import { motion } from 'motion/react'
import type { Task } from '@/lib/types'
import { cn, formatDue, isOverdue } from '@/lib/utils'
import { useStore } from '@/state/store'
import { PriorityIcon } from './PriorityIcon'
import { EffortBadge } from './EffortBadge'
import { useFeature } from '@/state/features'
import { PriorityGuess } from './PriorityGuess'
import { effortGuess, priorityGuess } from '@/lib/estimate'

/** One card on the board. Only shows a summary; click it to see everything. */
export function TaskCard({ task, overlay }: { task: Task; overlay?: boolean }) {
  const { projects, updateTask } = useStore()
  const project = projects.find((p) => p.id === task.projectId)
  const cover = task.images[0]?.url
  const done = task.checklist.filter((c) => c.done).length
  const completed = task.status === 'completed'
  const overdue = task.dueDate && !completed && isOverdue(task.dueDate)
  useFeature('aiEstimates') // re-draw when AI estimates are switched on or off
  const guessedEffort = effortGuess(task)
  const guessedPriority = priorityGuess(task)
  const showEffort = useFeature('startHere').on && !!(task.effort || guessedEffort)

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
      {cover && <img src={cover} alt="" className="h-28 w-full object-cover" draggable={false} />}
      <div className="space-y-2 p-3">
        {project && (
          <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="text-xs leading-none">{project.emoji}</span>
            <span className="truncate">{project.name}</span>
          </div>
        )}
        <div className="flex items-start gap-2">
          <h3 className={cn('flex-1 text-sm leading-snug font-medium break-words', completed && 'text-muted-foreground line-through')}>
            {task.title}
          </h3>
          <PriorityIcon priority={task.priority} className="mt-0.5" />
          {guessedPriority && <PriorityGuess guess={guessedPriority} onConfirm={() => updateTask(task.id, { priority: guessedPriority })} />}
        </div>

        {task.tags.length > 0 && (
          <div className="flex flex-wrap gap-1">
            {task.tags.map((tag) => (
              <span key={tag} className="rounded bg-secondary px-1.5 py-0.5 text-[11px] text-secondary-foreground">
                {tag}
              </span>
            ))}
          </div>
        )}

        {(showEffort || task.dueDate || task.description || task.links.length > 0 || task.images.length > 0 || task.checklist.length > 0 || task.comments.length > 0 || task.stakeholders.length > 0) && (
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            {showEffort && (
              <EffortBadge
                effort={task.effort}
                guess={guessedEffort}
                onConfirm={guessedEffort ? () => updateTask(task.id, { effort: guessedEffort }) : undefined}
                className={cn(completed && 'opacity-60')}
              />
            )}
            {task.dueDate && (
              <span className={cn('flex items-center gap-1', overdue && 'font-medium text-destructive')}>
                <CalendarDays className="size-3.5" />
                {formatDue(task.dueDate)}
              </span>
            )}
            {task.description && <AlignLeft className="size-3.5" aria-label="Has description" />}
            {task.checklist.length > 0 && (
              <span className={cn('flex items-center gap-1', done === task.checklist.length && 'text-emerald-600 dark:text-emerald-400')}>
                <CheckSquare className="size-3.5" />
                {done}/{task.checklist.length}
              </span>
            )}
            {task.links.length > 0 && (
              <span className="flex items-center gap-1">
                <Link2 className="size-3.5" />
                {task.links.length}
              </span>
            )}
            {task.comments.length > 0 && (
              <span className="flex items-center gap-1" title={`${task.comments.length} comments`}>
                <MessageSquare className="size-3.5" />
                {task.comments.length}
              </span>
            )}
            {task.stakeholders.length > 0 && (
              <span className="flex items-center gap-1" title={task.stakeholders.join(', ')}>
                <Users className="size-3.5" />
                {task.stakeholders.length}
              </span>
            )}
            {task.images.length > 0 && (
              <span className="flex items-center gap-1">
                <ImageIcon className="size-3.5" />
                {task.images.length}
              </span>
            )}
          </div>
        )}
      </div>
    </motion.article>
  )
}
