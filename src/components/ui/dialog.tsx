import * as D from '@radix-ui/react-dialog'
import { X } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

export const Dialog = D.Root
export const DialogTitle = D.Title
export const DialogDescription = D.Description
export const DialogClose = D.Close

export function DialogContent({
  children,
  className,
  title,
  hideClose,
  onOpenAutoFocus,
}: {
  children: ReactNode
  className?: string
  title: string
  hideClose?: boolean
  onOpenAutoFocus?: (e: Event) => void
}) {
  return (
    <D.Portal>
      <D.Overlay className="fixed inset-0 z-50 bg-black/40 backdrop-blur-[2px] data-[state=open]:animate-[fade-in_150ms_ease-out]" />
      <D.Content
        aria-describedby={undefined}
        onOpenAutoFocus={onOpenAutoFocus}
        // Inside an inline editor, Escape should just cancel the edit, not close the whole window.
        onEscapeKeyDown={(e) => {
          if ((e.target as HTMLElement | null)?.closest?.('[data-escape-cancels]')) e.preventDefault()
        }}
        className={cn(
          'fixed top-1/2 left-1/2 z-50 flex max-h-[90vh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 flex-col rounded-xl border bg-popover text-popover-foreground shadow-xl outline-none data-[state=open]:animate-[dialog-in_180ms_cubic-bezier(0.16,1,0.3,1)]',
          className,
        )}
      >
        <D.Title className="sr-only">{title}</D.Title>
        {children}
        {!hideClose && (
          <D.Close className="absolute top-3 right-3 cursor-pointer rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground">
            <X className="size-4" />
            <span className="sr-only">Close</span>
          </D.Close>
        )}
      </D.Content>
    </D.Portal>
  )
}
