import { cn } from '@/lib/utils'

/*
  The app's logo: the same three bars as the browser-tab icon (public/favicon.svg).
  It uses the theme's colours, so it turns light-on-dark or dark-on-light with the app.
*/
export function Logo({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" className={cn('size-6 shrink-0', className)} aria-hidden="true">
      <rect width="32" height="32" rx="7" className="fill-primary" />
      <g className="fill-primary-foreground">
        <rect x="7" y="8" width="5" height="16" rx="1.5" />
        <rect x="13.5" y="8" width="5" height="11" rx="1.5" opacity=".7" />
        <rect x="20" y="8" width="5" height="7" rx="1.5" opacity=".45" />
      </g>
    </svg>
  )
}
