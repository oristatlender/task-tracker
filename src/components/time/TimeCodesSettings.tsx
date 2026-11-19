import { Archive, ArchiveRestore, ChevronDown, Copy, Download, FileUp, Pencil, Plus, Trash2 } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import type { TimeCode } from '@/lib/types'
import { DEFAULT_TIME_CODE, IMPORT_COLUMNS, codeName, downloadFile, friendly, readCodes, sameCode, type CodeDraft } from '@/lib/time'
import { cn } from '@/lib/utils'
import { useStore } from '@/state/store'
import { Button } from '../ui/button'
import { ACTIVITY_OPTIONS, ALL_PROJECTS_2026, PROJECT_GROUPS_2026, PROJECT_GUIDES, type ProjectGuide, SUGGESTED_APPLICATION, TIME_CODE_OPTIONS, isVacation } from '@/lib/timeCodeOptions'
import { Input, Label, Select, Textarea } from '../ui/input'

/*
  Settings → Time tracking → Time codes. Your list of timesheet lines.
  Add them one at a time, or paste/import a whole list from a spreadsheet.
  Codes you've logged time against can be archived (hidden from pickers) but not deleted,
  so past weeks still add up.
*/
export function TimeCodesSettings() {
  const { timeCodes, timeEntries, tasks, addTimeCodes, updateTimeCode, deleteTimeCode } = useStore()
  const [mode, setMode] = useState<'list' | 'add' | 'import'>('list')
  const [editing, setEditing] = useState<string | null>(null)
  // When duplicating, the new code's form starts filled in with a copy of this one.
  const [copyOf, setCopyOf] = useState<TimeCode | null>(null)
  const [showArchived, setShowArchived] = useState(false)

  const usage = useMemo(() => {
    const m = new Map<string, { tasks: number; minutes: number }>()
    for (const c of timeCodes) m.set(c.id, { tasks: 0, minutes: 0 })
    for (const t of tasks) t.timeCodeIds.forEach((id) => m.get(id) && m.get(id)!.tasks++)
    for (const e of timeEntries) if (e.codeId && m.get(e.codeId)) m.get(e.codeId)!.minutes += e.minutes
    return m
  }, [timeCodes, tasks, timeEntries])

  const active = timeCodes.filter((c) => !c.archived)
  const archived = timeCodes.filter((c) => c.archived)

  return (
    <>
      <h3 className="pb-1 text-sm font-semibold">Time codes</h3>
      <p className="text-sm text-muted-foreground">
        Each code is one line on your timesheet: the time code, application, project and activity. Give it a short nickname so it's easy to spot. Then add codes to
        tasks (or to a project, so its new tasks get them automatically).
      </p>

      <div className="flex flex-wrap gap-2 py-4">
        <Button size="sm" onClick={() => (setMode('add'), setEditing(null), setCopyOf(null))} disabled={mode === 'add'}>
          <Plus /> Add code
        </Button>
        <Button size="sm" variant="secondary" onClick={() => (setMode('import'), setEditing(null))} disabled={mode === 'import'}>
          <FileUp /> Import list
        </Button>
      </div>

      {mode === 'add' && (
        <CodeForm
          key={copyOf?.id ?? 'new'}
          copyOf={copyOf ?? undefined}
          onCancel={() => setMode('list')}
          onSave={(draft) => {
            addTimeCodes([draft])
            setMode('list')
          }}
          existing={timeCodes}
        />
      )}
      {mode === 'import' && <ImportCodes existing={timeCodes} onDone={() => setMode('list')} />}

      {timeCodes.length === 0 && mode === 'list' && (
        <div className="rounded-lg border border-dashed p-4 text-sm text-muted-foreground">
          No codes yet. Add one by hand, or import your list from a spreadsheet.
        </div>
      )}

      <ul className="divide-y">
        {active.map((c) =>
          editing === c.id ? (
            <li key={c.id} className="py-3">
              <CodeForm
                code={c}
                existing={timeCodes}
                onCancel={() => setEditing(null)}
                onSave={(draft) => {
                  updateTimeCode(c.id, draft)
                  setEditing(null)
                }}
              />
            </li>
          ) : (
            <CodeRow
              key={c.id}
              code={c}
              usage={usage.get(c.id)}
              onEdit={() => (setEditing(c.id), setMode('list'))}
              onDuplicate={() => (setCopyOf(c), setEditing(null), setMode('add'))}
              onArchive={() => updateTimeCode(c.id, { archived: true })}
              onDelete={() => deleteTimeCode(c.id)}
            />
          ),
        )}
      </ul>

      {archived.length > 0 && (
        <div className="pt-4">
          <button onClick={() => setShowArchived((v) => !v)} className="flex cursor-pointer items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
            <ChevronDown className={cn('size-4 transition-transform', !showArchived && '-rotate-90')} />
            Archived ({archived.length})
          </button>
          {showArchived && (
            <ul className="divide-y opacity-80">
              {archived.map((c) => (
                <CodeRow key={c.id} code={c} usage={usage.get(c.id)} onRestore={() => updateTimeCode(c.id, { archived: false })} onDelete={() => deleteTimeCode(c.id)} />
              ))}
            </ul>
          )}
        </div>
      )}
    </>
  )
}

