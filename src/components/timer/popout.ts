import { useSyncExternalStore } from 'react'

/*
  The pop-out timer window.

  Chrome and Edge (version 116 and up) let a web page open a small window that floats above every other
  app, like a video's picture-in-picture, but holding ordinary page content. We draw the timer into it.
  It closes by itself if you close the tracker's tab. Other browsers don't have it, so there the
  header pill opens the task instead.

  This file also remembers whether you've closed the "log your time" window for now (`snoozed`),
  so the header pill can bring it back.
*/

interface PipApi {
  requestWindow(options?: { width?: number; height?: number }): Promise<Window>
  window: Window | null
}

const pipApi = () => (window as unknown as { documentPictureInPicture?: PipApi }).documentPictureInPicture

export const canPopOut = () => typeof window !== 'undefined' && !!pipApi()

interface UiState {
  popout: Window | null
  snoozed: boolean
}

let state: UiState = { popout: null, snoozed: false }
const listeners = new Set<() => void>()
const set = (patch: Partial<UiState>) => {
  state = { ...state, ...patch }
  listeners.forEach((l) => l())
}
const subscribe = (cb: () => void) => {
  listeners.add(cb)
  return () => listeners.delete(cb)
}

export const useTimerUi = () => useSyncExternalStore(subscribe, () => state)
export const getTimerUi = () => state
export const setSnoozed = (snoozed: boolean) => set({ snoozed })

export const POPOUT_SIZE = { timer: { width: 300, height: 176 }, form: { width: 380, height: 540 } }

/** Open the pop-out (or bring it forward if it's already open). Must be called from a click or key press. */
export async function openPopOut() {
  const api = pipApi()
  if (!api) return false
  if (state.popout) {
    state.popout.focus()
    return true
  }
  let win: Window
  try {
    win = await api.requestWindow(POPOUT_SIZE.timer)
  } catch {
    return false
  }
  copyStyles(win)
  win.document.title = 'Timer'
  win.addEventListener('pagehide', () => set({ popout: null }))
  set({ popout: win })
  return true
}

export function closePopOut() {
  state.popout?.close()
  set({ popout: null })
}

export function togglePopOut() {
  if (state.popout) closePopOut()
  else void openPopOut()
}

/** Grow or shrink the pop-out. Browsers only allow this right after a click, so it may quietly do nothing. */
export function resizePopOut(size: { width: number; height: number }) {
  const w = state.popout
  if (!w) return
  try {
    if (Math.abs(w.innerWidth - size.width) > 4 || Math.abs(w.innerHeight - size.height) > 4) w.resizeTo(size.width, size.height + (w.outerHeight - w.innerHeight))
  } catch {
    /* not allowed right now */
  }
}

/** The new window starts blank: give it the app's styles, and keep its light/dark mode matching the main window. */
function copyStyles(win: Window) {
  for (const sheet of [...document.styleSheets]) {
    try {
      const css = [...sheet.cssRules].map((r) => r.cssText).join('\n')
      const style = win.document.createElement('style')
      style.textContent = css
      win.document.head.appendChild(style)
    } catch {
      // A stylesheet from another site can't be read; link to it instead.
      if (sheet.href) {
        const link = win.document.createElement('link')
        link.rel = 'stylesheet'
        link.href = sheet.href
        win.document.head.appendChild(link)
      }
    }
  }
  const sync = () => (win.document.documentElement.className = document.documentElement.className)
  sync()
  const observer = new MutationObserver(sync)
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] })
  win.addEventListener('pagehide', () => observer.disconnect())
  win.document.body.className = 'bg-background text-foreground antialiased'
}
