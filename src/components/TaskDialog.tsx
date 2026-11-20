import { Check, CircleCheck, ExternalLink, Globe, ImagePlus, Link2, ListChecks, Loader2, MessageSquare, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { EFFORTS, PRIORITIES, STATUSES, statusInfo, type Status, type Task, type TaskComment } from '@/lib/types'
import { cn, hostOf, newId, normalizeUrl } from '@/lib/utils'
import { useStore } from '@/state/store'
import { Button } from './ui/button'
import { Dialog, DialogContent } from './ui/dialog'
import { Input, Label, Select, Textarea } from './ui/input'
import { RichTextEditor } from './RichText'
import { useFeature } from '@/state/features'
import { boardOrder, loadCollapsedColumns } from '@/lib/order'
import { TimeCodesField } from './time/TimeCodesField'
import { TaskTime } from './time/TaskTime'
import { TimerButton } from './timer/TaskTimer'

/*
  The full task view. Everything saves as you go: text fields save when you click away,
  dropdowns and checkboxes save immediately. There's no "Save" button to forget.
*/
/** A task that was just marked complete, so the "Undo" note knows what to put back. */
export interface JustCompleted {
  id: string
  title: string
  prevStatus: Status
}

export function TaskDialog({
  taskId,
  navTasks,
  onNavigate,
  onCompleted,
  justCompleted,
  onUndoComplete,
  onDismissComplete,
  onClose,
}: {
  taskId: string | null
  /** The tasks currently showing on the board (after search), in any order. The ← → arrows walk through these. */
  navTasks: Task[]
  onNavigate: (id: string) => void
  /** Called after "Mark complete", so the Undo note can show. */
  onCompleted: (done: JustCompleted) => void
  justCompleted: JustCompleted | null
  onUndoComplete: () => void
  onDismissComplete: () => void
  onClose: () => void
}) {
  const { tasks, updateTask } = useStore()
  const live = tasks.find((t) => t.id === taskId)
  const open = !!live
  // While the window plays its closing animation, keep showing the task it had, instead of going blank.
  const lastShown = useRef<Task | undefined>(undefined)
  if (live) lastShown.current = live
  const task = live ?? lastShown.current

  /*
    The list the arrows step through: the same order as the board, skipping folded columns
    (you can't see those cards, so landing on them would be confusing).
    If you opened a card that lives in a folded column (say, from Start Here), the folded columns are included.
  */
  const order = useMemo(() => {
    if (!task) return []
    let list = boardOrder(navTasks, loadCollapsedColumns())
    if (!list.some((t) => t.id === task.id)) list = boardOrder(navTasks)
    return list.some((t) => t.id === task.id) ? list : []
  }, [navTasks, task])
  const index = task ? order.findIndex((t) => t.id === task.id) : -1
  const prev = index > 0 ? order[index - 1] : null
  const next = index >= 0 ? (order[index + 1] ?? null) : null

  // ← and → switch tasks, unless you're typing somewhere (then they move the text cursor as usual).
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return
      if (isTypingIn(e.target)) return
      const to = e.key === 'ArrowLeft' ? prev : next
      if (!to) return
      e.preventDefault()
      onNavigate(to.id)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, prev, next, onNavigate])

  const done = task?.status === 'completed'
  const toggleComplete = () => {
    if (!task) return
    if (done) {
      updateTask(task.id, { status: 'not_started' })
      return
    }
    // Stay on this task: the button turns green and the Undo note appears.
    updateTask(task.id, { status: 'completed' })
    onCompleted({ id: task.id, title: task.title, prevStatus: task.status })
  }

  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      {task && (
        <DialogContent
          title={task.title}
          className="max-w-3xl"
          // Start with nothing in particular selected, so the arrow keys work straight away
          // (and a stray Space or Enter doesn't press a button). A brand-new task still jumps into its title.
          onOpenAutoFocus={(e) => {
            const content = e.target as HTMLElement
            if (content.contains(document.activeElement)) return e.preventDefault()
            e.preventDefault()
            content.focus()
          }}
        >
          <TaskEditor key={task.id} task={task} onClose={onClose} canNavigate={order.length > 1} done={done} onToggleComplete={toggleComplete} />
          {justCompleted && (
            <CompletedNote item={justCompleted} onUndo={onUndoComplete} onDismiss={onDismissComplete} className="absolute bottom-16 left-1/2 -translate-x-1/2" />
          )}
        </DialogContent>
      )}
    </Dialog>
  )
}

