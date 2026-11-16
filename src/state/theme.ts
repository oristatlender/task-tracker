import { useCallback, useEffect, useSyncExternalStore } from 'react'

/*
  Light / dark mode, remembered in this browser.
  "System" follows your computer's setting and switches by itself when that changes.
  (index.html applies the saved choice before the page draws, so there's no flash.)
*/
export type ThemeMode = 'light' | 'dark' | 'system'

const KEY = 'theme'
const listeners = new Set<() => void>()
const media = () => window.matchMedia('(prefers-color-scheme: dark)')

function readMode(): ThemeMode {
  try {
    const v = localStorage.getItem(KEY)
    if (v === 'light' || v === 'dark') return v
  } catch {
    /* ignore */
  }
  return 'system'
}

function apply(mode: ThemeMode) {
  const dark = mode === 'dark' || (mode === 'system' && media().matches)
  document.documentElement.classList.toggle('dark', dark)
}

const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

export function useTheme() {
  const mode = useSyncExternalStore(subscribe, readMode)

  // While on "System", follow the computer when it flips between light and dark.
  useEffect(() => {
    if (mode !== 'system') return
    const m = media()
    const onChange = () => apply('system')
    m.addEventListener('change', onChange)
    return () => m.removeEventListener('change', onChange)
  }, [mode])

  const setMode = useCallback((next: ThemeMode) => {
    try {
      if (next === 'system') localStorage.removeItem(KEY)
      else localStorage.setItem(KEY, next)
    } catch {
      /* private mode: just don't remember */
    }
    apply(next)
    listeners.forEach((l) => l())
  }, [])

  return { mode, setMode }
}