function CodeRow({
  code,
  usage,
  onEdit,
  onDuplicate,
  onArchive,
  onRestore,
  onDelete,
}: {
  code: TimeCode
  usage?: { tasks: number; minutes: number }
  onEdit?: () => void
  onDuplicate?: () => void
  onArchive?: () => void
  onRestore?: () => void
  onDelete: () => void
}) {
  const [confirming, setConfirming] = useState(false)
  const hasTime = (usage?.minutes ?? 0) > 0
  return (
    <li className="group flex items-start gap-3 py-3">
      <div className="min-w-0 flex-1">
        <div className="text-sm font-medium">{codeName(code)}</div>
        <div className="mt-0.5 space-y-px text-xs text-muted-foreground">
          {[code.timeCode, code.application, code.project, code.activity].filter(Boolean).map((part, i) => (
            <div key={i} className="break-words">
              {part}
            </div>
          ))}
        </div>
        {usage && (usage.tasks > 0 || hasTime) && (
          <div className="mt-1 text-[11px] text-muted-foreground">
            {usage.tasks > 0 && `On ${usage.tasks} task${usage.tasks === 1 ? '' : 's'}`}
            {usage.tasks > 0 && hasTime && ' · '}
            {hasTime && `${friendly(usage.minutes)} logged`}
          </div>
        )}
      </div>
      {confirming ? (
        <div className="flex shrink-0 items-center gap-1.5 text-xs">
          <span>Delete?</span>
          <Button size="xs" variant="destructive" onClick={onDelete}>
            Delete
          </Button>
          <Button size="xs" variant="ghost" onClick={() => setConfirming(false)}>
            Cancel
          </Button>
        </div>
      ) : (
        <div className="flex shrink-0 items-center gap-0.5 text-muted-foreground">
          {onEdit && (
            <IconButton label="Edit" onClick={onEdit}>
              <Pencil />
            </IconButton>
          )}
          {onDuplicate && (
            <IconButton label="Duplicate (start a new code from this one)" onClick={onDuplicate}>
              <Copy />
            </IconButton>
          )}
          {onArchive && (
            <IconButton label="Archive (hide from pickers, keep its time)" onClick={onArchive}>
              <Archive />
            </IconButton>
          )}
          {onRestore && (
            <IconButton label="Restore" onClick={onRestore}>
              <ArchiveRestore />
            </IconButton>
          )}
          {/* Codes with time logged can't be deleted, only archived, so past weeks still add up. */}
          {!hasTime && (
            <IconButton label="Delete" onClick={() => setConfirming(true)} danger>
              <Trash2 />
            </IconButton>
          )}
        </div>
      )}
    </li>
  )
}

function IconButton({ label, onClick, danger, children }: { label: string; onClick: () => void; danger?: boolean; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      title={label}
      aria-label={label}
      className={cn('cursor-pointer rounded-md p-1.5 hover:bg-accent hover:text-foreground [&_svg]:size-3.5', danger && 'hover:text-destructive')}
    >
      {children}
    </button>
  )
}

/** A dropdown that also shows a value from before the lists existed, so editing an old code never loses it. */
function withCurrent(options: readonly string[], current: string) {
  return current && !options.includes(current) ? [current, ...options] : [...options]
}