/** True when a key press is going into a text box, dropdown or the description editor. */
function isTypingIn(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) return false
  return target.isContentEditable || !!target.closest('input, textarea, select, [contenteditable]:not([contenteditable="false"])')
}

/** The little "Marked complete · Undo" note. It hides itself after a few seconds. */
export function CompletedNote({ item, onUndo, onDismiss, className }: { item: JustCompleted; onUndo: () => void; onDismiss: () => void; className?: string }) {
  useEffect(() => {
    const t = setTimeout(onDismiss, 5000)
    return () => clearTimeout(t)
  }, [item, onDismiss])
  return (
    <div role="status" className={cn('z-[70] flex max-w-[calc(100%-2rem)] items-center gap-3 rounded-lg border bg-popover px-3 py-2 text-sm shadow-lg', className)}>
      <CircleCheck className="size-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
      <span className="min-w-0 truncate">Marked complete</span>
      <Button size="xs" variant="ghost" onClick={onUndo}>
        Undo
      </Button>
    </div>
  )
}

function TaskEditor({
  task,
  onClose,
  canNavigate,
  done,
  onToggleComplete,
}: {
  task: Task
  onClose: () => void
  canNavigate: boolean
  done: boolean
  onToggleComplete: () => void
}) {
  const { updateTask, deleteTask, projects, tasks } = useStore()
  const allStakeholders = [...new Set(tasks.flatMap((t) => t.stakeholders))].sort((a, b) => a.localeCompare(b))
  const set = (patch: Partial<Task>) => updateTask(task.id, patch)
  const [title, setTitle] = useState(task.title)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const startHere = useFeature('startHere')
  const timeTracking = useFeature('timeTracking')
  // The timer is part of time tracking: it only shows when both switches are on.
  const taskTimer = { on: useFeature('taskTimer').on && timeTracking.on }

  return (
    <div className="flex min-h-0 flex-col">
      <div className="scroll-thin grid min-h-0 flex-1 gap-6 overflow-y-auto p-5 md:grid-cols-[1fr_220px]">
        {/* Main column */}
        <div className="min-w-0 space-y-5">
          <AutoTextarea
            value={title}
            onChange={setTitle}
            onBlur={() => (title.trim() ? title !== task.title && set({ title: title.trim() }) : setTitle(task.title))}
            onEnter={(el) => el.blur()}
            autoSelect={task.title === 'Untitled task'}
            className="pr-8 text-xl font-semibold"
            placeholder="Task title"
          />

          <div className="space-y-1.5">
            <Label>Description</Label>
            <RichTextEditor value={task.description} onSave={(description) => set({ description })} />
          </div>

          {timeTracking.on && <TaskTime task={task} />}
          <Checklist task={task} set={set} />
          <Links task={task} set={set} />
          <Images task={task} set={set} />
          <Comments task={task} set={set} />
        </div>

        {/* Details sidebar */}
        <aside className="space-y-4 md:border-l md:pl-5">
          {/* Leaves room for the window's close button in the corner. */}
          {taskTimer.on && !done && (
            <div className="pr-8">
              <TimerButton task={task} />
            </div>
          )}
          <Field label="Status">
            <Select
              value={task.status}
              onChange={(e) => set({ status: e.target.value as Task['status'] })}
              className={cn('border-transparent font-medium', statusInfo(task.status).tint, statusInfo(task.status).text)}
            >
              {STATUSES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Project">
            <Select
              value={task.projectId ?? ''}
              onChange={(e) => {
                const projectId = e.target.value || null
                // A task with no codes yet picks up its new project's default codes.
                const defaults = projects.find((p) => p.id === projectId)?.timeCodeIds ?? []
                set(task.timeCodeIds.length || !defaults.length ? { projectId } : { projectId, timeCodeIds: [...defaults] })
              }}
            >
              <option value="">No project</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Priority">
            <Select value={task.priority} onChange={(e) => set({ priority: e.target.value as Task['priority'] })}>
              {PRIORITIES.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </Select>
          </Field>
          {startHere.on && (
            <Field label="Effort">
              <Select value={task.effort ?? ''} onChange={(e) => set({ effort: (e.target.value || null) as Task['effort'] })}>
                <option value="">Not sized</option>
                {EFFORTS.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.label}: {x.hint}
                  </option>
                ))}
              </Select>
            </Field>
          )}
          <Field label="Due date">
            <div className="flex gap-1">
              <Input type="date" value={task.dueDate ?? ''} onChange={(e) => set({ dueDate: e.target.value || null })} />
              {task.dueDate && (
                <Button variant="ghost" size="icon" onClick={() => set({ dueDate: null })} aria-label="Clear due date">
                  <X />
                </Button>
              )}
            </div>
          </Field>
          {timeTracking.on && <TimeCodesField label="Time codes" value={task.timeCodeIds} onChange={(timeCodeIds) => set({ timeCodeIds })} />}
          <ChipField
            label="Stakeholders"
            placeholder="Add a name + Enter"
            values={task.stakeholders}
            onChange={(stakeholders) => set({ stakeholders })}
            suggestions={allStakeholders}
            hint="For your records only. Nobody is notified."
          />
          <ChipField label="Tags" placeholder="Add tag + Enter" values={task.tags} onChange={(tags) => set({ tags })} />
          <p className="pt-2 text-xs text-muted-foreground">
            Created {new Date(task.createdAt).toLocaleDateString()}
            <br />
            Updated {new Date(task.updatedAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
          </p>
        </aside>
      </div>

      <footer className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 border-t px-5 py-3">
        {confirmDelete ? (
          <div className="flex items-center gap-2 justify-self-start text-sm">
            <span>Delete this task?</span>
            <Button
              size="sm"
              variant="destructive"
              onClick={() => {
                deleteTask(task.id)
                onClose()
              }}
            >
              Delete
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
          </div>
        ) : (
          <Button size="sm" variant="ghost" className="justify-self-start text-muted-foreground hover:text-destructive" onClick={() => setConfirmDelete(true)}>
            <Trash2 /> Delete
          </Button>
        )}
        {/* Centred under the window, between Delete and Done. */}
        <span className="hidden items-center justify-center gap-1 text-xs text-muted-foreground sm:flex">
          {canNavigate && !confirmDelete && (
            <>
              Tip: use <Key>←</Key> <Key>→</Key> to switch tasks
            </>
          )}
        </span>
        <div className="col-start-3 flex items-center gap-2 justify-self-end">
          <Button
            size="sm"
            variant="outline"
            onClick={onToggleComplete}
            title={done ? 'Completed. Click to reopen' : 'Mark this task complete'}
            className={cn(done && 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 hover:bg-emerald-500/15 hover:text-emerald-800 dark:text-emerald-300 dark:hover:text-emerald-200')}
          >
            <CircleCheck /> {done ? 'Completed' : 'Mark complete'}
          </Button>
          <Button size="sm" onClick={onClose}>
            Done
          </Button>
        </div>
      </footer>
    </div>
  )
}

/** A little drawing of a keyboard key, like the ones on your keyboard. */
function Key({ children }: { children: React.ReactNode }) {
  return (
    <kbd className="inline-flex size-5 items-center justify-center rounded-[5px] border border-border bg-background font-sans text-[11px] leading-none text-foreground/70 shadow-[0_1px_0_0] shadow-border">
      {children}
    </kbd>
  )
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label>{label}</Label>
      {children}
    </div>
  )
}

function SectionTitle({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground [&_svg]:size-3.5">
      {icon}
      {children}
    </div>
  )
}

/** A text box that grows with its content. */
function AutoTextarea({
  value,
  onChange,
  onBlur,
  onEnter,
  className,
  placeholder,
  autoSelect,
}: {
  autoSelect?: boolean
  value: string
  onChange: (v: string) => void
  onBlur: () => void
  onEnter?: (el: HTMLTextAreaElement) => void
  className?: string
  placeholder?: string
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
  }, [value])
  useEffect(() => {
    if (autoSelect) {
      ref.current?.focus()
      ref.current?.select()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <textarea
      ref={ref}
      rows={1}
      value={value}
      placeholder={placeholder}
      onChange={(e) => onChange(e.target.value)}
      onBlur={onBlur}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && onEnter) {
          e.preventDefault()
          onEnter(e.currentTarget)
        }
      }}
      className={cn('w-full resize-none overflow-hidden rounded-md bg-transparent outline-none placeholder:text-muted-foreground', className)}
    />
  )
}

