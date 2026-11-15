import { effortInfo, type Effort } from '@/lib/types'
import { cn } from '@/lib/utils'

/** A small outlined T-shirt size label, like "M". Shows nothing for tasks without a size. */
export function EffortBadge({ effort, withHint, className }: { effort: Effort | null; withHint?: boolean; className?: string }) {
  const e = effortInfo(effort)
  if (!e) return null
  return (
    <span
      title={`Effort: ${e.label}, ${e.hint}`}
      className={cn('inline-flex h-5 shrink-0 items-center rounded border bg-background px-1.5 text-[11px] font-semibold tracking-wide text-foreground/80', className)}
    >
      {e.label}
      {withHint && <span className="ml-1 font-normal text-muted-foreground">· {e.hint}</span>}
    </span>
  )
}
