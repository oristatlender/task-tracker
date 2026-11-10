import * as Popover from '@radix-ui/react-popover'
import { EmojiPicker as Picker } from 'frimousse'
import { Loader2, Search } from 'lucide-react'
import { useState } from 'react'
import { cn } from '@/lib/utils'

/*
  The emoji pop-out. Click the emoji button to open it, scroll through every emoji or search by name.
  Built on "frimousse", the library shadcn uses for its emoji picker. It renders in place (no portal)
  so the search box still works when the picker opens from inside a dialog. The emoji list is served
  from this app (public/emojibase), so it works even if a work network blocks outside sites.
*/
export function EmojiButton({
  value,
  onChange,
  className,
  label = 'Change emoji',
}: {
  value: string
  onChange: (emoji: string) => void
  className?: string
  label?: string
}) {
  const [open, setOpen] = useState(false)
  return (
    <Popover.Root open={open} onOpenChange={setOpen}>
      <Popover.Trigger
        type="button"
        aria-label={label}
        title={label}
        className={cn(
          'flex shrink-0 cursor-pointer items-center justify-center rounded-md leading-none transition-colors hover:bg-accent data-[state=open]:bg-accent',
          className,
        )}
      >
        {value}
      </Popover.Trigger>
        <Popover.Content
          sideOffset={6}
          align="start"
          collisionPadding={12}
          className="z-[80] overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-xl data-[state=open]:animate-[fade-in_120ms_ease-out]"
          onOpenAutoFocus={(e) => e.preventDefault()}
        >
          <Picker.Root
            className="isolate flex h-[360px] w-[316px] flex-col"
            emojibaseUrl="/emojibase"
            columns={9}
            onEmojiSelect={({ emoji }) => {
              onChange(emoji)
              setOpen(false)
            }}
          >
            <div className="relative border-b p-2">
              <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-muted-foreground" />
              <Picker.Search
                autoFocus
                placeholder="Search emoji…"
                className="h-8 w-full rounded-md bg-muted pr-2 pl-8 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring/40"
              />
            </div>
            <Picker.Viewport className="scroll-thin relative flex-1 outline-none">
              <Picker.Loading className="absolute inset-0 flex items-center justify-center text-muted-foreground">
                <Loader2 className="size-5 animate-spin" />
              </Picker.Loading>
              <Picker.Empty className="absolute inset-0 flex items-center justify-center text-sm text-muted-foreground">
                No emoji found.
              </Picker.Empty>
              <Picker.List
                className="pb-1.5 select-none"
                components={{
                  CategoryHeader: ({ category, ...props }) => (
                    <div className="bg-popover px-3 pt-3 pb-1.5 text-xs font-medium text-muted-foreground" {...props}>
                      {category.label}
                    </div>
                  ),
                  Row: ({ children, ...props }) => (
                    <div className="scroll-my-1.5 px-1.5" {...props}>
                      {children}
                    </div>
                  ),
                  Emoji: ({ emoji, ...props }) => (
                    <button
                      className="flex size-8 cursor-pointer items-center justify-center rounded-md text-lg data-[active]:bg-accent"
                      {...props}
                    >
                      {emoji.emoji}
                    </button>
                  ),
                }}
              />
            </Picker.Viewport>
            <div className="flex h-10 items-center border-t px-3 text-xs text-muted-foreground">
              <Picker.ActiveEmoji>
                {({ emoji }) =>
                  emoji ? (
                    <span className="flex items-center gap-2 truncate">
                      <span className="text-lg">{emoji.emoji}</span>
                      <span className="truncate">{emoji.label}</span>
                    </span>
                  ) : (
                    <span>Pick an emoji…</span>
                  )
                }
              </Picker.ActiveEmoji>
            </div>
          </Picker.Root>
        </Popover.Content>
    </Popover.Root>
  )
}
