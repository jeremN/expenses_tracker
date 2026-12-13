import { Link, useRouterState } from '@tanstack/react-router'
import { Plus, Wallet } from 'lucide-react'
import { cn } from '~/lib/utils'
import { useTranslation } from '~/i18n'
import { NAV_SECTIONS, isActivePath } from './nav-items'
import { PrivacyToggle } from '~/components/privacy-toggle'

/** Desktop/tablet sidebar: same sections as the phone tab bar + More sheet. */
export function Sidebar({ className }: { className?: string }) {
  const { t } = useTranslation()
  const pathname = useRouterState({ select: (s) => s.location.pathname })

  return (
    <aside
      className={cn(
        'fixed inset-y-0 left-0 z-30 w-64 flex-col border-r border-border bg-sidebar',
        className,
      )}
    >
      <div className="flex h-16 items-center gap-2.5 px-5">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-solid text-white" aria-hidden>
          <Wallet className="h-[18px] w-[18px]" />
        </span>
        <span className="flex-1 text-headline">{t('common.appName')}</span>
        <PrivacyToggle className="h-8 w-8 md:h-8 md:w-8 bg-transparent shadow-none hover:shadow-none text-muted-foreground hover:text-foreground" />
      </div>

      <div className="px-3 pb-2">
        <Link
          to="/transactions/new"
          className="flex h-10 items-center justify-center gap-2 rounded-full bg-primary-solid text-[0.9375rem] font-semibold text-primary-foreground transition-colors hover:bg-primary-solid/90"
        >
          <Plus className="h-4 w-4" aria-hidden />
          {t('nav.addTransaction')}
        </Link>
      </div>

      <nav className="flex-1 space-y-5 overflow-y-auto px-3 py-3" aria-label={t('nav.primary')}>
        {NAV_SECTIONS.map((section) => (
          <div key={section.labelKey}>
            <h2 className="px-3 pb-1 text-caption font-medium uppercase tracking-wide text-muted-foreground">
              {t(section.labelKey)}
            </h2>
            <ul className="space-y-0.5">
              {section.items.map((item) => {
                const active = isActivePath(pathname, item.to)
                return (
                  <li key={item.to}>
                    <Link
                      to={item.to}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'flex h-9 items-center gap-3 rounded-lg px-3 text-sm font-medium transition-colors',
                        active
                          ? 'bg-accent text-foreground'
                          : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                      )}
                    >
                      <item.icon
                        className={cn('h-[18px] w-[18px]', active && 'text-primary')}
                        strokeWidth={active ? 2.25 : 1.75}
                        aria-hidden
                      />
                      {t(item.labelKey)}
                    </Link>
                  </li>
                )
              })}
            </ul>
          </div>
        ))}
      </nav>
    </aside>
  )
}
