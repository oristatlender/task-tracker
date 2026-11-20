import { useCallback, useEffect, useRef, useState } from 'react'

/*
  Talk instead of typing, using the speech-to-text built into Chrome and Edge.
  The browser sends the audio to its maker (Google or Microsoft) to turn it into words.
  Other browsers (like Safari and Firefox) don't offer this to web pages, so the mic button is simply hidden there.
*/

// The browser's speech recogniser, described just enough for what we use.
interface Recognition {
  continuous: boolean
  interimResults: boolean
  lang: string
  start(): void
  stop(): void
  abort(): void
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null
  onend: (() => void) | null
  onerror: ((e: { error: string }) => void) | null
}
type RecognitionClass = new () => Recognition

function recognitionClass(): RecognitionClass | null {
  const w = window as unknown as { SpeechRecognition?: RecognitionClass; webkitSpeechRecognition?: RecognitionClass }
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null
}

export const canDictate = () => typeof window !== 'undefined' && !!recognitionClass()

/**
 * `start(base)` begins listening. Everything heard is added after `base` and passed to `onText`
 * as you speak, so the words appear in the box live. `stop()` ends it.
 */
export function useDictation(onText: (text: string) => void) {
  const [listening, setListening] = useState(false)
  const [error, setError] = useState('')
  const rec = useRef<Recognition | null>(null)
  const latest = useRef(onText)
  latest.current = onText

  // Stop listening if the box goes away.
  useEffect(() => () => rec.current?.abort(), [])

  const stop = useCallback(() => rec.current?.stop(), [])

  const start = useCallback((base: string) => {
    const R = recognitionClass()
    if (!R) return
    rec.current?.abort()
    const r = new R()
    r.continuous = true
    r.interimResults = true
    r.lang = navigator.language || 'en-US'
    const prefix = base.trim() ? base.replace(/\s*$/, ' ') : ''
    r.onresult = (e) => {
      let heard = ''
      for (let i = 0; i < e.results.length; i++) heard += e.results[i][0].transcript
      latest.current(prefix + heard.trim())
    }
    r.onerror = (e) => {
      if (e.error === 'not-allowed' || e.error === 'service-not-allowed') setError('Microphone is blocked')
      else if (e.error === 'network') setError("Couldn't reach the speech service")
      else if (e.error !== 'no-speech' && e.error !== 'aborted') setError("Didn't catch that")
    }
    r.onend = () => {
      setListening(false)
      if (rec.current === r) rec.current = null
    }
    rec.current = r
    setError('')
    try {
      r.start()
      setListening(true)
    } catch {
      setListening(false)
    }
  }, [])

  return { listening, error, start, stop, supported: canDictate() }
}
