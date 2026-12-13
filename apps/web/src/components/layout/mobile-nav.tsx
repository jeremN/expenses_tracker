import { useState } from 'react'
import { Link, useRouterState } from '@tanstack/react-router'
import * as DialogPrimitive from '@radix-ui/react-dialog'
import { ChevronRight, X } from 'lucide-react'
import { cn } from '~/lib/utils'
import { useTranslation } from '~/i18n'
import {
  MORE_ICON as MoreIcon,
  MORE_SECTIONS,
  TAB_ITEMS,
  isActivePath,
} from './nav-items'

const tabClass =
  'flex min-h-11 min-w-0 flex-1 flex-col items-center justify-center gap-0.5 pt-1.5 text-[0.6875rem] font-medium tracking-tight transition-colors'

/**
 * iOS-style tab bar: translucent material, always visible, icon + one-word
 * label per tab, tint marks the current section, home-indicator safe area.
 */
export function MobileNav({ className }: { className?: string }) {
  const { t } = useTranslation()
  const pathname = useRouterState({ select: (s) => s.location.pathname })
  const [moreOpen, setMoreOpen] = useState(false)
  const moreActive = MORE_SECTIONS.some((s) => s.items.some((i) => isActivePath(pathname, i.to)))

  return (
    <nav
      aria-label={t('nav.primary')}
      className={cn(
        'fixed inset-x-0 bottom-0 z-40 border-t border-border/70 bg-bar pb-safe backdrop-blur-xl backdrop-saturate-150',
        className,
      )}
    >
      <div className="mx-auto flex h-[3.25rem] max-w-lg items-stretch px-1">
        {TAB_ITEMS.map((item) => {
          const active = isActivePath(pathname, item.to)
          return (
            <Link
              key={item.to}
              to={item.to}
              aria-current={active ? 'page' : undefined}
              className={cn(tabClass, active ? 'text-primary' : 'text-muted-foreground')}
            >
              <item.icon className="h-6 w-6" strokeWidth={active ? 2.25 : 1.75} aria-hidden />
              <span className="max-w-full truncate">{t(item.labelKey)}</span>
            </Link>
          )
        })}

        <DialogPrimitive.Root open={moreOpen} onOpenChange={setMoreOpen}>
          <DialogPrimitive.Trigger
            className={cn(tabClass, moreActive ? 'text-primary' : 'text-muted-foreground')}
            aria-current={moreActive ? 'page' : undefined}
          >
            <MoreIcon className="h-6 w-6" strokeWidth={moreActive ? 2.25 : 1.75} aria-hidden />
            <span>{t('nav.more')}</span>
          </DialogPrimitive.Trigger>
          <DialogPrimitive.Portal>
            <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/40 animate-[fade-in_0.2s_ease-out]" />
            <DialogPrimitive.Content
              className="fixed inset-x-0 bottom-0 z-50 max-h-[88dvh] overflow-y-auto rounded-t-2xl bg-background px-4 pt-2 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-raised animate-[sheet-up_0.35s_var(--ease-out-expo)] focus:outline-none"
              aria-describedby={undefined}
            >
              <div className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-muted-foreground/30" aria-hidden />
              <div className="flex items-center justify-between py-2">
                <DialogPrimitive.Title className="text-title-3">{t('nav.more')}</DialogPrimitive.Title>
                <DialogPrimitive.Close
                  className="flex h-9 w-9 items-center justify-center rounded-full bg-secondary text-muted-foreground"
                  aria-label={t('common.close')}
                >
                  <X className="h-4 w-4" />
                </DialogPrimitive.Close>
              </div>

              <div className="space-y-5 pt-2">
                {MORE_SECTIONS.map((section) => (
                  <section key={section.labelKey}>
                    <h2 className="px-4 pb-1.5 text-footnote uppercase tracking-wide text-muted-foreground">
                      {t(section.labelKey)}
                    </h2>
                    <ul className="overflow-hidden rounded-2xl bg-card">
                      {section.items.map((item, idx) => {
                        const active = isActivePath(pathname, item.to)
                        return (
                          <li key={item.to}>
                            <Link
                              to={item.to}
                              onClick={() => setMoreOpen(false)}
                              aria-current={active ? 'page' : undefined}
                              className="flex min-h-12 items-center gap-3 pl-4 active:bg-accent"
                            >
                              <span
                                className={cn(
                                  'flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white',
                                  item.tint,
                                )}
                                aria-hidden
                              >
                                <item.icon className="h-[18px] w-[18px]" strokeWidth={2} />
                              </span>
                              <span
                                className={cn(
                                  'flex min-h-12 flex-1 items-center justify-between pr-4',
                                  idx > 0 && 'border-t border-border',
                                )}
                              >
                                <span className={cn('text-[1.0625rem]', active && 'font-semibold')}>
                                  {t(item.labelKey)}
                                </span>
                                <ChevronRight className="h-4 w-4 text-muted-foreground/60" aria-hidden />
                              </span>
                            </Link>
                          </li>
                        )
                      })}
                    </ul>
                  </section>
                ))}
              </div>
            </DialogPrimitive.Content>
          </DialogPrimitive.Portal>
        </DialogPrimitive.Root>
      </div>
    </nav>
  )
}
