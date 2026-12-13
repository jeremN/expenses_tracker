import { MoreHorizontal, type LucideIcon } from 'lucide-react'
import { Button } from '~/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '~/components/ui/dropdown-menu'
import { useTranslation } from '~/i18n'
import { cn } from '~/lib/utils'

export interface RowAction {
  label: string
  icon: LucideIcon
  onSelect: () => void
  destructive?: boolean
  disabled?: boolean
}

/**
 * Row actions that fit a phone: inline icon buttons from `md` up, a single
 * 44pt "⋯" menu below it. Same labels in both, so assistive tech and tests
 * address the action by name either way.
 */
export function RowActions({ actions, className }: { actions: RowAction[]; className?: string }) {
  const { t } = useTranslation()
  return (
    <div className={cn('flex shrink-0 items-center', className)}>
      <div className="hidden items-center gap-0.5 md:flex">
        {actions.map((a) => (
          <Button
            key={a.label}
            variant="ghost"
            size="icon"
            onClick={a.onSelect}
            disabled={a.disabled}
            aria-label={a.label}
            title={a.label}
            className={a.destructive ? 'text-destructive' : 'text-muted-foreground hover:text-foreground'}
          >
            <a.icon className="h-4 w-4" />
          </Button>
        ))}
      </div>
      <div className="md:hidden">
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="text-muted-foreground" aria-label={t('common.actions')}>
              <MoreHorizontal className="h-5 w-5" />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="min-w-48">
            {actions.map((a) => (
              <DropdownMenuItem
                key={a.label}
                onSelect={a.onSelect}
                disabled={a.disabled}
                className={cn('min-h-11 gap-3 text-[0.9375rem]', a.destructive && 'text-destructive focus:text-destructive')}
              >
                <a.icon className="h-4 w-4" />
                {a.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </div>
  )
}
