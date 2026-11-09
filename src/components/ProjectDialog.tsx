import { useState } from 'react'
import { DEFAULT_PROJECT_EMOJI, type Project } from '@/lib/types'
import { EmojiPicker } from './EmojiPicker'
import { useStore } from '@/state/store'
import { Button } from './ui/button'
import { Dialog, DialogContent } from './ui/dialog'
import { Input, Label, Textarea } from './ui/input'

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
      {open && (
        <DialogContent title={project ? 'Edit project' : 'New project'}>
          <ProjectForm project={project} onClose={onClose} onCreated={onCreated} />
        </DialogContent>
      )}
    </Dialog>
  )
}

function ProjectForm({ project, onClose, onCreated }: { project?: Project; onClose: () => void; onCreated?: (p: Project) => void }) {
  const { createProject, updateProject } = useStore()
  const [name, setName] = useState(project?.name ?? '')
  const [description, setDescription] = useState(project?.description ?? '')
  const [emoji, setEmoji] = useState(project?.emoji ?? DEFAULT_PROJECT_EMOJI)

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    if (project) updateProject(project.id, { name: name.trim(), description, emoji })
    else onCreated?.(createProject({ name: name.trim(), description, emoji }))
    onClose()
  }

  return (
    <form onSubmit={submit} className="space-y-4 p-5">
      <h2 className="text-lg font-semibold">{project ? 'Edit project' : 'New project'}</h2>
      <div className="space-y-1.5">
        <Label htmlFor="pname">Name</Label>
        <div className="flex items-center gap-2">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-md border text-lg">{emoji}</span>
          <Input id="pname" autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Website redesign" />
        </div>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor="pdesc">Description</Label>
        <Textarea id="pdesc" value={description} onChange={(e) => setDescription(e.target.value)} placeholder="What is this project about?" />
      </div>
      <div className="space-y-1.5">
        <Label>Emoji</Label>
        <EmojiPicker value={emoji} onChange={setEmoji} />
      </div>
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