function CodeForm({ code, copyOf, existing, onSave, onCancel }: { code?: TimeCode; copyOf?: TimeCode; existing: TimeCode[]; onSave: (d: CodeDraft) => void; onCancel: () => void }) {
  const [draft, setDraft] = useState<CodeDraft>(() => {
    const from = code ?? copyOf
    return {
      nickname: code ? code.nickname : copyOf?.nickname ? `${copyOf.nickname} (copy)` : '',
      timeCode: from?.timeCode ?? DEFAULT_TIME_CODE,
      application: from?.application ?? '',
      project: from?.project ?? '',
      activity: from?.activity ?? '',
    }
  })
  const set = (patch: Partial<CodeDraft>) => setDraft((d) => ({ ...d, ...patch }))
  const vacation = isVacation(draft.timeCode)
  const trimmed = Object.fromEntries(Object.entries(draft).map(([k, v]) => [k, v.trim()])) as CodeDraft
  // Vacation is just hours, so the other parts are left blank.
  const final: CodeDraft = vacation ? { ...trimmed, application: '', project: '', activity: '' } : trimmed
  const empty = !vacation && !final.application && !final.project && !final.activity
  const duplicate = existing.find((c) => c.id !== code?.id && sameCode(c, final))
  const guide = PROJECT_GUIDES[draft.project]
  const oldProject = draft.project && !ALL_PROJECTS_2026.includes(draft.project) ? draft.project : ''

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault()
        if (!empty) onSave(final)
      }}
      onKeyDown={(e) => e.key === 'Escape' && (e.stopPropagation(), onCancel())}
      data-escape-cancels
      className="mb-4 space-y-3 rounded-lg border bg-secondary/30 p-4"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="code-nickname">Nickname</Label>
          <Input
            id="code-nickname"
            autoFocus
            value={draft.nickname}
            onChange={(e) => set({ nickname: e.target.value })}
            placeholder={vacation ? 'Vacation' : 'e.g. Team admin'}
            className="h-8 bg-background"
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="code-timeCode">Time code</Label>
          <Select id="code-timeCode" value={draft.timeCode} onChange={(e) => set({ timeCode: e.target.value })} className="h-8 bg-background">
            {withCurrent(TIME_CODE_OPTIONS, draft.timeCode).map((o) => (
              <option key={o}>{o}</option>
            ))}
          </Select>
        </div>
        {vacation ? (
          <p className="text-xs text-muted-foreground sm:col-span-2">Vacation doesn't need an application, project or activity. Just log the hours against this code.</p>
        ) : (
          <>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="code-application">Application</Label>
              <Input
                id="code-application"
                value={draft.application}
                onChange={(e) => set({ application: e.target.value })}
                placeholder="e.g. 24971"
                className="h-8 bg-background"
              />
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="code-project">Project (business case)</Label>
              <Select
                id="code-project"
                value={draft.project}
                onChange={(e) => {
                  const project = e.target.value
                  const app = SUGGESTED_APPLICATION[project]
                  set({ project, ...(app && !draft.application.trim() ? { application: app } : {}) })
                }}
                className="h-8 bg-background"
              >
                <option value="">Choose a project…</option>
                {oldProject && (
                  <optgroup label="Current value">
                    <option>{oldProject}</option>
                  </optgroup>
                )}
                {PROJECT_GROUPS_2026.map((g) => (
                  <optgroup key={g.label} label={g.note ? `${g.label} (${g.note})` : g.label}>
                    {g.projects.map((p) => (
                      <option key={p}>{p}</option>
                    ))}
                  </optgroup>
                ))}
              </Select>
              {guide && <p className="pt-0.5 text-xs text-muted-foreground">{guide.about}</p>}
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="code-activity">Activity</Label>
              <Select id="code-activity" value={draft.activity} onChange={(e) => set({ activity: e.target.value })} className="h-8 bg-background">
                <option value="">Choose an activity…</option>
                {withCurrent(ACTIVITY_OPTIONS, draft.activity).map((o) => (
                  <option key={o}>{o}</option>
                ))}
              </Select>
              {guide && <ActivityGuide guide={guide} value={draft.activity} onPick={(activity) => set({ activity })} />}
            </div>
          </>
        )}
      </div>
      {duplicate && <p className="text-xs text-amber-700 dark:text-amber-300">You already have this code as “{codeName(duplicate)}”.</p>}
      <div className="flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button size="sm" type="submit" disabled={empty}>
          {code ? 'Save' : 'Add code'}
        </Button>
      </div>
    </form>
  )
}

