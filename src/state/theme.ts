import { useCallback, useSyncExternalStore } from 'react'

/** Light / dark mode, remembered in this browser. */
const subscribe = (cb: () => void) => {
  const obs = new MutationObserver(cb)
  obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  return () => obs.disconnect()
}
const getTheme = () => (document.documentElement.classList.contains('dark') ? 'dark' : 'light')

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, getTheme)
  const toggle = useCallback(() => {
    const next = getTheme() === 'dark' ? 'light' : 'dark'
    document.documentElement.classList.toggle('dark', next === 'dark')
    try {
      localStorage.setItem('theme', next)
    } catch {
      /* private mode: just don't remember */
    }
  }, [])
  return { theme, toggle }
}
