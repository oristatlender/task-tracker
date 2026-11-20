import { Clock, Cloud, Download, HardDrive, Keyboard, LogOut, Palette, Settings2, Upload, UserRound } from 'lucide-react'
import { useRef, useState, type ReactNode } from 'react'
import type { Account } from '@/lib/account'
import { exportBackup, readBackup } from '@/lib/backup'
import { cn } from '@/lib/utils'
import { useFeature } from '@/state/features'
import { useStore } from '@/state/store'
import { useTheme, type ThemeMode } from '@/state/theme'
import { Button } from './ui/button'
import { Dialog, DialogContent } from './ui/dialog'
import { Input } from './ui/input'
import { TimeCodesSettings } from './time/TimeCodesSettings'

export type SettingsSection = 'general' | 'account' | 'appearance' | 'time' | 'shortcuts'

const SECTIONS: { id: SettingsSection; label: string; icon: typeof Settings2 }[] = [
  { id: 'general', label: 'General', icon: Settings2 },
  { id: 'account', label: 'Account', icon: UserRound },
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'time', label: 'Time tracking', icon: Clock },
  { id: 'shortcuts', label: 'Keyboard shortcuts', icon: Keyboard },
]

/*
  The Settings window. Modeled on Claude's desktop app: a list of sections on the left,
  and on the right a stack of rows, each with a label, a one-line explanation, and its control.
  To add a new section later: add it to SECTIONS above and give it a block in the right-hand pane.
*/
export function SettingsDialog({
  open,
  onOpenChange,
  account,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  account?: Account
}) {
  // Reopening Settings returns you to the section you were last on.
  const [section, setSection] = useState<SettingsSection>('general')

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Settings" className="h-[min(640px,88vh)] max-w-3xl overflow-hidden p-0" onOpenAutoFocus={(e) => e.preventDefault()}>
        <div className="flex h-12 shrink-0 items-center border-b px-5">
          <h2 className="font-semibold">Settings</h2>
        </div>

        <div className="flex min-h-0 flex-1 flex-col md:flex-row">
          {/* Section list: a column on desktop, a row of tabs on phones. */}
          <nav className="flex shrink-0 gap-0.5 overflow-x-auto border-b p-2 md:w-52 md:flex-col md:border-r md:border-b-0 md:p-3">
            {SECTIONS.map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                onClick={() => setSection(id)}
                className={cn(
                  'flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm whitespace-nowrap transition-colors hover:bg-accent',
                  section === id ? 'bg-accent font-medium text-foreground' : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Icon className="size-4" /> {label}
              </button>
            ))}
            {account && (
              <button
                onClick={account.signOut}
                className="ml-auto flex cursor-pointer items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm whitespace-nowrap text-muted-foreground transition-colors hover:bg-accent hover:text-foreground md:mt-auto md:ml-0"
              >
                <LogOut className="size-4" /> Log out
              </button>
            )}
          </nav>

          <div className="scroll-thin min-h-0 flex-1 overflow-y-auto px-5 py-4 md:px-6">
            {section === 'general' && <General />}
            {section === 'account' && <AccountSection account={account} />}
            {section === 'appearance' && <Appearance />}
            {section === 'time' && <TimeTracking />}
            {section === 'shortcuts' && <Shortcuts />}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}

/* ---------- Sections ---------- */

const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform)
const MOD = isMac ? '⌘' : 'Ctrl'
const ALT = isMac ? '⌥' : 'Alt'
const SHIFT = isMac ? '⇧' : 'Shift'

/** Every keyboard shortcut in the app. Each entry is the keys pressed together, then what it does. */
function Shortcuts() {
  // The timer is part of time tracking, so its shortcuts only apply when both are on.
  const timerOn = useFeature('taskTimer').on
  const timeTrackingOn = useFeature('timeTracking').on
  const taskTimer = timerOn && timeTrackingOn
  const groups: { title: string; items: [string[], string][] }[] = [
    {
      title: 'Anywhere',
      items: [
        [['N'], 'New task'],
        [['['], 'Collapse or pin the sidebar'],
        [[MOD, ','], 'Open Settings'],
        [['Esc'], 'Close the open window'],
      ],
    },
    {
      title: 'In a task',
      items: [
        [['←'], 'Previous task'],
        [['→'], 'Next task'],
        [[MOD, 'Enter'], 'Post a comment'],
      ],
    },
  ]
  if (taskTimer)
    groups.push({
      title: 'Timer',
      items: [
        [[ALT, SHIFT, 'S'], 'Start or stop the timer'],
        [[ALT, SHIFT, 'P'], 'Open or close the pop-out'],
        [[MOD, 'Enter'], 'Save the note when the timer stops'],
      ],
    })

  return (
    <>
      <SectionTitle>Keyboard shortcuts</SectionTitle>
      {groups.map((g, i) => (
        <div key={g.title} className={cn(i > 0 && 'pt-5')}>
          <div className="pb-1 text-xs font-medium text-muted-foreground">{g.title}</div>
          {g.items.map(([keys, label]) => (
            <div key={label} className="flex items-center justify-between gap-4 border-b py-2.5 text-sm last:border-b-0">
              <span>{label}</span>
              <span className="flex shrink-0 gap-1">
                {keys.map((k) => (
                  <kbd key={k} className="min-w-6 rounded border bg-muted px-1.5 py-0.5 text-center font-sans text-xs text-muted-foreground shadow-xs">
                    {k}
                  </kbd>
                ))}
              </span>
            </div>
          ))}
        </div>
      ))}
    </>
  )
}

