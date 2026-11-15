import { ArrowRight, CalendarDays, Clock, Play, Shuffle } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useMemo, useState } from 'react'
import { joinReasons, recommend, TIME_OPTIONS, type Scored } from '@/lib/recommend'
import { effortInfo, PRIORITIES, statusInfo, type Task } from '@/lib/types'
import { effectiveEffort, effortGuess, priorityGuess } from '@/lib/estimate'
import { cn, formatDue, isOverdue } from '@/lib/utils'
import { useStore } from '@/state/store'
import { useFeature } from '@/state/features'
import { htmlToText } from './RichText'
import { EffortBadge } from './EffortBadge'
import { Button } from './ui/button'

/*
  Start Here: tell it how much time you have, and it suggests one task to begin with.
  The scoring rules live in lib/recommend.ts. This file is only the look of it.
*/
export function StartHere({ tasks, onOpenTask }: { tasks: Task[]; onOpenTask: (id: string) => void }) {
  const { moveTask, projects } = useStore()
  const [minutes, setMinutes] = useState<number | null>(null)
  const [skip, setSkip] = useState(0)

  const ai = useFeature('aiEstimates').on // guesses only count while AI estimates are on
  // eslint-disable-next-line react-hooks/exhaustive-deps -- `ai` changes what recommend() returns
  const rec = useMemo(() => (minutes ? recommend(tasks, minutes) : null), [tasks, minutes, ai])
  const pick = rec?.ranked.length ? rec.ranked[skip % rec.ranked.length] : null
  const others = rec && pick ? rec.ranked.filter((s) => s !== pick).slice(0, 2) : []
  const label = TIME_OPTIONS.find((o) => o.minutes === minutes)?.label

  const choose = (m: number | null) => {
    setMinutes((cur) => (cur === m ? null : m))
    setSkip(0)
  }

  // The smallest time choice that would fit the bigger task, for the "Needs more time" note.
  const timeFor = (s: Scored) => TIME_OPTIONS.find((o) => o.minutes >= s.minutes)

  return (
    <section className="mx-4 mb-3 rounded-xl border bg-card px-4 py-3 md:mx-6">
      <div className="flex flex-wrap items-center gap-2">
        <span className="mr-1 flex items-center gap-2 text-sm font-medium">
          <Clock className="size-4" /> How much time do you have?
        </span>
        <div className="flex flex-wrap gap-1.5">
          {TIME_OPTIONS.map((o) => (
            <button
              key={o.minutes}
              onClick={() => choose(o.minutes)}
              aria-pressed={minutes === o.minutes}
              className={cn(
                'cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                minutes === o.minutes ? 'border-primary bg-primary text-primary-foreground' : 'bg-background hover:bg-accent',
              )}
            >
              {o.label}
            </button>
          ))}
        </div>
        {minutes && (
          <button onClick={() => choose(null)} className="ml-auto cursor-pointer text-xs text-muted-foreground hover:text-foreground">
            Clear
          </button>
        )}
      </div>

      <AnimatePresence initial={false}>
        {rec && (
          <motion.div
            key="result"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className="overflow-hidden"
          >
            <div className="mt-3 grid gap-3 border-t pt-3 md:grid-cols-[1fr_280px]">
              {pick ? (
                <Pick
                  key={pick.task.id}
                  s={pick}
                  label={label!}
                  project={projects.find((p) => p.id === pick.task.projectId)}
                  canShuffle={rec.ranked.length > 1}
                  onOpen={() => onOpenTask(pick.task.id)}
                  onStart={() => {
                    if (pick.task.status !== 'in_progress') moveTask(pick.task.id, 'in_progress', null)
                    onOpenTask(pick.task.id)
                  }}
                  onShuffle={() => setSkip((n) => n + 1)}
                />
              ) : (
                <div className="rounded-lg border border-dashed p-4 text-sm">
                  <p className="font-medium">Nothing fits in {label?.toLowerCase()}.</p>
                  <p className="mt-1 text-muted-foreground">
                    {tasks.some((t) => t.status === 'not_started' || t.status === 'in_progress')
                      ? 'Every open task is bigger than that. Try more time, or split a big task into smaller ones.'
                      : 'There are no Not Started or In Progress tasks here.'}
                  </p>
                </div>
              )}

              <div className="space-y-2 text-xs">
                {rec.needsMoreTime && (
                  <Note title="Needs more time">
                    <button className="cursor-pointer font-medium text-foreground hover:underline" onClick={() => onOpenTask(rec.needsMoreTime!.task.id)}>
                      {rec.needsMoreTime.task.title}
                    </button>{' '}
                    matters more, but it’s {sizeText(rec.needsMoreTime.task)}.
                    {timeFor(rec.needsMoreTime) && (
                      <>
                        {' '}
                        <button className="cursor-pointer font-medium text-foreground hover:underline" onClick={() => choose(timeFor(rec.needsMoreTime!)!.minutes)}>
                          Pick “{timeFor(rec.needsMoreTime)!.label}”
                        </button>{' '}
                        to see it.
                      </>
                    )}
                  </Note>
                )}
                {others.length > 0 && (
                  <Note title={`Also fits in ${label?.toLowerCase()}`}>
                    <ul className="space-y-1">
                      {others.map((o) => (
                        <li key={o.task.id} className="flex items-center gap-1.5">
                          <EffortBadge effort={o.task.effort} guess={effortGuess(o.task)} />
                          <button className="min-w-0 cursor-pointer truncate text-left hover:text-foreground hover:underline" onClick={() => onOpenTask(o.task.id)}>
                            {o.task.title}
                          </button>
                        </li>
                      ))}
                    </ul>
                  </Note>
                )}
                {!rec.needsMoreTime && !others.length && pick && <Note title="That’s the only one">It’s the only open task that fits right now.</Note>}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  )
}

function sizeText(t: Task) {
  const e = effortInfo(effectiveEffort(t))
  if (!e) return 'not sized yet (counted as about 1 hour)'
  return `${e.label} (${e.hint}${t.effort ? '' : ', Claude’s guess'})`
}

function Pick({
  s,
  label,
  project,
  canShuffle,
  onOpen,
  onStart,
  onShuffle,
}: {
  s: Scored
  label: string
  project?: { emoji: string; name: string }
  canShuffle: boolean
  onOpen: () => void
  onStart: () => void
  onShuffle: () => void
}) {
  const t = s.task
  const status = statusInfo(t.status)
  const desc = htmlToText(t.description)
  const why = s.reasons.length ? joinReasons(s.reasons.slice(0, 3)) : 'it fits your time, and nothing else stands out'
  const guessedPriority = priorityGuess(t)
  const priority = PRIORITIES.find((p) => p.id === (guessedPriority ?? t.priority))

  return (
    <motion.div
      initial={{ opacity: 0, x: 8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.18 }}
      className="min-w-0 rounded-lg border border-foreground/80 p-3 md:p-4"
    >
      <div className="mb-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase">Start here</div>
      {project && (
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="leading-none">{project.emoji}</span>
          <span className="truncate">{project.name}</span>
        </div>
      )}
      <button onClick={onOpen} className="mt-1 cursor-pointer text-left text-base font-medium hover:underline">
        {t.title}
      </button>
      {desc && <p className="mt-0.5 line-clamp-2 text-sm text-muted-foreground">{desc}</p>}

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 text-xs">
        <EffortBadge effort={t.effort} guess={effortGuess(t)} withHint />
        <span className={cn('flex items-center gap-1 rounded-md px-1.5 py-0.5 font-medium', status.tint, status.text)}>
          <span className={cn('size-1.5 rounded-full', status.dot)} />
          {status.label}
        </span>
        {t.dueDate && (
          <span className={cn('flex items-center gap-1 rounded-md bg-secondary px-1.5 py-0.5', isOverdue(t.dueDate) && 'bg-destructive/10 text-destructive')}>
            <CalendarDays className="size-3" /> Due {formatDue(t.dueDate)}
          </span>
        )}
        {t.priority !== 'none' && <span className="rounded-md bg-secondary px-1.5 py-0.5">{priority?.label} priority</span>}
        {guessedPriority && (
          <span className="rounded-md border border-dashed px-1.5 py-0.5 text-muted-foreground" title="Claude’s guess">
            ~{priority?.label} priority
          </span>
        )}
      </div>

      <p className="mt-2.5 text-xs leading-relaxed text-muted-foreground">
        <span className="font-medium text-foreground">Why:</span> it fits in {label.toLowerCase()}, and {why}.
        {!effectiveEffort(t) && ' Give it a size for better picks.'}
      </p>

      <div className="mt-3 flex flex-wrap gap-2">
        <Button size="sm" onClick={onStart}>
          {t.status === 'in_progress' ? (
            <>
              Open it <ArrowRight />
            </>
          ) : (
            <>
              <Play /> Start it
            </>
          )}
        </Button>
        {canShuffle && (
          <Button size="sm" variant="outline" onClick={onShuffle}>
            <Shuffle /> Suggest another
          </Button>
        )}
      </div>
    </motion.div>
  )
}

function Note({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border bg-muted/50 p-3 leading-relaxed text-muted-foreground">
      <div className="mb-1 text-xs font-medium text-foreground">{title}</div>
      {children}
    </div>
  )
}