type Setter = (patch: Partial<Task>) => void

function Checklist({ task, set }: { task: Task; set: Setter }) {
  const [text, setText] = useState('')
  const items = task.checklist
  const done = items.filter((i) => i.done).length
  const add = () => {
    if (!text.trim()) return
    set({ checklist: [...items, { id: newId(), text: text.trim(), done: false }] })
    setText('')
  }
  return (
    <div className="space-y-2">
      <SectionTitle icon={<ListChecks />}>
        Checklist {items.length > 0 && <span className="tabular-nums">· {done}/{items.length}</span>}
      </SectionTitle>
      {items.length > 0 && (
        <div className="h-1 overflow-hidden rounded-full bg-muted">
          <div className="h-full bg-emerald-500 transition-all" style={{ width: `${(done / items.length) * 100}%` }} />
        </div>
      )}
      <ul className="space-y-0.5">
        {items.map((item) => (
          <li key={item.id} className="group flex items-center gap-2 rounded-md px-1 py-1 hover:bg-accent/60">
            <button
              onClick={() => set({ checklist: items.map((i) => (i.id === item.id ? { ...i, done: !i.done } : i)) })}
              className={cn(
                'flex size-4 shrink-0 cursor-pointer items-center justify-center rounded border transition-colors',
                item.done && 'border-primary bg-primary text-primary-foreground',
              )}
              aria-label={item.done ? 'Mark not done' : 'Mark done'}
            >
              {item.done && <Check className="size-3" strokeWidth={3} />}
            </button>
            <ChecklistItemText
              text={item.text}
              done={item.done}
              onSave={(next) => set({ checklist: items.map((i) => (i.id === item.id ? { ...i, text: next } : i)) })}
            />
            <button
              onClick={() => set({ checklist: items.filter((i) => i.id !== item.id) })}
              className="cursor-pointer rounded p-0.5 text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-foreground focus:opacity-100"
              aria-label="Remove item"
            >
              <X className="size-3.5" />
            </button>
          </li>
        ))}
      </ul>
      <div className="flex gap-2">
        <Input value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="Add an item…" className="h-8" />
        <Button size="sm" variant="outline" onClick={add} disabled={!text.trim()}>
          <Plus /> Add
        </Button>
      </div>
    </div>
  )
}

