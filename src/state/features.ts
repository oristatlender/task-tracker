import { useCallback, useSyncExternalStore } from 'react'

/*
  Feature flags: on/off switches for features that are still being tried out.
  Each one is remembered in this browser, and you flip it from the "⋯" menu in the sidebar.
  Turning a feature off only hides it. Nothing you entered for it is deleted.
*/
const FEATURES = {
  /** Pick how much time you have and get one task to start with. */
  startHere: { label: 'Start Here', defaultOn: true },
  /**
   * Let Claude guess effort and priority for tasks you leave blank. Off by default.
   * When off, the app makes no AI calls at all.
   */
  aiEstimates: { label: 'AI estimates', defaultOn: false },
} as const

export type Feature = keyof typeof FEATURES

const key = (f: Feature) => `feature:${f}`
const listeners = new Set<() => void>()

/** Is a feature on right now? For code outside React components. */
export function isFeatureOn(f: Feature): boolean {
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
    () => isFeatureOn(f),
  )
  const toggle = useCallback(() => {
    try {
      localStorage.setItem(key(f), isFeatureOn(f) ? 'off' : 'on')
    } catch {
      /* private mode: can't remember the choice */
    }
    listeners.forEach((l) => l())
  }, [f])
  return { on, toggle, label: FEATURES[f].label }
}
