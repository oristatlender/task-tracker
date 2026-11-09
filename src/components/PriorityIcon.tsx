import { AlertCircle, SignalHigh, SignalLow, SignalMedium } from 'lucide-react'
import type { Priority } from '@/lib/types'
import { cn } from '@/lib/utils'

export function PriorityIcon({ priority, className }: { priority: Priority; className?: string }) {
  const c = cn('size-4 shrink-0', className)
  switch (priority) {
    case 'urgent':
      return <AlertCircle className={cn(c, 'text-red-500')} aria-label="Urgent" />
    case 'high':
      return <SignalHigh className={cn(c, 'text-orange-500')} aria-label="High priority" />
    case 'medium':
      return <SignalMedium className={cn(c, 'text-yellow-600 dark:text-yellow-400')} aria-label="Medium priority" />
    case 'low':
      return <SignalLow className={cn(c, 'text-muted-foreground')} aria-label="Low priority" />
    default:
      return null
  }
}