/*
  One checklist item's text. Tap it and it turns into a text box right where it sits.
  Enter or clicking away saves; Escape puts the old text back. If you clear the text
  completely, we keep the old text rather than leave a blank item (use the X to delete).
*/
function ChecklistItemText({ text, done, onSave }: { text: string; done: boolean; onSave: (text: string) => void }) {
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(text)
  const cancelled = useRef(false)
  const start = () => {
    cancelled.current = false
    setDraft(text)
    setEditing(true)
  }
  const finish = () => {
    setEditing(false)
    if (cancelled.current) return
    const next = draft.trim()
    if (next && next !== text) onSave(next)
  }
  if (editing)
    return (
      <input
        autoFocus
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={(e) => e.target.select()}
        onBlur={finish}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            e.currentTarget.blur()
          } else if (e.key === 'Escape') {
            cancelled.current = true
            e.currentTarget.blur()
          }
        }}
        data-escape-cancels
        aria-label="Edit checklist item"
        className="-my-0.5 min-w-0 flex-1 rounded-sm bg-background px-1 py-0.5 -mx-1 text-sm outline-none ring-1 ring-ring"
      />
    )
  return (
    <span
      role="button"
      tabIndex={0}
      onClick={start}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), start())}
      title="Click to edit"
      className={cn('flex-1 cursor-text text-sm', done && 'text-muted-foreground line-through')}
    >
      {text}
    </span>
  )
}

