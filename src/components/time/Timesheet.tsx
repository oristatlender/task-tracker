import { ChevronLeft, ChevronRight, Clock, Download, Menu as MenuIcon, Plus, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import type { TimeCode } from '@/lib/types'
import {
  WEEK_TARGET_MINUTES,
  addDays,
  codeDetails,
  codeName,
  dayLabel,
  downloadFile,
  friendly,
  fromISO,
  hm,
  rowTitle,
  summarize,
  todayISO,
  weekCsv,
  weekDays,
  weekStart,
  type SummaryRow,
} from '@/lib/time'
import { cn } from '@/lib/utils'
import { useStore } from '@/state/store'
import { Button } from '../ui/button'
import { QuickLogDialog } from './QuickLogDialog'

/*
  The Timesheet page: one Sunday-to-Saturday week at a time.
  "By code" is laid out like your work timesheet (one row per code), so you can copy across.
  "By task" shows where the time went. Export saves both to a CSV file.
*/
export function Timesheet({ onOpenTask, onOpenNav }: { onOpenTask: (id: string) => void; onOpenNav: () => void }) {
  const { timeEntries, timeCodes, tasks, projects, deleteTimeEntry } = useStore()
  const [start, setStart] = useState(() => weekStart(todayISO()))
  const [view, setView] = useState<'code' | 'task'>('code')
  const [logOpen, setLogOpen] = useState(false)
  const days = useMemo(() => weekDays(start), [start])
  const today = todayISO()
  const isThisWeek = start === weekStart(today)

  const weekEntries = useMemo(() => timeEntries.filter((e) => e.date >= days[0] && e.date <= days[6]), [timeEntries, days])
  const byCode = useMemo(() => summarize(weekEntries, days, tasks, timeCodes, true), [weekEntries, days, tasks, timeCodes])
  const byTask = useMemo(() => summarize(weekEntries, days, tasks, timeCodes), [weekEntries, days, tasks, timeCodes])
  const dayTotals = days.map((_, i) => byCode.reduce((s, r) => s + r.days[i], 0))
  const total = dayTotals.reduce((a, b) => a + b, 0)
  const short = WEEK_TARGET_MINUTES - total

  const range = `${fromISO(days[0]).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })} – ${fromISO(days[6]).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}`

  return (
    <div className="flex h-full min-w-0 flex-col">
      <header className="flex flex-wrap items-center gap-3 px-4 pt-4 pb-3 md:px-6 md:pt-5">
        <Button variant="ghost" size="icon" className="md:hidden" onClick={onOpenNav} aria-label="Open menu">
          <MenuIcon />
        </Button>
        <div className="min-w-0 flex-1">
          <h1 className="truncate text-xl font-semibold tracking-tight">Timesheet</h1>
          <div className="mt-1 flex flex-wrap items-center gap-1 text-sm">
            <Button variant="ghost" size="icon-sm" onClick={() => setStart(addDays(start, -7))} aria-label="Previous week">
              <ChevronLeft />
            </Button>
            <span className="min-w-44 text-center font-medium tabular-nums">{range}</span>
            <Button variant="ghost" size="icon-sm" onClick={() => setStart(addDays(start, 7))} aria-label="Next week">
              <ChevronRight />
            </Button>
            {!isThisWeek && (
              <Button variant="ghost" size="xs" onClick={() => setStart(weekStart(today))}>
                This week
              </Button>
            )}
          </div>
        </div>
        <Button variant="outline" onClick={() => downloadFile(`timesheet-${days[0]}.csv`, weekCsv(start, timeEntries, tasks, projects, timeCodes))} disabled={!weekEntries.length}>
          <Download /> Export CSV
        </Button>
        <Button onClick={() => setLogOpen(true)}>
          <Plus /> Log time
        </Button>
      </header>

      <div className="scroll-thin min-h-0 flex-1 space-y-5 overflow-y-auto px-4 pb-8 md:px-6">
        {/* Progress toward 40 hours */}
        <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-lg border bg-card p-4">
          <div>
            <div className="text-2xl font-semibold tabular-nums">
              {hm(total)} <span className="text-base font-normal text-muted-foreground">of {hm(WEEK_TARGET_MINUTES)}</span>
            </div>
          </div>
          <div className="h-2 min-w-40 flex-1 overflow-hidden rounded-full bg-secondary">
            <div className={cn('h-full rounded-full transition-all', short > 0 ? 'bg-amber-500' : 'bg-emerald-500')} style={{ width: `${Math.min(100, (total / WEEK_TARGET_MINUTES) * 100)}%` }} />
          </div>
          <span
            className={cn(
              'rounded-full px-2.5 py-0.5 text-sm font-medium',
              short > 0 ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300' : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300',
            )}
          >
            {short > 0 ? `Short by ${hm(short)}` : '40 hours reached'}
          </span>
        </div>

        {/* By code / By task */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div role="radiogroup" className="flex rounded-lg bg-secondary p-0.5">
            {(
              [
                ['code', 'By code'],
                ['task', 'By task'],
              ] as const
            ).map(([v, label]) => (
              <button
                key={v}
                role="radio"
                aria-checked={view === v}
                onClick={() => setView(v)}
                className={cn(
                  'cursor-pointer rounded-md px-3 py-1 text-sm transition-colors',
                  view === v ? 'bg-background font-medium text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                {label}
              </button>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{view === 'code' ? 'One row per timesheet line, ready to copy across.' : 'Where your time went, task by task.'}</p>
        </div>

        {weekEntries.length === 0 ? (
          <div className="rounded-lg border border-dashed p-8 text-center text-sm text-muted-foreground">
            <Clock className="mx-auto mb-2 size-5" />
            No time logged {isThisWeek ? 'this week yet' : 'this week'}. Use <b className="text-foreground">Log time</b> above, or the Time section inside any task.
          </div>
        ) : (
          <div className="scroll-thin overflow-x-auto rounded-lg border">
            <table className="w-full min-w-[720px] border-collapse text-sm">
              <thead>
                <tr className="bg-secondary/60 text-xs">
                  <th className="px-3 py-2 text-left font-medium">{view === 'code' ? 'Code' : 'Task'}</th>
                  {days.map((d) => (
                    <th key={d} className={cn('w-16 px-1 py-2 text-center font-medium', d === today && 'text-foreground', isWeekend(d) && 'text-muted-foreground')}>
                      {fromISO(d).toLocaleDateString(undefined, { weekday: 'short' })}
                      <div className="font-normal text-muted-foreground tabular-nums">{fromISO(d).toLocaleDateString(undefined, { month: 'numeric', day: 'numeric' })}</div>
                    </th>
                  ))}
                  <th className="w-20 px-3 py-2 text-right font-medium">Total</th>
                </tr>
              </thead>
              <tbody>
                {(view === 'code' ? byCode : byTask).map((r) => (
                  <tr key={r.key} className="border-t align-top">
                    <td className="px-3 py-2">{view === 'code' ? <CodeCell code={r.code} /> : <TaskCell row={r} onOpenTask={onOpenTask} />}</td>
                    {r.days.map((m, i) => (
                      <td key={i} className={cn('px-1 py-2 text-center tabular-nums', !m && 'text-muted-foreground/40', isWeekend(days[i]) && 'bg-secondary/20')}>
                        {m ? hm(m) : '–'}
                      </td>
                    ))}
                    <td className="px-3 py-2 text-right font-medium tabular-nums">{hm(r.total)}</td>
                  </tr>
                ))}
                <tr className="border-t bg-secondary/40 font-medium">
                  <td className="px-3 py-2">Total</td>
                  {dayTotals.map((m, i) => (
                    <td key={i} className={cn('px-1 py-2 text-center tabular-nums', !m && 'text-muted-foreground/40')}>
                      {m ? hm(m) : '–'}
                    </td>
                  ))}
                  <td className="px-3 py-2 text-right tabular-nums">{hm(total)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        )}

        {/* Every entry, day by day, so you can spot and fix mistakes. */}
        {weekEntries.length > 0 && (
          <div className="space-y-3">
            <h2 className="text-sm font-semibold">Entries</h2>
            {days
              .filter((d) => weekEntries.some((e) => e.date === d))
              .map((d) => {
                const list = weekEntries.filter((e) => e.date === d).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
                return (
                  <div key={d}>
                    <div className="flex items-baseline justify-between border-b pb-1 text-xs text-muted-foreground">
                      <span className="font-medium text-foreground">{dayLabel(d, 'long')}</span>
                      <span className="tabular-nums">{friendly(list.reduce((s, e) => s + e.minutes, 0))}</span>
                    </div>
                    <ul>
                      {list.map((e) => {
                        const task = tasks.find((t) => t.id === e.taskId)
                        return (
                          <li key={e.id} className="group flex items-center gap-3 py-1.5 text-sm">
                            <span className="w-16 shrink-0 font-medium tabular-nums">{friendly(e.minutes)}</span>
                            <span className="min-w-0 flex-1 truncate">
                              {task ? (
                                <button onClick={() => onOpenTask(task.id)} className="cursor-pointer hover:underline">
                                  {task.title}
                                </button>
                              ) : (
                                e.note || <span className="text-muted-foreground">Other time</span>
                              )}
                            </span>
                            <span className="hidden max-w-48 shrink-0 truncate text-xs text-muted-foreground sm:block">{codeName(timeCodes.find((c) => c.id === e.codeId))}</span>
                            <button
                              onClick={() => deleteTimeEntry(e.id)}
                              className="cursor-pointer rounded p-1 text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-destructive focus:opacity-100"
                              aria-label="Remove this time"
                              title="Remove this time"
                            >
                              <X className="size-3.5" />
                            </button>
                          </li>
                        )
                      })}
                    </ul>
                  </div>
                )
              })}
          </div>
        )}
      </div>

      <QuickLogDialog open={logOpen} onOpenChange={setLogOpen} />
    </div>
  )
}

const isWeekend = (iso: string) => [0, 6].includes(fromISO(iso).getDay())

/** A code shown the way the timesheet lists it: nickname, then the four parts. */
function CodeCell({ code }: { code: TimeCode | undefined }) {
  if (!code) return <span className="text-muted-foreground">No code</span>
  return (
    <div className="min-w-0" title={codeDetails(code)}>
      <div className="font-medium">{codeName(code)}</div>
      <div className="text-xs leading-snug text-muted-foreground">
        {[code.application, code.project, code.activity].filter(Boolean).map((p, i) => (
          <div key={i}>{p}</div>
        ))}
      </div>
    </div>
  )
}

function TaskCell({ row, onOpenTask }: { row: SummaryRow; onOpenTask: (id: string) => void }) {
  const { projects } = useStore()
  const project = projects.find((p) => p.id === row.task?.projectId)
  return (
    <div className="min-w-0">
      {row.task ? (
        <button onClick={() => onOpenTask(row.task!.id)} className="cursor-pointer text-left font-medium hover:underline">
          {row.task.title}
        </button>
      ) : (
        <div className="font-medium">{rowTitle(row)}</div>
      )}
      <div className="text-xs text-muted-foreground">
        {project && `${project.emoji} ${project.name} · `}
        {codeName(row.code)}
      </div>
    </div>
  )
}
