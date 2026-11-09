import { useState } from 'react'
import type { Status } from '@/lib/types'
import { useStore } from '@/state/store'

/** The little inline box for typing a new task title. Enter saves, Escape cancels. */
export function QuickAdd({
  status,
  projectId,
  position = 'top',
  onDone,
}: {
  status: Status
  projectId: string | null
  position?: 'top' | 'bottom'
  onDone: () => void
}) {
  const { createTask } = useStore()
  const [title, setTitle] = useState('')

  const submit = (keepOpen: boolean) => {
    const t = title.trim()
    if (t) createTask({ title: t, status, projectId }, position)
    setTitle('')
    if (!keepOpen || !t) onDone()
  }

  return (
    <div className="rounded-lg border bg-card p-2 shadow-xs">
      <textarea
        autoFocus
        rows={2}
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault()
            submit(true)
          } else if (e.key === 'Escape') onDone()
        }}
        onBlur={() => submit(false)}
        placeholder="Task title… (Enter to add)"
        className="w-full resize-none bg-transparent text-sm outline-none placeholder:text-muted-foreground"
      />
    </div>
  )
}
