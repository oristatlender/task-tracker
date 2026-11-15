import { useCallback, useSyncExternalStore } from 'react'

/*
  "Cards" setting: how much information each card on the board shows.
  Three ready-made levels (Compact, Standard, Detailed) plus Custom, where you tick exactly what you want.
  The title is always shown. Your choice, and your Custom picks, are remembered in this browser.
*/
export const CARD_FIELDS = [
  { id: 'project', label: 'Project' },
  { id: 'priority', label: 'Priority' },
  { id: 'effort', label: 'Size' },
  { id: 'due', label: 'Due date' },
  { id: 'checklist', label: 'Checklist progress' },
  { id: 'notes', label: 'Notes preview' },
  { id: 'tags', label: 'Tags' },
  { id: 'links', label: 'Links' },
  { id: 'comments', label: 'Comments' },
  { id: 'people', label: 'People' },
  { id: 'cover', label: 'Cover image' },
] as const

export type CardField = (typeof CARD_FIELDS)[number]['id']

export const CARD_PRESETS = [
  { id: 'compact', label: 'Compact', hint: 'Project, title, priority', fields: ['project', 'priority'] },
  { id: 'standard', label: 'Standard', hint: 'Adds size, due date, checklist', fields: ['project', 'priority', 'effort', 'due', 'checklist', 'cover'] },
  {
    id: 'detailed',
    label: 'Detailed',
    hint: 'Adds notes preview, tags, counts',
    fields: ['project', 'priority', 'effort', 'due', 'checklist', 'notes', 'tags', 'links', 'comments', 'people', 'cover'],
  },
] as const satisfies readonly { id: string; label: string; hint: string; fields: readonly CardField[] }[]

export type CardView = (typeof CARD_PRESETS)[number]['id'] | 'custom'

const VIEW_KEY = 'card-view'
const CUSTOM_KEY = 'card-view-custom'
const DEFAULT_CUSTOM: CardField[] = ['project', 'priority', 'due', 'notes']
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((l) => l())

function readView(): CardView {
  try {
    const v = localStorage.getItem(VIEW_KEY)
    if (v === 'custom' || CARD_PRESETS.some((p) => p.id === v)) return v as CardView
  } catch {
    /* ignore */
  }
  return 'standard'
}

// Cached so React sees the same array until the picks actually change.
let customCache: { raw: string | null; value: CardField[] } | null = null
function readCustom(): CardField[] {
  let raw: string | null = null
  try {
    raw = localStorage.getItem(CUSTOM_KEY)
  } catch {
    /* ignore */
  }
  if (customCache && customCache.raw === raw) return customCache.value
  let value = DEFAULT_CUSTOM
  try {
    const parsed = raw ? JSON.parse(raw) : null
    if (Array.isArray(parsed)) value = parsed.filter((f) => CARD_FIELDS.some((c) => c.id === f))
  } catch {
    /* ignore */
  }
  customCache = { raw, value }
  return value
}

function write(key: string, value: string) {
  try {
    localStorage.setItem(key, value)
  } catch {
    /* private mode: can't remember the choice */
  }
  notify()
}

const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

export function useCardView() {
  const view = useSyncExternalStore(subscribe, readView)
  const custom = useSyncExternalStore(subscribe, readCustom)
  const fields: readonly CardField[] = view === 'custom' ? custom : CARD_PRESETS.find((p) => p.id === view)!.fields
  const setView = useCallback((v: CardView) => write(VIEW_KEY, v), [])
  const toggleCustomField = useCallback((f: CardField) => {
    const cur = readCustom()
    write(CUSTOM_KEY, JSON.stringify(cur.includes(f) ? cur.filter((x) => x !== f) : [...cur, f]))
  }, [])
  return { view, fields, custom, setView, toggleCustomField }
}