/**
  For codes with guidance (the admin codes), list which activities go with them and what each one covers.
  Click one to pick it. Warns when the chosen activity isn't one the sheet lists for this code.
*/
function ActivityGuide({ guide, value, onPick }: { guide: ProjectGuide; value: string; onPick: (activity: string) => void }) {
  const entries = Object.entries(guide.activities) as [string, string[]][]
  const notListed = value && !entries.some(([a]) => a === value)
  return (
    <div className="space-y-1.5 pt-1.5">
      {notListed && (
        <p className="text-xs text-amber-700 dark:text-amber-300">
          The admin sheet doesn't list “{value}” for this code. It lists {entries.map(([a]) => a).join(' and ').replace(/ and (?=.* and )/g, ', ')}.
        </p>
      )}
      <div className="text-xs font-medium text-muted-foreground">What goes under each activity for this code</div>
      <div className="grid gap-1.5">
        {entries.map(([activity, examples]) => (
          <button
            key={activity}
            type="button"
            onClick={() => onPick(activity)}
            className={cn(
              'cursor-pointer rounded-md border bg-background px-3 py-2 text-left transition-colors hover:border-ring/60',
              value === activity && 'border-ring ring-[3px] ring-ring/20',
            )}
          >
            <div className="text-xs font-medium">{activity}</div>
            <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs text-muted-foreground">
              {examples.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          </button>
        ))}
      </div>
    </div>
  )
}

function ImportCodes({ existing, onDone }: { existing: TimeCode[]; onDone: () => void }) {
  const { addTimeCodes } = useStore()
  const [text, setText] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)
  const { codes, usedHeader } = useMemo(() => readCodes(text), [text])
  // Skip codes you already have, and repeats within the pasted list.
  const fresh = codes.filter((c, i) => !existing.some((x) => sameCode(x, c)) && codes.findIndex((y) => sameCode(y, c)) === i)
  const skipped = codes.length - fresh.length

  const template = () =>
    downloadFile(
      'time-codes-template.csv',
      [IMPORT_COLUMNS.join(','), 'Team admin,WRK - Work Hours,12345 - Example Application,PRJ-0001 - Example Project,Administration'].join('\r\n') + '\r\n',
    )

  return (
    <div className="mb-4 space-y-3 rounded-lg border bg-secondary/30 p-4">
      <div className="space-y-1">
        <div className="text-sm font-medium">Import a list of codes</div>
        <p className="text-xs text-muted-foreground">
          Copy the rows from Excel or Google Sheets and paste them below, or choose a CSV file. If the first row has headings (like Application, Project, Activity) the
          columns can be in any order. Without headings, use this order: {IMPORT_COLUMNS.join(', ')}.
        </p>
      </div>
      <Textarea
        value={text}
        onChange={(e) => setText(e.target.value)}
        placeholder={`${IMPORT_COLUMNS.join('\t')}\n…`}
        className="min-h-28 bg-background font-mono text-xs"
        autoFocus
      />
      <div className="flex flex-wrap items-center gap-2">
        <Button size="xs" variant="secondary" onClick={() => fileRef.current?.click()}>
          <FileUp /> Choose CSV file…
        </Button>
        <Button size="xs" variant="ghost" onClick={template}>
          <Download /> Download a template
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,.tsv,.txt,text/csv,text/plain"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (f) setText(await f.text())
          }}
        />
      </div>

      {text.trim() && (
        <div className="space-y-2">
          <p className="text-xs text-muted-foreground">
            {codes.length === 0
              ? "Couldn't find any codes in that. Check each row has at least an application, project or activity."
              : `Found ${codes.length} code${codes.length === 1 ? '' : 's'}${usedHeader ? ' (using your headings)' : ''}.${skipped ? ` ${skipped} already in your list, so they'll be skipped.` : ''}`}
          </p>
          {fresh.length > 0 && (
            <div className="scroll-thin max-h-56 overflow-auto rounded-md border bg-background">
              <table className="w-full text-left text-xs">
                <thead className="sticky top-0 bg-secondary">
                  <tr>
                    {IMPORT_COLUMNS.map((h) => (
                      <th key={h} className="px-2 py-1.5 font-medium whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {fresh.map((c, i) => (
                    <tr key={i} className="border-t align-top">
                      <td className="px-2 py-1.5">{c.nickname || <span className="text-muted-foreground">{c.activity}</span>}</td>
                      <td className="px-2 py-1.5">{c.timeCode}</td>
                      <td className="px-2 py-1.5">{c.application}</td>
                      <td className="px-2 py-1.5">{c.project}</td>
                      <td className="px-2 py-1.5">{c.activity}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      <div className="flex justify-end gap-2">
        <Button size="sm" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
        <Button
          size="sm"
          disabled={!fresh.length}
          onClick={() => {
            addTimeCodes(fresh)
            onDone()
          }}
        >
          Add {fresh.length || ''} code{fresh.length === 1 ? '' : 's'}
        </Button>
      </div>
    </div>
  )
}
