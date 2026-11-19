import { WORK, isVacation } from './timeCodeOptions'
import type { Project, Task, TimeCode, TimeEntry } from './types'

/*
  Helpers for time tracking: dates, the Sunday-to-Saturday week, "1:30"-style hours,
  reading a list of codes from a spreadsheet, and writing the weekly CSV.
*/

/** Your timesheet takes time in 15-minute steps, so everything is rounded up to the next 15. */
export const STEP = 15
export const WEEK_TARGET_MINUTES = 40 * 60
export const QUICK_AMOUNTS = [15, 30, 60, 120] as const

export const roundUp = (minutes: number) => Math.max(STEP, Math.ceil(minutes / STEP) * STEP)

/** Today's date as YYYY-MM-DD, in your own time zone. */
export function todayISO() {
  return toISO(new Date())
}

export function toISO(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function fromISO(iso: string) {
  return new Date(iso + 'T00:00:00')
}

export function addDays(iso: string, n: number) {
  const d = fromISO(iso)
  d.setDate(d.getDate() + n)
  return toISO(d)
}

/** The Sunday that starts the week containing `iso`. */
export function weekStart(iso: string) {
  return addDays(iso, -fromISO(iso).getDay())
}

/** The seven dates (Sun → Sat) of the week starting on `start`. */
export function weekDays(start: string) {
  return Array.from({ length: 7 }, (_, i) => addDays(start, i))
}

/** 90 → "1:30", the way the timesheet shows hours. */
export function hm(minutes: number) {
  return `${Math.floor(minutes / 60)}:${String(minutes % 60).padStart(2, '0')}`
}

/** 90 → "1h 30m", 30 → "30m", 120 → "2h". For buttons and lists. */
export function friendly(minutes: number) {
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  return [h && `${h}h`, m && `${m}m`].filter(Boolean).join(' ') || '0m'
}

/**
 * Read what someone typed as an amount of time. Understands "1:30", "1.5", "1.5h", "90m", "45", "1h 30m".
 * A bare number under 10 (or with a decimal point) is read as hours; 10 and up as minutes.
 */
export function parseDuration(text: string): number | null {
  const t = text.trim().toLowerCase()
  if (!t) return null
  let m: RegExpMatchArray | null
  if ((m = t.match(/^(\d+):(\d{1,2})$/))) return +m[1] * 60 + +m[2]
  if ((m = t.match(/^(?:(\d+(?:\.\d+)?)\s*h(?:ours?|rs?)?)?\s*(?:(\d+)\s*m(?:in(?:utes?|s)?)?)?$/)) && (m[1] || m[2]))
    return Math.round((m[1] ? +m[1] * 60 : 0) + (m[2] ? +m[2] : 0))
  if ((m = t.match(/^\d+(?:\.\d+)?$/))) {
    const n = +t
    // "1", "2", "1.5" read as hours; "10", "45", "90" read as minutes.
    return Math.round(n < 10 || !Number.isInteger(n) ? n * 60 : n)
  }
  return null
}

export function dayLabel(iso: string, style: 'short' | 'long' = 'short') {
  const d = fromISO(iso)
  if (iso === todayISO()) return 'Today'
  if (iso === addDays(todayISO(), -1)) return 'Yesterday'
  return d.toLocaleDateString(undefined, style === 'short' ? { weekday: 'short', month: 'numeric', day: 'numeric' } : { weekday: 'long', month: 'short', day: 'numeric' })
}

/** The name shown for a code in lists: the nickname, or its activity if there's no nickname. */
export function codeName(c: TimeCode | undefined) {
  if (!c) return 'No code'
  if (isVacation(c.timeCode)) return c.nickname || 'Vacation'
  return c.nickname || c.activity || c.project || c.application || 'Untitled code'
}

/** The full timesheet line for a code, for tooltips. */
export function codeDetails(c: TimeCode) {
  return [c.timeCode, c.application, c.project, c.activity].filter(Boolean).join('\n')
}

/** Two codes are the same line on the timesheet when all four parts match. */
export function sameCode(a: Pick<TimeCode, 'timeCode' | 'application' | 'project' | 'activity'>, b: typeof a) {
  const n = (s: string) => s.trim().toLowerCase()
  return n(a.timeCode) === n(b.timeCode) && n(a.application) === n(b.application) && n(a.project) === n(b.project) && n(a.activity) === n(b.activity)
}

/* ---------- Importing a list of codes ---------- */

export type CodeDraft = Pick<TimeCode, 'nickname' | 'timeCode' | 'application' | 'project' | 'activity'>
export const DEFAULT_TIME_CODE = WORK

/** The column order assumed when the pasted rows have no header row. Also the template's order. */
export const IMPORT_COLUMNS = ['Nickname', 'Time code', 'Application', 'Project', 'Activity'] as const

/** Split CSV or tab-separated text into rows of cells. Handles "quoted, values". */
export function parseTable(text: string): string[][] {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? ''
  const sep = firstLine.includes('\t') ? '\t' : firstLine.includes(';') && !firstLine.includes(',') ? ';' : ','
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"'
        i++
      } else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"' && cell === '') quoted = true
    else if (ch === sep) {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else cell += ch
  }
  if (cell !== '' || row.length) {
    row.push(cell)
    rows.push(row)
  }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean))
}

/** Which of our fields a header cell names, if any. */
function headerField(cell: string): keyof CodeDraft | null {
  const c = cell.toLowerCase().replace(/[^a-z]/g, '')
  if (/^(nickname|name|shortname|label)$/.test(c)) return 'nickname'
  if (/^(timecode|timecodes|code|timetype|type)$/.test(c)) return 'timeCode'
  if (/^(application|applications|app|appcode|applicationcode)$/.test(c)) return 'application'
  if (/^(project|projects|projectcode|projectnumber)$/.test(c)) return 'project'
  if (/^(activity|activities|activitytype|task|tasktype)$/.test(c)) return 'activity'
  return null
}

