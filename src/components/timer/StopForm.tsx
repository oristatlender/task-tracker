import { Mic } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import type { Task, TaskComment, TimeCode } from '@/lib/types'
import { codeName, hm, roundUp, toISO } from '@/lib/time'
import { useDictation } from '@/lib/dictation'
import { cn, newId } from '@/lib/utils'
import { useFeature } from '@/state/features'
import { useStore } from '@/state/store'
import { closeSession, type StoppedSession } from '@/state/timer'
import { Button } from '../ui/button'
import { Input, Label, Select, Textarea } from '../ui/input'

/*
  What you see when a timer stops: the start and end times (both editable), a box for what you did
  (type it, or tap the mic and talk), and, with time tracking on, the code to log it to.
  Nothing is saved until you press a button.
*/

const LAST_CODE_KEY = 'time:last-code' // shared with the quick "Log time" control

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

/** A timestamp → "13:15", the format a time box uses. */
const toTimeInput = (ms: number) => {
  const d = new Date(ms)
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
}

/** "13:15" on the same day as `dayOf` → a timestamp. */
const fromTimeInput = (value: string, dayOf: number) => {
  const [h, m] = value.split(':').map(Number)
  const d = new Date(dayOf)
  d.setHours(h || 0, m || 0, 0, 0)
  return d.getTime()
}

const timeLabel = (ms: number) => new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })

function readLastCode() {
  try {
    return localStorage.getItem(LAST_CODE_KEY) ?? ''
  } catch {
    return ''
  }
}

