import type { ReactNode } from 'react'
import { cn } from '~/lib/utils'

interface PageHeaderProps {
  title: ReactNode
  subtitle?: ReactNode
  /** Toolbar actions. On phones, buttons collapse to 44pt icon buttons (label stays for VoiceOver). */
  actions?: ReactNode
  className?: string
}

/** Large-title page header: the most important thing sits top-leading. */
export function PageHeader({ title, subtitle, actions, className }: PageHeaderProps) {
  return (
    <header className={cn('mb-5 flex items-start justify-between gap-3 sm:mb-6', className)}>
      <div className="min-w-0 flex-1">
        <h1 className="text-large-title text-balance">{title}</h1>
        {subtitle && (
          <p className="mt-0.5 text-footnote text-muted-foreground sm:text-sm">{subtitle}</p>
        )}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2 pt-0.5">{actions}</div>}
    </header>
  )
}

/** Class for a header action button that collapses to an icon on phones. */
export const headerActionClass = 'max-sm:w-11 max-sm:px-0'