/** Edit a saved link's address and label in place. Enter saves. */
function LinkEditor({ initial, onSave, onCancel }: { initial: { url: string; label: string }; onSave: (url: string, label: string) => void; onCancel: () => void }) {
  const [url, setUrl] = useState(initial.url)
  const [label, setLabel] = useState(initial.label)
  const save = () => (url.trim() ? onSave(url, label) : onCancel())
  const onKey = (e: React.KeyboardEvent) => e.key === 'Enter' && (e.preventDefault(), save())
  return (
    <li className="space-y-2 rounded-md border bg-muted/40 p-2">
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input autoFocus value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={onKey} placeholder="https://…" aria-label="Link address" className="h-8" />
        <Input value={label} onChange={(e) => setLabel(e.target.value)} onKeyDown={onKey} placeholder="Label (optional)" aria-label="Link label" className="h-8 sm:w-40" />
      </div>
      <div className="flex justify-end gap-2">
        <Button size="xs" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="xs" onClick={save} disabled={!url.trim()}>
          Save
        </Button>
      </div>
    </li>
  )
}

function Links({ task, set }: { task: Task; set: Setter }) {
  const [editing, setEditing] = useState<string | null>(null)
  const [url, setUrl] = useState('')
  const [label, setLabel] = useState('')
  const add = () => {
    if (!url.trim()) return
    set({ links: [...task.links, { id: newId(), url: normalizeUrl(url), label: label.trim() }] })
    setUrl('')
    setLabel('')
  }
  return (
    <div className="space-y-2">
      <SectionTitle icon={<Link2 />}>Links</SectionTitle>
      {task.links.length > 0 && (
        <ul className="space-y-1">
          {task.links.map((l) =>
            editing === l.id ? (
              <LinkEditor
                key={l.id}
                initial={l}
                onCancel={() => setEditing(null)}
                onSave={(url, label) => {
                  set({ links: task.links.map((x) => (x.id === l.id ? { ...x, url: normalizeUrl(url), label: label.trim() } : x)) })
                  setEditing(null)
                }}
              />
            ) : (
              <li key={l.id} className="group flex items-center gap-2 rounded-md border px-2.5 py-1.5">
                <Globe className="size-4 shrink-0 text-muted-foreground" />
                <a href={l.url} target="_blank" rel="noreferrer" className="flex min-w-0 flex-1 items-baseline gap-2 hover:underline" title={l.url}>
                  <span className="truncate text-sm">{l.label || hostOf(l.url)}</span>
                  {l.label && <span className="truncate text-xs text-muted-foreground">{hostOf(l.url)}</span>}
                  <ExternalLink className="size-3 shrink-0 self-center text-muted-foreground" />
                </a>
                <button
                  onClick={() => setEditing(l.id)}
                  className="cursor-pointer rounded p-0.5 text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-foreground focus:opacity-100"
                  aria-label="Edit link"
                  title="Edit link"
                >
                  <Pencil className="size-3.5" />
                </button>
                <button
                  onClick={() => set({ links: task.links.filter((x) => x.id !== l.id) })}
                  className="cursor-pointer rounded p-0.5 text-muted-foreground opacity-0 group-hover:opacity-100 hover:text-foreground focus:opacity-100"
                  aria-label="Remove link"
                  title="Remove link"
                >
                  <X className="size-3.5" />
                </button>
              </li>
            ),
          )}
        </ul>
      )}
      <div className="flex flex-col gap-2 sm:flex-row">
        <Input value={url} onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="Paste a link…" className="h-8" />
        <Input value={label} onChange={(e) => setLabel(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && add()} placeholder="Label (optional)" className="h-8 sm:w-40" />
        <Button size="sm" variant="outline" onClick={add} disabled={!url.trim()}>
          <Plus /> Add
        </Button>
      </div>
    </div>
  )
}

function Images({ task, set }: { task: Task; set: Setter }) {
  const { uploadImage, removeImage } = useStore()
  const [busy, setBusy] = useState(0)
  const [viewing, setViewing] = useState<string | null>(null)
  const [dragOver, setDragOver] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  const imagesRef = useRef(task.images)
  imagesRef.current = task.images

  const addFiles = async (files: File[]) => {
    const imgs = files.filter((f) => f.type.startsWith('image/'))
    if (!imgs.length) return
    setBusy((b) => b + imgs.length)
    for (const f of imgs) {
      try {
        const img = await uploadImage(f)
        imagesRef.current = [...imagesRef.current, img]
        set({ images: imagesRef.current })
      } catch (e) {
        alert(`Couldn't add ${f.name}: ${(e as Error).message}`)
      } finally {
        setBusy((b) => b - 1)
      }
    }
  }

  // Paste a screenshot straight into the task with Ctrl/Cmd+V.
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const files = Array.from(e.clipboardData?.files ?? [])
      if (files.some((f) => f.type.startsWith('image/'))) {
        e.preventDefault()
        addFiles(files)
      }
    }
    window.addEventListener('paste', onPaste)
    return () => window.removeEventListener('paste', onPaste)
  })

  return (
    <div className="space-y-2">
      <SectionTitle icon={<ImagePlus />}>Images</SectionTitle>
      <div
        onDragOver={(e) => {
          e.preventDefault()
          setDragOver(true)
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault()
          setDragOver(false)
          addFiles(Array.from(e.dataTransfer.files))
        }}
        className={cn('grid grid-cols-3 gap-2 rounded-lg transition-colors sm:grid-cols-4', dragOver && 'bg-accent ring-2 ring-ring/40')}
      >
        {task.images.map((img) => (
          <div key={img.id} className="group relative aspect-square overflow-hidden rounded-md border bg-muted">
            {img.url ? (
              <img src={img.url} alt={img.name} className="size-full cursor-zoom-in object-cover" onClick={() => setViewing(img.url!)} />
            ) : (
              <div className="flex size-full items-center justify-center p-2 text-center text-xs text-muted-foreground">{img.name}</div>
            )}
            <button
              onClick={() => {
                set({ images: task.images.filter((i) => i.id !== img.id) })
                removeImage(img)
              }}
              className="absolute top-1 right-1 cursor-pointer rounded-md bg-black/60 p-1 text-white opacity-0 transition-opacity group-hover:opacity-100 focus:opacity-100"
              aria-label="Remove image"
            >
              <X className="size-3.5" />
            </button>
          </div>
        ))}
        {Array.from({ length: busy }).map((_, i) => (
          <div key={`busy-${i}`} className="flex aspect-square items-center justify-center rounded-md border bg-muted">
            <Loader2 className="size-5 animate-spin text-muted-foreground" />
          </div>
        ))}
        <button
          onClick={() => fileRef.current?.click()}
          className="flex aspect-square cursor-pointer flex-col items-center justify-center gap-1 rounded-md border border-dashed text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
        >
          <ImagePlus className="size-5" />
          Add
        </button>
      </div>
      <p className="text-xs text-muted-foreground">Drop images here, click Add, or paste a screenshot.</p>
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        hidden
        onChange={(e) => {
          addFiles(Array.from(e.target.files ?? []))
          e.target.value = ''
        }}
      />
      {viewing && (
        <div className="fixed inset-0 z-[60] flex cursor-zoom-out items-center justify-center bg-black/80 p-6" onClick={() => setViewing(null)}>
          <img src={viewing} alt="" className="max-h-full max-w-full rounded-lg shadow-2xl" />
        </div>
      )}
    </div>
  )
}