function General() {
  const store = useStore()
  const startHere = useFeature('startHere')
  const fileRef = useRef<HTMLInputElement>(null)
  const synced = store.backend.kind === 'supabase'

  return (
    <>
      <SectionTitle>General</SectionTitle>
      <Row label={startHere.label} description="Pick how much time you have and get one task to start with. Also shows size tags on cards.">
        <Switch checked={startHere.on} onChange={startHere.toggle} label={startHere.label} />
      </Row>

      <SectionTitle className="pt-6">Your data</SectionTitle>
      <Row label="Where it's saved" description={synced ? 'Synced to your database, so it follows you to any device you sign in on.' : 'Saved in this browser only. Clearing your browser data would erase it.'}>
        <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
          {synced ? <Cloud className="size-4" /> : <HardDrive className="size-4" />}
          {synced ? 'Database' : 'This browser'}
        </span>
      </Row>
      <Row label="Download backup" description="Save every project and task to a file on your computer.">
        <Button variant="secondary" size="sm" onClick={() => exportBackup(store.projects, store.tasks, store.timeCodes, store.timeEntries, store.projectGroups)}>
          <Download /> Download
        </Button>
      </Row>
      <Row label="Restore from backup" description="Add the projects and tasks from a backup file. Nothing you have now is removed.">
        <Button variant="secondary" size="sm" onClick={() => fileRef.current?.click()}>
          <Upload /> Choose file…
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            try {
              const data = await readBackup(f)
              if (confirm(`Add ${data.projects.length} projects and ${data.tasks.length} tasks from this backup?`)) await store.importData(data)
            } catch (err) {
              alert(`That file couldn't be read: ${(err as Error).message}`)
            }
          }}
        />
      </Row>
    </>
  )
}

function TimeTracking() {
  const timeTracking = useFeature('timeTracking')
  const taskTimer = useFeature('taskTimer')
  return (
    <>
      <SectionTitle>Time tracking</SectionTitle>
      <Row
        label={`${timeTracking.label} (beta)`}
        description="Log time on tasks against your timesheet codes, and get a weekly summary to export. Adds a Timesheet page to the sidebar."
      >
        <Switch checked={timeTracking.on} onChange={timeTracking.toggle} label={timeTracking.label} />
      </Row>
      {/* The timer logs to your timesheet, so it only exists while time tracking is on. */}
      {timeTracking.on && (
        <Row label={`${taskTimer.label} (beta)`} description="Time a task from its window, keep the clock in a small pop-out, and write what you did when you stop.">
          <Switch checked={taskTimer.on} onChange={taskTimer.toggle} label={taskTimer.label} />
        </Row>
      )}
      {timeTracking.on && (
        <div className="pt-4">
          <TimeCodesSettings />
        </div>
      )}
    </>
  )
}

function AccountSection({ account }: { account?: Account }) {
  if (!account) {
    return (
      <>
        <SectionTitle>Account</SectionTitle>
        <p className="py-3 text-sm text-muted-foreground">
          There's no sign-in in this version: everything is saved in this browser. Connect a database to get an account that syncs across devices.
        </p>
      </>
    )
  }
  return (
    <>
      <SectionTitle>Account</SectionTitle>
      <NameRow account={account} />
      <Row label="Email" description="The address you sign in with.">
        <span className="truncate text-sm text-muted-foreground">{account.email}</span>
      </Row>
      <PasswordRow account={account} />
    </>
  )
}

