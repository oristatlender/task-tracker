import * as M from '@radix-ui/react-dropdown-menu'
import { Check, ChevronDown, Rows2 } from 'lucide-react'
import { CARD_FIELDS, CARD_PRESETS, useCardView, type CardView } from '@/state/cardView'
import { cn } from '@/lib/utils'

/** The "Cards" dropdown next to search: choose how much each card on the board shows. */
export function CardViewMenu() {
  const { view, custom, setView, toggleCustomField } = useCardView()
  const current = view === 'custom' ? 'Custom' : CARD_PRESETS.find((p) => p.id === view)!.label
  const options: { id: CardView; label: string; hint: string }[] = [...CARD_PRESETS, { id: 'custom', label: 'Custom', hint: 'Pick exactly what to show' }]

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
        <M.Content
          align="end"
          sideOffset={4}
          className="z-50 max-h-[var(--radix-dropdown-menu-content-available-height)] w-64 overflow-y-auto rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg"
        >
          <M.Label className="px-2 pt-1.5 pb-1 text-[11px] font-semibold tracking-wide text-muted-foreground uppercase">Show on cards</M.Label>
          <M.RadioGroup value={view} onValueChange={(v) => setView(v as CardView)}>
            {options.map((o) => (
              <M.RadioItem
                key={o.id}
                value={o.id}
                // Picking Custom keeps the menu open so you can tick fields straight away.
                onSelect={o.id === 'custom' ? (e) => e.preventDefault() : undefined}
                className={cn(
                  'flex cursor-pointer items-start gap-2 rounded-md px-2 py-1.5 text-sm outline-none select-none data-[highlighted]:bg-accent',
                  o.id === 'custom' && 'mt-1 border-t pt-2',
                )}
              >
                <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center">
                  <M.ItemIndicator>
                    <Check className="size-4" />
                  </M.ItemIndicator>
                </span>
                <span>
                  <span className="block font-medium">{o.label}</span>
                  <span className="block text-xs text-muted-foreground">{o.hint}</span>
                </span>
              </M.RadioItem>
            ))}
          </M.RadioGroup>

          {view === 'custom' && (
            <div className="pb-1 pl-4">
              <div className="flex items-center gap-2 px-2 py-1.5 text-sm text-muted-foreground">
                <Box on muted />
                Title
                <span className="ml-auto text-[11px]">Always shown</span>
              </div>
              {CARD_FIELDS.map((f) => (
                <M.CheckboxItem
                  key={f.id}
                  checked={custom.includes(f.id)}
                  onCheckedChange={() => toggleCustomField(f.id)}
                  onSelect={(e) => e.preventDefault()}
                  className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none select-none data-[highlighted]:bg-accent"
                >
                  <Box on={custom.includes(f.id)} />
                  {f.label}
                </M.CheckboxItem>
              ))}
              <p className="px-2 pt-1 text-[11px] leading-snug text-muted-foreground">Your Custom picks are saved for next time.</p>
            </div>
          )}
        </M.Content>
      </M.Portal>
    </M.Root>
  )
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
