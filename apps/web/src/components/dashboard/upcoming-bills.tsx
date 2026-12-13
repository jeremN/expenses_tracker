import { Link } from '@tanstack/react-router'
import { Amount } from '~/components/ui/amount'
import { useTranslation } from '~/i18n'
import { cn } from '~/lib/utils'
import { TxIcon } from './recent-transactions'

export interface UpcomingItem {
  id: string
  date: string
  inDays: number
  type: 'income' | 'expense'
  amount: number
  description: string | null
  category: { name: string; color: string | null; icon: string | null } | null
}

const TAGS = { en: 'en-US', fr: 'fr-FR' } as const

/** Next month of recurring money, soonest first, with the expense total up top. */
export function UpcomingBills({ items }: { items: UpcomingItem[] }) {
  const { t, locale } = useTranslation()
  if (items.length === 0) return null

  const totalOut = items.filter((i) => i.type === 'expense').reduce((s, i) => s + i.amount, 0)
  const when = (i: UpcomingItem) => {
    if (i.inDays === 1) return t('dashboard.upcoming.tomorrow')
    if (i.inDays <= 6) return t('dashboard.upcoming.inDays', { n: i.inDays })
    const [y, m, d] = i.date.split('-').map(Number)
    return new Date(y, m - 1, d).toLocaleDateString(TAGS[locale], { weekday: 'short', day: 'numeric', month: 'short' })
  }

  return (
    <section aria-labelledby="upcoming-title">
      <div className="mb-2 flex items-baseline justify-between px-1">
        <h2 id="upcoming-title" className="text-headline">{t('dashboard.upcoming.title')}</h2>
        <Link to="/recurring" className="text-sm font-medium text-primary">{t('dashboard.seeAll')}</Link>
      </div>
      <div className="overflow-hidden rounded-2xl bg-card">
        {totalOut > 0 && (
          <p className="flex items-baseline justify-between gap-2 border-b border-border px-4 py-3 text-footnote text-muted-foreground">
            {t('dashboard.upcoming.totalOut')}
            <Amount cents={totalOut} tone="neutral" className="text-[0.9375rem] font-semibold text-foreground" />
          </p>
        )}
        <ul>
          {items.map((item, i) => (
            <li key={item.id} className="flex items-center gap-3 pl-4">
              <TxIcon type={item.type} color={item.category?.color} icon={item.category?.icon} />
              <div className={cn('flex min-h-14 min-w-0 flex-1 items-center gap-2 py-2 pr-4', i > 0 && 'border-t border-border')}>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-[0.9375rem] font-medium">{item.description || item.category?.name || t('dashboard.untitled')}</p>
                  <p className="truncate text-footnote text-muted-foreground">{when(item)}</p>
                </div>
                <Amount cents={item.amount} tone={item.type === 'income' ? 'income' : 'expense'} className="shrink-0 text-[0.9375rem] font-semibold" />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </section>
  )
}
