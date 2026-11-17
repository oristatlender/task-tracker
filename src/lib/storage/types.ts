import type { AppData, Project, Task, TaskImage, TimeCode, TimeEntry } from '../types'

/*
  A "storage backend" is anything that can save and load the board.
  The rest of the app only talks to this interface, so we can swap
  browser storage for a hosted database without touching the UI.
*/
export interface StorageBackend {
  kind: 'local' | 'supabase'
  load(): Promise<AppData>
  saveTask(task: Task): Promise<void>
  saveTasks(tasks: Task[]): Promise<void>
  deleteTask(id: string): Promise<void>
  saveProject(project: Project): Promise<void>
  deleteProject(id: string): Promise<void>
  uploadImage(file: File): Promise<TaskImage>
  deleteImage(image: TaskImage): Promise<void>
  saveTimeCodes(codes: TimeCode[]): Promise<void>
  deleteTimeCode(id: string): Promise<void>
  saveTimeEntry(entry: TimeEntry): Promise<void>
  deleteTimeEntry(id: string): Promise<void>
}