/** A list of little removable "chips" (used for tags and stakeholders). */
function ChipField({
  label,
  placeholder,
  values,
  onChange,
  suggestions,
  hint,
}: {
  label: string
  placeholder: string
  values: string[]
  onChange: (v: string[]) => void
  suggestions?: string[]
  hint?: string
}) {
  const [text, setText] = useState('')
  const listId = `chips-${label}`
  const add = () => {
    const t = text.trim().replace(/,$/, '')
    if (t && !values.some((v) => v.toLowerCase() === t.toLowerCase())) onChange([...values, t])
    setText('')
  }
  return (
    <Field label={label}>
      {values.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {values.map((v) => (
            <span key={v} className="flex items-center gap-1 rounded bg-secondary py-0.5 pr-1 pl-1.5 text-xs">
              {v}
              <button onClick={() => onChange(values.filter((x) => x !== v))} className="cursor-pointer text-muted-foreground hover:text-foreground" aria-label={`Remove ${v}`}>
                <X className="size-3" />
              </button>
            </span>
          ))}
        </div>
      )}
      <Input
        value={text}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e) => (e.key === 'Enter' || e.key === ',') && (e.preventDefault(), add())}
        onBlur={add}
        placeholder={placeholder}
        className="h-8"
        list={suggestions ? listId : undefined}
      />
      {suggestions && (
        <datalist id={listId}>
          {suggestions.filter((s) => !values.includes(s)).map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      )}
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </Field>
  )
}

