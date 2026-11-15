import { supabase } from './storage/supabase'
import type { AiGuess, Effort, Priority, Task } from './types'
import { isFeatureOn } from '@/state/features'

/*
  AI estimates: when you save a task without an effort or priority, Claude guesses the missing ones.

  The browser never talks to Claude and never holds an API key. It only asks our own server-side
  function ("estimate-task" on Supabase) to estimate a task by its id. That function checks you're
  signed in, enforces rate limits, and keeps the key secret. See supabase/functions/estimate-task.
*/

/** A fingerprint of the task's text. If it hasn't changed since the last guess, we don't ask again. */
export async function fingerprint(title: string, description: string) {
  const bytes = new TextEncoder().encode(`${title}\u0000${description}`)
  const hash = await crypto.subtle.digest('SHA-256', bytes)
  return [...new Uint8Array(hash)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

/** Is anything missing that a guess could fill in? */
export const hasBlanks = (t: Task) => !t.effort || t.priority === 'none'

/*
  Guesses only count while the feature is on. Switch it off and the app behaves exactly as if
  guesses never existed (they stay saved, in case you switch it back on).
*/

/** The guess to show for effort, or null if you've set it yourself (or there's no guess). */
export const effortGuess = (t: Task): Effort | null => (t.effort || !isFeatureOn('aiEstimates') ? null : (t.aiGuess?.effort ?? null))

/** The guess to show for priority, or null if you've set it yourself (or there's no guess). */
export const priorityGuess = (t: Task): Exclude<Priority, 'none'> | null =>
  t.priority !== 'none' || !isFeatureOn('aiEstimates') ? null : (t.aiGuess?.priority ?? null)

/** What Start Here should use: your value if set, otherwise Claude's guess. */
export const effectiveEffort = (t: Task): Effort | null => t.effort ?? effortGuess(t)
export const effectivePriority = (t: Task): Priority => priorityGuess(t) ?? t.priority

/** Ask the server for a guess. Returns null when there's nothing new (or anything goes wrong). */
export async function requestEstimate(taskId: string): Promise<AiGuess | null> {
  if (!supabase) return null
  const { data, error } = await supabase.functions.invoke<{ guess?: AiGuess }>('estimate-task', { body: { taskId } })
  if (error) {
    // Not set up yet, rate-limited, offline... The app works fine without a guess, so stay quiet.
    console.warn('AI estimate skipped:', error.message)
    return null
  }
  return data?.guess ?? null
}
