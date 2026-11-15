import { effortInfo, type Effort } from '@/lib/types'
import { cn } from '@/lib/utils'

/**
 * A small outlined T-shirt size label, like "M". Shows nothing for tasks without a size.
 * If there's no size but Claude has a guess, it shows the guess faded with a dashed outline, like "~M".
 * Pass `onConfirm` to make the guess clickable: one click turns it into your own value.
 */
export function EffortBadge({
  effort,
  guess,
  withHint,
  onConfirm,
  className,
}: {
  effort: Effort | null
  guess?: Effort | null
  withHint?: boolean
  onConfirm?: () => void
  className?: string
}) {
  const e = effortInfo(effort)
  const g = !e ? effortInfo(guess ?? null) : null
  if (!e && !g) return null
  const base = 'inline-flex h-5 shrink-0 items-center rounded border px-1.5 text-[11px] font-semibold tracking-wide'
  if (e)
    return (
      <span title={`Effort: ${e.label}, ${e.hint}`} className={cn(base, 'bg-background text-foreground/80', className)}>
        {e.label}
        {withHint && <span className="ml-1 font-normal text-muted-foreground">· {e.hint}</span>}
      </span>
    )
  const content = (
    <>
      ~{g!.label}
      {withHint && <span className="ml-1 font-normal">· {g!.hint}, Claude’s guess</span>}
    </>
  )
  const guessClass = cn(base, 'border-dashed bg-transparent text-muted-foreground/80', className)
  const title = `Claude’s guess: ${g!.label} (${g!.hint})${onConfirm ? '. Click to confirm.' : ''}`
  return onConfirm ? (
    <button
      type="button"
      title={title}
      aria-label={title}
      onPointerDown={(ev) => ev.stopPropagation()}
      onClick={(ev) => {
        ev.stopPropagation()
        onConfirm()
      }}
      className={cn(guessClass, 'cursor-pointer hover:border-solid hover:text-foreground')}
    >
      {content}
    </button>
  ) : (
    <span title={title} className={guessClass}>
      {content}
    </span>
  )
}
