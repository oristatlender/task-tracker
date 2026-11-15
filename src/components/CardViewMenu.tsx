import * as M from '@radix-ui/react-dropdown-menu'
import { Check, ChevronDown, ChevronRight, Rows2 } from 'lucide-react'
import { CARD_FIELDS, CARD_PRESETS, useCardView } from '@/state/cardView'
import { cn } from '@/lib/utils'

const item = 'flex cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-sm outline-none select-none data-[highlighted]:bg-accent'

/*
  The "Cards" dropdown next to search: choose how much each card on the board shows.
  Custom opens a second menu to the side (on hover, or tap) where you tick exactly which fields to show.
*/
export function CardViewMenu() {
  const { view, custom, setView, toggleCustomField } = useCardView()
  const current = view === 'custom' ? 'Custom' : CARD_PRESETS.find((p) => p.id === view)!.label

  return (
    <M.Root>
      <M.Trigger asChild>
        <button
          className="inline-flex h-9 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border bg-background px-2.5 text-sm font-medium shadow-xs transition-colors outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/50 data-[state=open]:bg-accent"
          title="Choose what cards show"
        >
          <Rows2 className="size-4 text-muted-foreground" />
          Cards
          <span className="font-normal text-muted-foreground">{current}</span>
          <ChevronDown className="size-4 text-muted-foreground" />
        </button>
      </M.Trigger>
      <M.Portal>
        <M.Content align="end" sideOffset={4} className="z-50 w-60 rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg">
          <M.Label className="px-2 pt-1.5 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Show on cards</M.Label>
          {CARD_PRESETS.map((p) => (
            <M.Item key={p.id} onSelect={() => setView(p.id)} className={item}>
              <Tick on={view === p.id} />
              <span>
                <span className="block font-medium">{p.label}</span>
                <span className="block text-xs text-muted-foreground">{p.hint}</span>
              </span>
            </M.Item>
          ))}
          <M.Separator className="-mx-1 my-1 h-px bg-border" />
          <M.Sub>
            <M.SubTrigger onClick={() => setView('custom')} className={cn(item, 'data-[state=open]:bg-accent')}>
              <Tick on={view === 'custom'} />
              <span className="flex-1">
                <span className="block font-medium">Custom</span>
                <span className="block text-xs text-muted-foreground">Pick exactly what to show</span>
              </span>
              <ChevronRight className="size-4 self-center text-muted-foreground" />
            </M.SubTrigger>
            <M.Portal>
              <M.SubContent sideOffset={6} alignOffset={-5} collisionPadding={8} className="z-50 w-56 rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg">
                <div className="flex items-center gap-2 px-2 py-1.5 text-sm text-muted-foreground">
                  <Box on muted />
                  Title
                  <span className="ml-auto text-[11px]">Always shown</span>
                </div>
                {CARD_FIELDS.map((f) => (
                  <M.CheckboxItem
                    key={f.id}
                    checked={custom.includes(f.id)}
                    onCheckedChange={() => {
                      toggleCustomField(f.id)
                      // Ticking a field switches the board to Custom, so you see the change straight away.
                      if (view !== 'custom') setView('custom')
                    }}
                    onSelect={(e) => e.preventDefault()}
                    className={cn(item, 'items-center')}
                  >
                    <Box on={custom.includes(f.id)} />
                    {f.label}
                  </M.CheckboxItem>
                ))}
                <p className="px-2 pt-1 pb-1 text-[11px] leading-snug text-muted-foreground">Your picks are saved for next time.</p>
              </M.SubContent>
            </M.Portal>
          </M.Sub>
        </M.Content>
      </M.Portal>
    </M.Root>
  )
}

function Tick({ on }: { on: boolean }) {
  return <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center">{on && <Check className="size-4" />}</span>
}

function Box({ on, muted }: { on: boolean; muted?: boolean }) {
  return (
    <span
      className={cn(
        'flex size-4 shrink-0 items-center justify-center rounded border',
        on ? 'border-primary bg-primary text-primary-foreground' : 'border-input bg-background',
        muted && 'opacity-50',
      )}
    >
      {on && <Check className="size-3" strokeWidth={3} />}
    </span>
  )
}
