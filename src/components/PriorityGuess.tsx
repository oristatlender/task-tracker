import { PRIORITIES, type Priority } from '@/lib/types'
import { cn } from '@/lib/utils'
import { PriorityIcon } from './PriorityIcon'

/** Claude's priority guess: the usual icon, faded, in a dashed outline. One click confirms it. */
export function PriorityGuess({ guess, onConfirm, className }: { guess: Priority | null; onConfirm?: () => void; className?: string }) {
  if (!guess || guess === 'none') return null
  const label = PRIORITIES.find((p) => p.id === guess)?.label
  const title = `Claude’s guess: ${label} priority${onConfirm ? '. Click to confirm.' : ''}`
  return (
    <button
      type="button"
      title={title}
      aria-label={title}
      disabled={!onConfirm}
      onPointerDown={(ev) => ev.stopPropagation()}
      onClick={(ev) => {
        ev.stopPropagation()
        onConfirm?.()
      }}
      className={cn(
        'inline-flex h-5 shrink-0 items-center gap-0.5 rounded border border-dashed px-1 text-[11px] text-muted-foreground opacity-70 enabled:cursor-pointer enabled:hover:border-solid enabled:hover:opacity-100',
        className,
      )}
    >
      ~<PriorityIcon priority={guess} className="size-3.5" />
    </button>
  )
}
