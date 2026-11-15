import type { Priority } from '@/lib/types'
import { cn } from '@/lib/utils'

/*
  A small, softly tinted word showing a task's priority, in the same style as the column labels.
  Low is plain grey so only the levels that matter catch the eye. "No priority" shows nothing.
*/
const STYLES: Record<Exclude<Priority, 'none'>, { label: string; className: string }> = {
  urgent: { label: 'Urgent', className: 'bg-red-500/12 text-red-700 dark:bg-red-500/18 dark:text-red-300' },
  high: { label: 'High', className: 'bg-orange-500/12 text-orange-700 dark:bg-orange-500/18 dark:text-orange-300' },
  medium: { label: 'Medium', className: 'bg-amber-400/20 text-amber-700 dark:bg-yellow-500/15 dark:text-yellow-300' },
  low: { label: 'Low', className: 'bg-secondary text-muted-foreground' },
}

export function PriorityTag({ priority, className }: { priority: Priority; className?: string }) {
  if (priority === 'none') return null
  const s = STYLES[priority]
  return (
    <span
      title={`${s.label} priority`}
      className={cn('inline-flex h-5 shrink-0 items-center rounded-md px-1.5 text-[11px] font-semibold', s.className, className)}
    >
      {s.label}
    </span>
  )
}
