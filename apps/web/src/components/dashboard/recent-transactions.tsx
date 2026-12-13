import { CategoryIcon } from '~/lib/category-icon'
import { Link } from '@tanstack/react-router'
import { ArrowDownLeft, ArrowUpRight, ChevronRight, Receipt } from 'lucide-react'
import type { Transaction } from '@tracker/shared'
import { Amount } from '~/components/ui/amount'
import { useTranslation } from '~/i18n'
import { cn } from '~/lib/utils'

interface RecentTransactionsProps {
  transactions: Transaction[]
  limit?: number
}

function isoDay(d: Date) {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

/** Groups transactions by day with Today / Yesterday headings. */
export function useDayLabel() {
  const { t, locale } = useTranslation()
  const today = new Date()
  const fmt = new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-US', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  })
  const formatDate = (iso: string) => {
    const [y, m, d] = iso.split('-').map(Number)
    const date = new Date(y, m - 1, d)
    return y === today.getFullYear()
      ? fmt.format(date)
      : date.toLocaleDateString(locale === 'fr' ? 'fr-FR' : 'en-US', { day: 'numeric', month: 'short', year: 'numeric' })
  }
  const yesterday = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1)
  return (iso: string) =>
    iso === isoDay(today) ? t('date.today') : iso === isoDay(yesterday) ? t('date.yesterday') : formatDate(iso)
}

export function groupByDay<T extends { date: string }>(items: T[]): [string, T[]][] {
  const groups = new Map<string, T[]>()
  for (const it of items) {
    const g = groups.get(it.date)
    if (g) g.push(it)
    else groups.set(it.date, [it])
  }
  return [...groups.entries()]
}

/** Leading icon: tinted by category color (identity), arrow carries direction. */
/**
 * Leading icon for a money row: the category's own glyph on a wash of its
 * color (Revolut/Finary style), or a direction arrow when uncategorized.
 * The glyph stays in the text color — the tint is only the background.
 */
export function TxIcon({ type, color, icon }: { type: string; color?: string | null; icon?: string | null }) {
  const Arrow = type === 'income' ? ArrowDownLeft : ArrowUpRight
  return (
    <span
      aria-hidden
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-muted text-foreground"
      style={color ? { backgroundColor: `color-mix(in oklab, ${color} 22%, transparent)` } : undefined}
    >
      {icon ? <CategoryIcon name={icon} className="h-4 w-4" /> : <Arrow className="h-4 w-4" />}
    </span>
  )
}

export function RecentTransactions({ transactions, limit = 8 }: RecentTransactionsProps) {
  const { t } = useTranslation()
  const dayLabel = useDayLabel()
  const groups = groupByDay(transactions.slice(0, limit))

  return (
    <section aria-labelledby="recent-tx">
      <div className="mb-2 flex items-baseline justify-between px-1">
        <h2 id="recent-tx" className="text-headline">
          {t('dashboard.recentTransactions')}
        </h2>
        <Link to="/transactions" className="text-sm font-medium text-primary">
          {t('dashboard.seeAll')}
        </Link>
      </div>

      {transactions.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 rounded-2xl bg-card py-10 text-center">
          <Receipt className="h-6 w-6 text-muted-foreground" aria-hidden />
          <p className="text-sm text-muted-foreground">{t('dashboard.noTransactions')}</p>
        </div>
      ) : (
        <div className="space-y-4">
          {groups.map(([day, items]) => (
            <div key={day}>
              <h3 className="px-1 pb-1.5 text-footnote font-medium text-muted-foreground">{dayLabel(day)}</h3>
              <ul className="overflow-hidden rounded-2xl bg-card">
                {items.map((tx, i) => (
                  <li key={tx.id}>
                    <Link
                      to="/transactions/$id/edit"
                      params={{ id: String(tx.id) }}
                      className="flex min-h-14 items-center gap-3 pl-3 transition-colors hover:bg-accent/50 active:bg-accent"
                    >
                      <TxIcon type={tx.type} color={tx.category?.color} icon={tx.category?.icon} />
                      <div
                        className={cn(
                          'flex min-h-14 min-w-0 flex-1 items-center gap-2 py-2 pr-3',
                          i > 0 && 'border-t border-border',
                        )}
                      >
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[0.9375rem] font-medium">
                            {tx.description || t('dashboard.untitled')}
                          </p>
                          {tx.category && (
                            <p className="truncate text-footnote text-muted-foreground">{tx.category.name}</p>
                          )}
                        </div>
                        <Amount
                          cents={tx.amount}
                          tone={tx.type === 'income' ? 'income' : 'expense'}
                          className="shrink-0 text-[0.9375rem] font-semibold"
                        />
                        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/50" aria-hidden />
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