/**
 * Turn pasted spreadsheet text into codes. If the first row is a header (it names columns like
 * "Application" or "Activity") the columns can be in any order; otherwise IMPORT_COLUMNS is assumed.
 */
export function readCodes(text: string): { codes: CodeDraft[]; usedHeader: boolean } {
  const rows = parseTable(text)
  if (!rows.length) return { codes: [], usedHeader: false }
  const header = rows[0].map(headerField)
  const usedHeader = header.filter(Boolean).length >= 2
  const fields: (keyof CodeDraft | null)[] = usedHeader ? header : ['nickname', 'timeCode', 'application', 'project', 'activity']
  const codes = (usedHeader ? rows.slice(1) : rows)
    .map((r) => {
      const c: CodeDraft = { nickname: '', timeCode: '', application: '', project: '', activity: '' }
      fields.forEach((f, i) => f && r[i] && (c[f] = r[i]))
      if (!c.timeCode) c.timeCode = DEFAULT_TIME_CODE
      return c
    })
    .filter((c) => isVacation(c.timeCode) || c.application || c.project || c.activity)
  return { codes, usedHeader }
}

/* ---------- Weekly summary ---------- */

export interface SummaryRow {
  key: string
  task: Task | null
  code: TimeCode | undefined
  /** Minutes per day, Sun → Sat. */
  days: number[]
  total: number
  notes: string[]
}

/** Group a week's entries into rows: one per task + code (or per code, when `byCodeOnly`). */
export function summarize(entries: TimeEntry[], days: string[], tasks: Task[], codes: TimeCode[], byCodeOnly = false): SummaryRow[] {
  const rows = new Map<string, SummaryRow>()
  for (const e of entries) {
    const d = days.indexOf(e.date)
    if (d === -1) continue
    const task = byCodeOnly ? null : (tasks.find((t) => t.id === e.taskId) ?? null)
    const key = `${byCodeOnly ? '' : (task?.id ?? '-')}|${e.codeId ?? '-'}`
    let row = rows.get(key)
    if (!row) {
      row = { key, task, code: codes.find((c) => c.id === e.codeId), days: Array(7).fill(0), total: 0, notes: [] }
      rows.set(key, row)
    }
    row.days[d] += e.minutes
    row.total += e.minutes
    if (e.note && !row.notes.includes(e.note)) row.notes.push(e.note)
  }
  return [...rows.values()].sort((a, b) => b.total - a.total)
}

/** What a row is called in the "By task" table. Time not tied to a task uses its notes. */
export function rowTitle(row: SummaryRow) {
  if (row.task) return row.task.title
  return row.notes.length ? row.notes.join(', ') : 'Other (not on a task)'
}

/** The week as a CSV file that opens in Excel or Google Sheets. */
export function weekCsv(start: string, entries: TimeEntry[], tasks: Task[], projects: Project[], codes: TimeCode[]) {
  const days = weekDays(start)
  const dayHeads = days.map((d) => fromISO(d).toLocaleDateString('en-US', { weekday: 'short', month: 'numeric', day: 'numeric' }))
  const q = (v: string | number) => {
    const s = String(v)
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const line = (cells: (string | number)[]) => cells.map(q).join(',')
  const codeCells = (c: TimeCode | undefined) => [codeName(c), c?.timeCode ?? '', c?.application ?? '', c?.project ?? '', c?.activity ?? '']
  const hoursCells = (r: SummaryRow) => [...r.days.map((m) => (m ? hm(m) : '')), hm(r.total), (r.total / 60).toFixed(2)]

  const byTask = summarize(entries, days, tasks, codes)
  const byCode = summarize(entries, days, tasks, codes, true)
  const total = byCode.reduce((s, r) => s + r.total, 0)
  const out: string[] = []
  out.push(line([`Week of ${days[0]} to ${days[6]}`]))
  out.push('')
  out.push(line(['TIME BY TASK']))
  out.push(line(['Task', 'Board project', 'Code nickname', 'Time code', 'Application', 'Project', 'Activity', ...dayHeads, 'Total (H:MM)', 'Total (hours)']))
  for (const r of byTask) {
    const project = projects.find((p) => p.id === r.task?.projectId)
    out.push(line([rowTitle(r), project?.name ?? '', ...codeCells(r.code), ...hoursCells(r)]))
  }
  out.push('')
  out.push(line(['TIME BY CODE (one row per timesheet line)']))
  out.push(line(['Code nickname', 'Time code', 'Application', 'Project', 'Activity', ...dayHeads, 'Total (H:MM)', 'Total (hours)']))
  for (const r of byCode) out.push(line([...codeCells(r.code), ...hoursCells(r)]))
  const dayTotals = days.map((_, i) => byCode.reduce((s, r) => s + r.days[i], 0))
  out.push(line(['TOTAL', '', '', '', '', ...dayTotals.map((m) => (m ? hm(m) : '')), hm(total), (total / 60).toFixed(2)]))
  return out.join('\r\n') + '\r\n'
}

/** Hand the browser a file to save. */
export function downloadFile(name: string, text: string, type = 'text/csv') {
  // The BOM at the start tells Excel the file is UTF-8, so names with accents or emoji survive.
  const blob = new Blob(['﻿' + text], { type: `${type};charset=utf-8` })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = name
  a.click()
  URL.revokeObjectURL(a.href)
}