function NameRow({ account }: { account: Account }) {
  const [value, setValue] = useState(account.name)
  const [status, setStatus] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')

  const save = async () => {
    const v = value.trim()
    if (!v || v === account.name) return setValue(account.name)
    setStatus('saving')
    try {
      await account.updateName(v)
      setStatus('saved')
      window.setTimeout(() => setStatus('idle'), 1500)
    } catch {
      setStatus('error')
    }
  }

  return (
    <Row
      label="Name"
      description={status === 'error' ? "Couldn't save your name. Try again." : status === 'saved' ? 'Saved.' : 'Shown at the bottom of the sidebar.'}
      descriptionClassName={status === 'error' ? 'text-destructive' : undefined}
    >
      <Input
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') {
            e.stopPropagation()
            setValue(account.name)
          }
        }}
        disabled={status === 'saving'}
        className="h-8 w-56 bg-secondary/60"
        aria-label="Name"
      />
    </Row>
  )
}

function PasswordRow({ account }: { account: Account }) {
  const [editing, setEditing] = useState(false)
  const [pw, setPw] = useState('')
  const [msg, setMsg] = useState<{ text: string; error?: boolean } | null>(null)
  const [busy, setBusy] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (pw.length < 6) return setMsg({ text: 'Use at least 6 characters.', error: true })
    setBusy(true)
    try {
      await account.changePassword(pw)
      setMsg({ text: 'Password changed.' })
      setEditing(false)
      setPw('')
    } catch (err) {
      setMsg({ text: (err as Error).message || "Couldn't change your password.", error: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <Row
      label="Password"
      description={msg?.text ?? 'Change the password you sign in with.'}
      descriptionClassName={msg?.error ? 'text-destructive' : undefined}
    >
      {editing ? (
        <form onSubmit={submit} className="flex items-center gap-2">
          <Input
            type="password"
            autoComplete="new-password"
            autoFocus
            placeholder="New password"
            value={pw}
            onChange={(e) => setPw(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.stopPropagation()
                setEditing(false)
                setPw('')
                setMsg(null)
              }
            }}
            className="h-8 w-40"
          />
          <Button type="submit" size="sm" disabled={busy}>
            Save
          </Button>
        </form>
      ) : (
        <Button variant="secondary" size="sm" onClick={() => (setEditing(true), setMsg(null))}>
          Change
        </Button>
      )}
    </Row>
  )
}

function Appearance() {
  const { mode, setMode } = useTheme()

  return (
    <>
      <SectionTitle>Appearance</SectionTitle>
      <Row label="Theme" description="System matches your computer and switches on its own.">
        <Segmented<ThemeMode>
          value={mode}
          onChange={setMode}
          options={[
            { value: 'light', label: 'Light' },
            { value: 'dark', label: 'Dark' },
            { value: 'system', label: 'System' },
          ]}
        />
      </Row>
    </>
  )
}

/* ---------- Building blocks ---------- */

function SectionTitle({ children, className }: { children: ReactNode; className?: string }) {
  return <h3 className={cn('pb-1 text-base font-semibold', className)}>{children}</h3>
}

/** One setting: label and explanation on the left, its control on the right. */
function Row({ label, description, descriptionClassName, children }: { label: string; description?: string; descriptionClassName?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-3 border-b py-4 last:border-b-0 sm:flex-row sm:items-center sm:justify-between sm:gap-6">
      <div className="min-w-0 space-y-0.5">
        <div className="text-sm font-medium">{label}</div>
        {description && <p className={cn('text-sm text-muted-foreground', descriptionClassName)}>{description}</p>}
      </div>
      <div className="flex shrink-0 items-center">{children}</div>
    </div>
  )
}

/** An on/off switch. */
function Switch({ checked, onChange, label }: { checked: boolean; onChange: () => void; label: string }) {
  return (
    <button
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={onChange}
      className={cn(
        'relative h-6 w-10 cursor-pointer rounded-full transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50',
        checked ? 'bg-primary' : 'bg-input',
      )}
    >
      <span
        className={cn(
          'absolute top-0.5 left-0.5 size-5 rounded-full bg-background shadow-sm transition-transform duration-150',
          checked && 'translate-x-4',
        )}
      />
    </button>
  )
}

/** A row of options where exactly one is picked, like Light / Dark / System. */
function Segmented<T extends string>({ value, onChange, options }: { value: T; onChange: (v: T) => void; options: { value: T; label: string }[] }) {
  return (
    <div role="radiogroup" className="flex rounded-lg bg-secondary p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cn(
            'cursor-pointer rounded-md px-3 py-1 text-sm transition-colors',
            value === o.value ? 'bg-background font-medium text-foreground shadow-xs' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}