function formatStamp(iso: string) {
  return new Date(iso).toLocaleString(undefined, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' })
}

/** A running log of notes on the task, newest first, each stamped with the date and time. */
function Comments({ task, set }: { task: Task; set: Setter }) {
  const [text, setText] = useState('')
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState('')
  const sorted = [...task.comments].sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  const add = () => {
    const t = text.trim()
    if (!t) return
    const c: TaskComment = { id: newId(), text: t, createdAt: new Date().toISOString() }
    set({ comments: [...task.comments, c] })
    setText('')
  }
  const saveEdit = (id: string) => {
    const t = draft.trim()
    if (t) set({ comments: task.comments.map((c) => (c.id === id ? { ...c, text: t, editedAt: new Date().toISOString() } : c)) })
    setEditing(null)
  }

  return (
    <div className="space-y-2">
      <SectionTitle icon={<MessageSquare />}>
        Comments {task.comments.length > 0 && <span className="tabular-nums">· {task.comments.length}</span>}
      </SectionTitle>
      <div className="space-y-2">
        <Textarea
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
              e.preventDefault()
              add()
            }
          }}
          placeholder="Log progress or leave a note for next time…"
          className="min-h-16 resize-y"
        />
        <div className="flex items-center justify-between">
          <span className="text-[11px] text-muted-foreground">Ctrl/Cmd + Enter to post</span>
          <Button size="sm" onClick={add} disabled={!text.trim()}>
            Add comment
          </Button>
        </div>
      </div>
      {sorted.length > 0 && (
        <ol className="space-y-2 pt-1">
          {sorted.map((c) => (
            <li key={c.id} className="group rounded-lg border bg-muted/40 px-3 py-2">
              <div className="mb-1 flex items-center gap-2 text-[11px] text-muted-foreground">
                <time dateTime={c.createdAt}>{formatStamp(c.createdAt)}</time>
                {c.editedAt && <span title={`Edited ${formatStamp(c.editedAt)}`}>· edited</span>}
                <span className="ml-auto flex gap-0.5 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                  <button
                    onClick={() => {
                      setEditing(c.id)
                      setDraft(c.text)
                    }}
                    className="cursor-pointer rounded p-1 hover:bg-accent hover:text-foreground"
                    aria-label="Edit comment"
                  >
                    <Pencil className="size-3" />
                  </button>
                  <button
                    onClick={() => confirm('Delete this comment?') && set({ comments: task.comments.filter((x) => x.id !== c.id) })}
                    className="cursor-pointer rounded p-1 hover:bg-accent hover:text-destructive"
                    aria-label="Delete comment"
                  >
                    <Trash2 className="size-3" />
                  </button>
                </span>
              </div>
              {editing === c.id ? (
                <div className="space-y-2">
                  <Textarea value={draft} onChange={(e) => setDraft(e.target.value)} autoFocus className="min-h-16" />
                  <div className="flex justify-end gap-2">
                    <Button size="xs" variant="ghost" onClick={() => setEditing(null)}>
                      Cancel
                    </Button>
                    <Button size="xs" onClick={() => saveEdit(c.id)}>
                      Save
                    </Button>
                  </div>
                </div>
              ) : (
                <p className="text-sm whitespace-pre-wrap">{c.text}</p>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}
