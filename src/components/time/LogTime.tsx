import { Undo2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { Task, TimeCode, TimeEntry } from '@/lib/types'
import { QUICK_AMOUNTS, codeName, dayLabel, friendly, parseDuration, roundUp, todayISO } from '@/lib/time'
import { cn } from '@/lib/utils'
import { useStore } from '@/state/store'
import { Button } from '../ui/button'
import { Input, Select } from '../ui/input'

/** "today", "yesterday" or "Mon, 11/16". */
const when = (iso: string) => {
  const l = dayLabel(iso)
  return l === 'Today' || l === 'Yesterday' ? l.toLowerCase() : l
}

const LAST_CODE_KEY = 'time:last-code'

function readLastCode() {
  try {
    return localStorage.getItem(LAST_CODE_KEY) ?? ''
  } catch {
    return ''
  }
}

/*
  The quick "I spent an hour on this" control.
  Pick the code (a task's own codes come first), the day (today unless you change it),
  then tap an amount or type one. Everything is rounded up to the next 15 minutes.
*/
export function LogTime({
  task,
  note,
  onLogged,
  className,
}: {
  /** The task the time is for. Leave empty for meetings, admin and other time that isn't a task. */
  task?: Task | null
  /** Saved with the entry. Used for time that isn't on a task ("Design critique"). */
  note?: string
  onLogged?: (e: TimeEntry) => void
  className?: string
}) {
  const { timeCodes, logTime, deleteTimeEntry, updateTask } = useStore()
  const active = timeCodes.filter((c) => !c.archived)
  const taskCodes = (task?.timeCodeIds ?? []).map((id) => timeCodes.find((c) => c.id === id)).filter((c): c is TimeCode => !!c)
  const otherCodes = active.filter((c) => !taskCodes.includes(c))

  const [picked, setPicked] = useState<string | null>(null)
  // The task's first code, or the code you used last, unless you've picked one.
  const fallback = taskCodes[0]?.id ?? (active.some((c) => c.id === readLastCode()) ? readLastCode() : (active[0]?.id ?? ''))
  const codeId = picked ?? fallback
  const [date, setDate] = useState(todayISO)
  const [custom, setCustom] = useState('')
  const [customError, setCustomError] = useState('')
  const [last, setLast] = useState<{ entry: TimeEntry; rounded: boolean } | null>(null)

  // The "Logged · Undo" note fades after a few seconds.
  useEffect(() => {
    if (!last) return
    const t = setTimeout(() => setLast(null), 6000)
    return () => clearTimeout(t)
  }, [last])

  const log = (rawMinutes: number) => {
    const minutes = roundUp(rawMinutes)
    const entry = logTime({ date, minutes, codeId: codeId || null, taskId: task?.id ?? null, note: (note ?? '').trim() })
    try {
      if (codeId) localStorage.setItem(LAST_CODE_KEY, codeId)
    } catch {
      /* ignore */
    }
    // Logging against a code the task doesn't have yet adds it to the task, so next time it's the default.
    if (task && codeId && !task.timeCodeIds.includes(codeId)) updateTask(task.id, { timeCodeIds: [...task.timeCodeIds, codeId] })
    setLast({ entry, rounded: minutes !== rawMinutes })
    onLogged?.(entry)
  }

  const submitCustom = (e: React.FormEvent) => {
    e.preventDefault()
    const m = parseDuration(custom)
    if (!m || m <= 0) return setCustomError('Try something like 45m, 1:30 or 1.5')
    if (m > 24 * 60) return setCustomError("That's more than a day")
    setCustomError('')
    setCustom('')
    log(m)
  }

  return (
    <div className={cn('space-y-2', className)}>
      <div className="flex flex-wrap gap-2">
        <Select value={codeId} onChange={(e) => setPicked(e.target.value)} className="h-8 min-w-0 flex-1 basis-40" aria-label="Time code">
          {active.length === 0 && <option value="">No code (add codes in Settings)</option>}
          {taskCodes.length > 0 ? (
            <>
              <optgroup label="This task's codes">
                {taskCodes.map((c) => (
                  <option key={c.id} value={c.id}>
                    {codeName(c)}
                  </option>
                ))}
              </optgroup>
              {otherCodes.length > 0 && (
                <optgroup label="Other codes">
                  {otherCodes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {codeName(c)}
                    </option>
                  ))}
                </optgroup>
              )}
            </>
          ) : (
            active.map((c) => (
              <option key={c.id} value={c.id}>
                {codeName(c)}
              </option>
            ))
          )}
        </Select>
        <Input
          type="date"
          value={date}
          max={todayISO()}
          onChange={(e) => e.target.value && setDate(e.target.value)}
          className="h-8 w-auto basis-36"
          aria-label="Day"
          title="Which day the time was spent"
        />
      </div>

      <div className="flex flex-wrap items-center gap-1.5">
        {QUICK_AMOUNTS.map((m) => (
          <Button key={m} size="xs" variant="outline" onClick={() => log(m)} title={`Log ${friendly(m)} for ${when(date)}`}>
            +{friendly(m)}
          </Button>
        ))}
        <form onSubmit={submitCustom} className="flex items-center gap-1.5">
          <Input
            value={custom}
            onChange={(e) => (setCustom(e.target.value), setCustomError(''))}
            placeholder="Other, e.g. 1:30"
            className="h-7 w-32 text-xs"
            aria-label="Other amount"
          />
          <Button type="submit" size="xs" variant="secondary" disabled={!custom.trim()}>
            Add
          </Button>
        </form>
      </div>

      {customError && <p className="text-xs text-destructive">{customError}</p>}
      {last && (
        <p role="status" className="flex items-center gap-2 text-xs text-muted-foreground">
          <span>
            Logged <b className="text-foreground">{friendly(last.entry.minutes)}</b> for {when(last.entry.date)}
            {last.rounded && ' (rounded up to the next 15 min)'}
          </span>
          <button
            onClick={() => (deleteTimeEntry(last.entry.id), setLast(null))}
            className="flex cursor-pointer items-center gap-1 rounded px-1 text-foreground hover:bg-accent"
          >
            <Undo2 className="size-3" /> Undo
          </button>
        </p>
      )}
    </div>
  )
}
