import { useCallback, useSyncExternalStore } from 'react'

/*
  Feature flags: on/off switches for features that are still being tried out.
  Each one is remembered in this browser, and you flip it in Settings > General.
  Turning a feature off only hides it. Nothing you entered for it is deleted.
*/
const FEATURES = {
  /** Pick how much time you have and get one task to start with. */
  startHere: { label: 'Start Here', defaultOn: true },
  /** Time codes, logging time on tasks, and the weekly timesheet summary. Off until you try it. */
  timeTracking: { label: 'Time tracking', defaultOn: false },
  /** Start a timer from a task, keep it in a small pop-out window, and write a note when you stop. */
  taskTimer: { label: 'Task timer', defaultOn: true },
} as const

export type Feature = keyof typeof FEATURES

const key = (f: Feature) => `feature:${f}`
const listeners = new Set<() => void>()

function read(f: Feature): boolean {
  try {
    const v = localStorage.getItem(key(f))
    return v === null ? FEATURES[f].defaultOn : v === 'on'
  } catch {
    return FEATURES[f].defaultOn
  }
}

export function useFeature(f: Feature) {
  const on = useSyncExternalStore(
    (cb) => {
      listeners.add(cb)
      return () => listeners.delete(cb)
    },
    () => read(f),
  )
  const toggle = useCallback(() => {
    try {
      localStorage.setItem(key(f), read(f) ? 'off' : 'on')
    } catch {
      /* private mode: can't remember the choice */
    }
    listeners.forEach((l) => l())
  }, [f])
  return { on, toggle, label: FEATURES[f].label }
}
