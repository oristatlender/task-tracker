import { Clock, X } from 'lucide-react'
import { useState } from 'react'
import type { Task } from '@/lib/types'
import { codeName, dayLabel, friendly, todayISO, weekStart } from '@/lib/time'
import { useStore } from '@/state/store'
import { LogTime } from './LogTime'

/** The "Time" section inside a task: log time, see this week's total, and the entries so far. */
export function TaskTime({ task }: { task: Task }) {
  const { timeEntries, timeCodes, deleteTimeEntry } = useStore()
  const [showAll, setShowAll] = useState(false)
  const entries = timeEntries.filter((e) => e.taskId === task.id).sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
  const total = entries.reduce((s, e) => s + e.minutes, 0)
  const start = weekStart(todayISO())
  const thisWeek = entries.filter((e) => e.date >= start).reduce((s, e) => s + e.minutes, 0)
  const shown = showAll ? entries : entries.slice(0, 4)

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground [&_svg]:size-3.5">
        <Clock />
        Time
        {total > 0 && (
          <span className="font-normal tabular-nums">
            · {friendly(thisWeek)} this week{total !== thisWeek && `, ${friendly(total)} in all`}
          </span>
        )}
      </div>
      <LogTime task={task} />
      {entries.length > 0 && (
        <ul className="space-y-0.5 pt-1">
          {shown.map((e) => (
            <li key={e.id} className="group flex items-center gap-2 rounded-md px-1 py-0.5 text-xs hover:bg-accent/60">
              <span className="w-24 shrink-0 text-muted-foreground">{dayLabel(e.date)}</span>
              <span className="w-14 shrink-0 font-medium tabular-nums">{friendly(e.minutes)}</span>
              <span className="min-w-0 flex-1 truncate text-muted-foreground">{codeName(timeCodes.find((c) => c.id === e.codeId))}</span>
              <button
                onClick={() => deleteTimeEntry(e.id)}
                className="cursor-pointer rounded p-0.5 text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-destructive focus:opacity-100"
                aria-label="Remove this time"
                title="Remove this time"
              >
                <X className="size-3" />
              </button>
            </li>
          ))}
          {entries.length > 4 && (
            <li>
              <button onClick={() => setShowAll((v) => !v)} className="cursor-pointer px-1 text-xs text-muted-foreground hover:text-foreground">
                {showAll ? 'Show less' : `Show all ${entries.length}`}
              </button>
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