export function StopForm({ session, compact, onDone }: { session: StoppedSession; compact?: boolean; onDone?: () => void }) {
  const { tasks, timeCodes, logTime, updateTask } = useStore()
  const timeTracking = useFeature('timeTracking').on
  const task = tasks.find((t) => t.id === session.taskId) ?? null

  const [start, setStart] = useState(() => toTimeInput(session.startedAt))
  const [end, setEnd] = useState(() => toTimeInput(session.endedAt))
  const [note, setNote] = useState('')
  const [confirmDiscard, setConfirmDiscard] = useState(false)
  const noteRef = useRef<HTMLTextAreaElement>(null)
  const dictation = useDictation(setNote)

  // Codes: this task's own codes first, then the rest.
  const active = timeCodes.filter((c) => !c.archived)
  const taskCodes = (task?.timeCodeIds ?? []).map((id) => timeCodes.find((c) => c.id === id)).filter((c): c is TimeCode => !!c && !c.archived)
  const otherCodes = active.filter((c) => !taskCodes.includes(c))
  const [codeId, setCodeId] = useState(() => taskCodes[0]?.id ?? (active.some((c) => c.id === readLastCode()) ? readLastCode() : (active[0]?.id ?? '')))

  // Work out the length from the two times. An end time earlier than the start means it ran past midnight.
  const { startMs, endMs, minutes } = useMemo(() => {
    const s = fromTimeInput(start, session.startedAt)
    let e = fromTimeInput(end, session.startedAt)
    if (e < s) e += DAY
    return { startMs: s, endMs: e, minutes: Math.round((e - s) / MINUTE) }
  }, [start, end, session.startedAt])
  const logged = roundUp(minutes)
  const tooLong = minutes > 24 * 60
  const text = note.trim()

  const finish = () => {
    dictation.stop()
    closeSession(session.id)
    onDone?.()
  }

  // The note becomes a comment on the task, with a first line saying how long you worked.
  const comment = (): TaskComment => ({
    id: newId(),
    text: `Timer · ${hm(minutes)} · ${timeLabel(startMs)} – ${timeLabel(endMs)}\n${text}`,
    createdAt: new Date().toISOString(),
  })

  const saveComment = () => {
    if (task && text) updateTask(task.id, { comments: [...task.comments, comment()] })
  }

  const log = () => {
    if (tooLong) return
    logTime({ date: toISO(new Date(startMs)), minutes: logged, codeId: codeId || null, taskId: task?.id ?? null, note: task ? '' : text || session.title })
    try {
      if (codeId) localStorage.setItem(LAST_CODE_KEY, codeId)
    } catch {
      /* ignore */
    }
    if (task) {
      const patch: Partial<Task> = {}
      if (text) patch.comments = [...task.comments, comment()]
      // Same as the quick logger: using a new code on a task adds it to the task, so it's the default next time.
      if (codeId && !task.timeCodeIds.includes(codeId)) patch.timeCodeIds = [...task.timeCodeIds, codeId]
      if (Object.keys(patch).length) updateTask(task.id, patch)
    }
    finish()
  }

  const saveNoteOnly = () => {
    saveComment()
    finish()
  }

  const primary = timeTracking ? log : saveNoteOnly
  const primaryDisabled = timeTracking ? tooLong : !text || !task

  const toggleMic = () => {
    if (dictation.listening) dictation.stop()
    else {
      dictation.start(note)
      noteRef.current?.focus()
    }
  }

  return (
    <div
      className={cn('flex flex-col gap-4', compact ? 'p-4' : 'p-5')}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !primaryDisabled) {
          e.preventDefault()
          primary()
        }
      }}
    >
      <div className="pr-8">
        <h2 className={cn('font-semibold', compact ? 'text-base' : 'text-lg')}>{task?.title ?? session.title}</h2>
        {session.autoStopped && <p className="mt-0.5 text-xs text-amber-700 dark:text-amber-300">Stopped automatically after 8 hours</p>}
        {!task && <p className="mt-0.5 text-xs text-muted-foreground">This task was deleted</p>}
      </div>

      <div className="grid grid-cols-3 gap-2">
        <div className="space-y-1">
          <Label htmlFor={`start-${session.id}`}>Start</Label>
          <Input id={`start-${session.id}`} type="time" value={start} onChange={(e) => e.target.value && setStart(e.target.value)} className="tabular-nums" />
        </div>
        <div className="space-y-1">
          <Label htmlFor={`end-${session.id}`}>End</Label>
          <Input id={`end-${session.id}`} type="time" value={end} onChange={(e) => e.target.value && setEnd(e.target.value)} className="tabular-nums" />
        </div>
        <div className="space-y-1">
          <Label>{timeTracking ? 'Logs as' : 'Total'}</Label>
          <div
            className={cn('flex h-9 items-center rounded-md bg-muted px-3 text-sm tabular-nums', tooLong && 'text-destructive')}
            title={timeTracking && logged !== minutes ? `${hm(minutes)}, rounded up to the next 15 minutes` : undefined}
          >
            {hm(timeTracking ? logged : minutes)}
          </div>
        </div>
      </div>

      <div className="relative">
        <Textarea
          ref={noteRef}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          placeholder="What did you do?"
          aria-label="What did you do?"
          autoFocus
          className={cn('resize-none pb-2', compact ? 'min-h-28' : 'min-h-32', dictation.supported && 'pr-12')}
        />
        {dictation.supported && (
          <button
            type="button"
            onClick={toggleMic}
            aria-label={dictation.listening ? 'Stop dictating' : 'Dictate'}
            aria-pressed={dictation.listening}
            title={dictation.error || (dictation.listening ? 'Stop dictating' : 'Dictate')}
            className={cn(
              'absolute right-2 bottom-2 flex size-8 cursor-pointer items-center justify-center rounded-full transition-colors',
              dictation.listening ? 'animate-pulse bg-red-500/15 text-red-600 dark:text-red-400' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
              dictation.error && !dictation.listening && 'text-destructive',
            )}
          >
            <Mic className="size-4" />
          </button>
        )}
      </div>
      {dictation.error && !dictation.listening && <p className="-mt-2 text-xs text-destructive">{dictation.error}</p>}

      {timeTracking && (
        <div className="space-y-1">
          <Label htmlFor={`code-${session.id}`}>Time code</Label>
          <Select id={`code-${session.id}`} value={codeId} onChange={(e) => setCodeId(e.target.value)}>
            {active.length === 0 && <option value="">No code</option>}
            {taskCodes.length > 0 && otherCodes.length > 0 ? (
              <>
                <optgroup label="This task's codes">
                  {taskCodes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {codeName(c)}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Other codes">
                  {otherCodes.map((c) => (
                    <option key={c.id} value={c.id}>
                      {codeName(c)}
                    </option>
                  ))}
                </optgroup>
              </>
            ) : (
              [...taskCodes, ...otherCodes].map((c) => (
                <option key={c.id} value={c.id}>
                  {codeName(c)}
                </option>
              ))
            )}
          </Select>
        </div>
      )}

      <div className="flex items-center justify-between gap-2 pt-1">
        <Button
          variant="ghost"
          size="sm"
          className={cn('text-muted-foreground', confirmDiscard && 'text-destructive hover:text-destructive')}
          onClick={() => (confirmDiscard ? finish() : setConfirmDiscard(true))}
          onBlur={() => setConfirmDiscard(false)}
        >
          {confirmDiscard ? 'Discard?' : 'Discard'}
        </Button>
        <div className="flex gap-2">
          {timeTracking && task && (
            <Button variant="outline" size="sm" onClick={saveNoteOnly} disabled={!text}>
              {compact ? 'Note only' : 'Save note only'}
            </Button>
          )}
          <Button size="sm" onClick={primary} disabled={primaryDisabled}>
            {timeTracking ? `Log ${hm(logged)}` : 'Save note'}
          </Button>
        </div>
      </div>
    </div>
  )
}
