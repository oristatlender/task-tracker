import { cn } from '@/lib/utils'

// A hand-picked set of work-friendly emoji. You can also type or paste any emoji in the box.
const EMOJI = [
  '📁', '🚀', '🎯', '💡', '🛠️', '📈', '📊', '🧪', '🎨', '✏️', '📝', '📚',
  '💼', '🏗️', '🧭', '🗂️', '🔒', '🌐', '📱', '💻', '🖥️', '🤝', '📣', '💬',
  '🧩', '⚙️', '🔍', '🐛', '✅', '⭐', '🔥', '⚡', '🌱', '🌟', '🏁', '🗓️',
  '🏠', '✈️', '💰', '❤️', '🎉', '📦', '🧠', '🎬', '📷', '🎵', '🍳', '🏃',
]

export function EmojiPicker({ value, onChange }: { value: string; onChange: (e: string) => void }) {
  return (
    <div className="space-y-2">
      <div className="grid grid-cols-8 gap-1 sm:grid-cols-12">
        {EMOJI.map((e) => (
          <button
            key={e}
            type="button"
            onClick={() => onChange(e)}
            className={cn(
              'flex aspect-square cursor-pointer items-center justify-center rounded-md text-lg transition-colors hover:bg-accent',
              value === e && 'bg-accent ring-2 ring-foreground/70',
            )}
            aria-label={`Choose ${e}`}
          >
            {e}
          </button>
        ))}
      </div>
      <div className="flex items-center gap-2 text-xs text-muted-foreground">
        <span>Or type any emoji:</span>
        <input
          value={value}
          onChange={(ev) => {
            // keep just the first emoji/character cluster typed
            const first = [...new Intl.Segmenter().segment(ev.target.value.trim())].pop()?.segment
            if (first) onChange(first)
          }}
          className="h-8 w-12 rounded-md border border-input bg-transparent text-center text-lg outline-none focus-visible:ring-[3px] focus-visible:ring-ring/40"
          aria-label="Custom emoji"
        />
        <span>(Win + . or Ctrl + Cmd + Space opens your emoji keyboard)</span>
      </div>
    </div>
  )
}
