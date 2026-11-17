import { useState } from 'react'
import { DEFAULT_PROJECT_EMOJI, type Project } from '@/lib/types'
import { EmojiButton } from './EmojiPicker'
import { useStore } from '@/state/store'
import { Button } from './ui/button'
import { Dialog, DialogContent } from './ui/dialog'
import { Input, Label, Textarea } from './ui/input'
import { TimeCodesField } from './time/TimeCodesField'
import { useFeature } from '@/state/features'

/** Create or edit a project (the "epic" that groups tasks). */
export function ProjectDialog({
  open,
  project,
  onClose,
  onCreated,
}: {
  open: boolean
  project?: Project
  onClose: () => void
  onCreated?: (p: Project) => void
}) {
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      {/* The window's contents unmount once it finishes closing, so the form starts fresh each time. */}
      <DialogContent title={project ? 'Edit project' : 'New project'}>
        <ProjectForm project={project} onClose={onClose} onCreated={onCreated} />
      </DialogContent>
    </Dialog>
  )
}

function ProjectForm({ project, onClose, onCreated }: { project?: Project; onClose: () => void; onCreated?: (p: Project) => void }) {
  const { createProject, updateProject } = useStore()
  const [name, setName] = useState(project?.name ?? '')
  const [description, setDescription] = useState(project?.description ?? '')
  const [emoji, setEmoji] = useState(project?.emoji ?? DEFAULT_PROJECT_EMOJI)
  const [timeCodeIds, setTimeCodeIds] = useState(project?.timeCodeIds ?? [])
  const timeTracking = useFeature('timeTracking')

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    if (project) updateProject(project.id, { name: name.trim(), description, emoji, timeCodeIds })
    else onCreated?.(createProject({ name: name.trim(), description, emoji, timeCodeIds }))
    onClose()
  }

  return (
    <form onSubmit={submit} className="space-y-4 p-5">
      <h2 className="text-lg font-semibold">{project ? 'Edit project' : 'New project'}</h2>
      <div className="space-y-1.5">
        <Label htmlFor="pname">Name</Label>
        <p className="text-[11px] text-muted-foreground">Click the emoji to change it.</p>
        <div className="flex items-center gap-2">
          <EmojiButton value={emoji} onChange={setEmoji} className="size-9 border text-lg" label="Choose an emoji" />
          <Input id="pname" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Website redesign" />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pdesc">Description</Label>
        <Textarea id="pdesc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is this project about?" />
      </div>
      {timeTracking.on && (
        <TimeCodesField
          label="Default time codes"
          value={timeCodeIds}
          onChange={setTimeCodeIds}
          hint="New tasks in this project start with these codes. Tasks you already have keep their own."
        />
      )}
      <div className="flex justify-end gap-2 pt-2">
        <Button variant="ghost" onClick={onClose}>
          Cancel
        </Button>
        <Button type="submit" disabled={!name.trim()}>
          {project ? 'Save' : 'Create project'}
        </Button>
      </div>
    </form>
  )
}
