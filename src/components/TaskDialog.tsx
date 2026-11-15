import { Check, ExternalLink, Sparkles, Globe, ImagePlus, Link2, ListChecks, Loader2, MessageSquare, Pencil, Plus, Trash2, X } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { EFFORTS, PRIORITIES, STATUSES, statusInfo, type Task, type TaskComment } from '@/lib/types'
import { cn, hostOf, newId, normalizeUrl } from '@/lib/utils'
import { useStore } from '@/state/store'
import { Button } from './ui/button'
import { Dialog, DialogContent } from './ui/dialog'
import { Input, Label, Select, Textarea } from './ui/input'
import { RichTextEditor } from './RichText'
import { useFeature } from '@/state/features'
import { effortGuess, priorityGuess } from '@/lib/estimate'
import { PriorityIcon } from './PriorityIcon'

/*
  The full task view. Everything saves as you go: text fields save when you click away,
  dropdowns and checkboxes save immediately. There's no "Save" button to forget.
*/
export function TaskDialog({ taskId, onClose }: { taskId: string | null; onClose: () => void }) {
  const { tasks } = useStore()
  const task = tasks.find((t) => t.id === taskId)
  return (
    <Dialog open={!!task} onOpenChange={(o) => !o && onClose()}>
      {task && (
        <DialogContent title={task.title} className="max-w-3xl">
          <TaskEditor key={task.id} task={task} onClose={onClose} />
        </DialogContent>
      )}
    </Dialog>
  )
}

function TaskEditor({ task, onClose }: { task: Task; onClose: () => void }) {
  const { updateTask, deleteTask, projects, tasks } = useStore()
  const allStakeholders = [...new Set(tasks.flatMap((t) => t.stakeholders))].sort((a, b) => a.localeCompare(b))
  const set = (patch: Partial<Task>) => updateTask(task.id, patch)
  const [title, setTitle] = useState(task.title)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const startHere = useFeature('startHere')
  useFeature('aiEstimates') // re-draw when AI estimates are switched on or off
  const guessedPriority = priorityGuess(task)
  const guessedEffort = effortGuess(task)
  // Dismissing keeps the fingerprint, so the same text isn't sent to Claude again.
  const dismiss = (field: 'effort' | 'priority') => task.aiGuess && set({ aiGuess: { ...task.aiGuess, [field]: null } })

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

          <Checklist task={task} set={set} />
          <Links task={task} set={set} />
          <Images task={task} set={set} />
          <Comments task={task} set={set} />
        </div>

        {/* Details sidebar */}
        <aside className="space-y-4 md:border-l md:pl-5">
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
            <Select value={task.projectId ?? ''} onChange={(e) => set({ projectId: e.target.value || null })}>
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
            {guessedPriority && (
              <GuessRow onUse={() => set({ priority: guessedPriority })} onDismiss={() => dismiss('priority')}>
                <PriorityIcon priority={guessedPriority} className="size-3.5" />
                {PRIORITIES.find((p) => p.id === guessedPriority)?.label}
              </GuessRow>
            )}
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
              {guessedEffort && (
                <GuessRow onUse={() => set({ effort: guessedEffort })} onDismiss={() => dismiss('effort')}>
                  <span title={EFFORTS.find((x) => x.id === guessedEffort)?.hint}>{EFFORTS.find((x) => x.id === guessedEffort)?.label}</span>
                </GuessRow>
              )}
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

      <footer className="flex items-center justify-between gap-2 border-t px-5 py-3">
        {confirmDelete ? (
          <div className="flex items-center gap-2 text-sm">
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
          <Button size="sm" variant="ghost" className="text-muted-foreground hover:text-destructive" onClick={() => setConfirmDelete(true)}>
            <Trash2 /> Delete
          </Button>
        )}
        <Button size="sm" onClick={onClose}>
          Done
        </Button>
      </footer>
    </div>
  )
}

/** "Claude guesses: High  [Use]  [x]". Picking a value in the dropdown above also replaces the guess. */
function GuessRow({ children, onUse, onDismiss }: { children: React.ReactNode; onUse: () => void; onDismiss: () => void }) {
  return (
    <div className="flex items-center gap-1 rounded-md border border-dashed px-2 py-1 text-xs text-muted-foreground">
      <Sparkles className="size-3 shrink-0" aria-hidden />
      <span className="flex min-w-0 flex-1 items-center gap-1 truncate" title="Claude’s guess from the title and description">
        Guess: {children}
      </span>
      <button type="button" onClick={onUse} className="cursor-pointer rounded px-1.5 py-0.5 font-medium text-foreground hover:bg-accent">
        Use
      </button>
      <button type="button" onClick={onDismiss} aria-label="Dismiss guess" className="cursor-pointer rounded p-0.5 hover:bg-accent hover:text-foreground">
        <X className="size-3" />
      </button>
    </div>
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
            <span className={cn('flex-1 text-sm', item.done && 'text-muted-foreground line-through')}>{item.text}</span>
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
