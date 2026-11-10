import Placeholder from '@tiptap/extension-placeholder'
import { EditorContent, useEditor, useEditorState } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import { Bold, Italic, List, ListOrdered, Strikethrough } from 'lucide-react'
import { cn } from '@/lib/utils'

/*
  A small "rich text" editor built on TipTap. It stores what you write as HTML,
  the same format web pages use, so bold text and lists keep their formatting.
  Shortcuts: Ctrl/Cmd+B for bold, Ctrl/Cmd+I for italic, type "- " for a bullet, "1. " for a numbered list.
*/

/** Older descriptions were plain text. Turn them into simple paragraphs. */
export function toHtml(value: string) {
  if (!value) return ''
  if (value.trimStart().startsWith('<')) return value
  const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  return value
    .split('\n')
    .map((line) => `<p>${esc(line)}</p>`)
    .join('')
}

/** Plain text version, used for search. */
export function htmlToText(html: string) {
  return html.replace(/<[^>]+>/g, ' ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim()
}

export function RichTextEditor({ value, onSave, placeholder }: { value: string; onSave: (html: string) => void; placeholder?: string }) {
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: false, codeBlock: false, horizontalRule: false, blockquote: false, link: { openOnClick: true, autolink: true } }),
      Placeholder.configure({ placeholder: placeholder ?? 'Add more detail…' }),
    ],
    content: toHtml(value),
    editorProps: { attributes: { class: 'rich min-h-28 px-3 py-2 text-sm outline-none' } },
    onBlur: ({ editor }) => {
      const html = editor.isEmpty ? '' : editor.getHTML()
      if (html !== value) onSave(html)
    },
  })

  const state = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e?.isActive('bold') ?? false,
      italic: e?.isActive('italic') ?? false,
      strike: e?.isActive('strike') ?? false,
      bullet: e?.isActive('bulletList') ?? false,
      ordered: e?.isActive('orderedList') ?? false,
    }),
  })

  if (!editor) return null
  const btn = (active: boolean, label: string, onClick: () => void, icon: React.ReactNode) => (
    <button
      type="button"
      onMouseDown={(e) => e.preventDefault()} // keep the cursor in the text
      onClick={onClick}
      aria-label={label}
      title={label}
      className={cn(
        'cursor-pointer rounded p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground [&_svg]:size-4',
        active && 'bg-accent text-foreground',
      )}
    >
      {icon}
    </button>
  )

  return (
    <div className="rounded-md border border-input shadow-xs transition-[box-shadow] focus-within:border-ring focus-within:ring-[3px] focus-within:ring-ring/40 dark:bg-input/30">
      <div className="flex items-center gap-0.5 border-b px-1.5 py-1">
        {btn(state?.bold ?? false, 'Bold (Ctrl/Cmd+B)', () => editor.chain().focus().toggleBold().run(), <Bold />)}
        {btn(state?.italic ?? false, 'Italic (Ctrl/Cmd+I)', () => editor.chain().focus().toggleItalic().run(), <Italic />)}
        {btn(state?.strike ?? false, 'Strikethrough', () => editor.chain().focus().toggleStrike().run(), <Strikethrough />)}
        <span className="mx-1 h-4 w-px bg-border" />
        {btn(state?.bullet ?? false, 'Bullet list', () => editor.chain().focus().toggleBulletList().run(), <List />)}
        {btn(state?.ordered ?? false, 'Numbered list', () => editor.chain().focus().toggleOrderedList().run(), <ListOrdered />)}
      </div>
      <EditorContent editor={editor} />
    </div>
  )
}
