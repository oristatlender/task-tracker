import { X } from 'lucide-react'
import type { TimeCode } from '@/lib/types'
import { codeDetails, codeName } from '@/lib/time'
import { useStore } from '@/state/store'
import { Label, Select } from '../ui/input'

/**
 * Pick which time codes something uses. Shows the chosen codes as chips,
 * with a dropdown underneath to add another. Used on tasks and on projects.
 */
export function TimeCodesField({
  label,
  value,
  onChange,
  hint,
}: {
  label: string
  value: string[]
  onChange: (ids: string[]) => void
  hint?: string
}) {
  const { timeCodes } = useStore()
  const chosen = value.map((id) => timeCodes.find((c) => c.id === id)).filter((c): c is TimeCode => !!c)
  const available = timeCodes.filter((c) => !c.archived && !value.includes(c.id))

  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {chosen.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {chosen.map((c, i) => (
            <span
              key={c.id}
              title={codeDetails(c) + (i === 0 && chosen.length > 1 ? '\n\nUsed first when you log time' : '')}
              className="flex max-w-full items-center gap-1 rounded bg-secondary py-0.5 pr-1 pl-1.5 text-xs"
            >
              <span className="truncate">{codeName(c)}</span>
              {c.archived && <span className="text-muted-foreground">(archived)</span>}
              <button
                onClick={() => onChange(value.filter((x) => x !== c.id))}
                className="cursor-pointer text-muted-foreground hover:text-foreground"
                aria-label={`Remove ${codeName(c)}`}
              >
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      {timeCodes.length === 0 ? (
        <p className="text-[11px] text-muted-foreground">Add your codes in Settings → Time tracking first.</p>
      ) : (
        available.length > 0 && (
          <Select value="" onChange={(e) => e.target.value && onChange([...value, e.target.value])} className="h-8 text-muted-foreground">
            <option value="">{chosen.length ? 'Add another code…' : 'Choose a code…'}</option>
            {available.map((c) => (
              <option key={c.id} value={c.id}>
                {codeName(c)}
              </option>
            ))}
          </Select>
        )
      )}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  )
}
