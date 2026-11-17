import { useState } from 'react'
import { useStore } from '@/state/store'
import { Button } from '../ui/button'
import { Dialog, DialogContent } from '../ui/dialog'
import { Input, Label, Select } from '../ui/input'
import { LogTime } from './LogTime'

/**
 * Log time from anywhere: meetings, Slack, admin, or a task without opening it.
 * Stays open after logging so you can add a few blocks in a row.
 */
export function QuickLogDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent title="Log time" className="max-w-md">
        <QuickLogForm onClose={() => onOpenChange(false)} />
      </DialogContent>
    </Dialog>
  )
}

function QuickLogForm({ onClose }: { onClose: () => void }) {
  const { tasks, projects } = useStore()
  const [taskId, setTaskId] = useState('')
  const [note, setNote] = useState('')
  const task = tasks.find((t) => t.id === taskId) ?? null
  const open = tasks.filter((t) => t.status !== 'completed')
  const groups = [
    ...projects.map((p) => ({ label: `${p.emoji} ${p.name}`, tasks: open.filter((t) => t.projectId === p.id) })),
    { label: 'No project', tasks: open.filter((t) => !t.projectId) },
  ].filter((g) => g.tasks.length)

  return (
    <div className="space-y-4 p-5">
      <div>
        <h2 className="text-lg font-semibold">Log time</h2>
        <p className="text-sm text-muted-foreground">For meetings, messages, admin, or any task.</p>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="ql-task">Task</Label>
        <Select id="ql-task" value={taskId} onChange={(e) => setTaskId(e.target.value)}>
          <option value="">Not a task (meeting, Slack, admin…)</option>
          {groups.map((g) => (
            <optgroup key={g.label} label={g.label}>
              {g.tasks.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </optgroup>
          ))}
        </Select>
      </div>
      {!task && (
        <div className="space-y-1.5">
          <Label htmlFor="ql-note">What was it? (optional)</Label>
          <Input id="ql-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Design critique" />
        </div>
      )}
      {/* Re-mount when the task changes, so the code picker starts on that task's code. */}
      <LogTime key={taskId} task={task} note={task ? '' : note} />
      <div className="flex justify-end pt-1">
        <Button size="sm" onClick={onClose}>
          Done
        </Button>
      </div>
    </div>
  )
}
