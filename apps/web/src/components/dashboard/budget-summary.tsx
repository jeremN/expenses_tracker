import { Link } from '@tanstack/react-router'
import { AlertTriangle, Gauge } from 'lucide-react'
import type { BudgetOverviewItem } from '@tracker/shared'
import { Card } from '~/components/ui/card'
import { useFormat } from '~/lib/format'
import { useTranslation } from '~/i18n'
import { cn } from '~/lib/utils'
import { summarizeBudgets, type BudgetPaceAlert } from './budget-summary.helpers'

/** Budget meters: fill carries severity; "left"/"over" text + icon carry state. */
export function BudgetSummary({ items, paceAlerts = [] }: { items: BudgetOverviewItem[]; paceAlerts?: BudgetPaceAlert[] }) {
  const { t } = useTranslation()
  const { formatMoney, formatMoneyCompact } = useFormat()
  const { totalBudget, totalSpent, overallPct, overallOver, concerns } = summarizeBudgets(items)

  return (
    <Card className="pt-3 pb-5">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-headline">{t('dashboard.budgets.title')}</h2>
        <Link to="/budgets" className="text-sm font-medium text-primary">
          {t('dashboard.seeAll')}
        </Link>
      </div>

      <p className="mt-1 text-sm text-muted-foreground tabular-nums">
        {t('budgets.summary', { spent: formatMoney(totalSpent), budget: formatMoney(totalBudget) })}
      </p>
      <Meter ratio={overallPct} over={overallOver} className="mt-2 h-2" />

      {/* Early warning, stated plainly: where the month is heading, not an alarm. */}
      {paceAlerts.length > 0 && (
        <ul className="mt-4 space-y-2">
          {paceAlerts.map((a) => (
            <li key={a.categoryId} className="flex gap-2 text-[0.9375rem] text-pretty">
              <Gauge className="mt-0.5 h-4 w-4 shrink-0 text-investment" aria-hidden />
              <span>
                {t('dashboard.budgets.pace', {
                  category: a.categoryName,
                  // A projection: whole units only, no false precision.
                  projected: formatMoneyCompact(a.projected),
                  over: formatMoneyCompact(a.projected - a.budget),
                })}
              </span>
            </li>
          ))}
        </ul>
      )}

      <ul className="mt-4 space-y-3.5">
        {concerns.map((c) => {
          const remaining = c.budget - c.spent
          return (
            <li key={c.categoryId}>
              <div className="flex items-center justify-between gap-3 text-sm">
                <span className="flex min-w-0 items-center gap-2 font-medium">
                  {c.categoryColor && (
                    <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: c.categoryColor }} />
                  )}
                  <span className="truncate">{c.categoryName}</span>
                </span>
                <span
                  className={cn(
                    'flex shrink-0 items-center gap-1 tabular-nums',
                    c.over ? 'font-semibold text-expense' : 'text-muted-foreground',
                  )}
                >
                  {c.over && <AlertTriangle className="h-3.5 w-3.5" aria-label={t('dashboard.budgets.over')} />}
                  {c.over
                    ? t('dashboard.budgets.overBy', { amount: formatMoney(-remaining) })
                    : t('dashboard.budgets.left', { amount: formatMoney(remaining) })}
                </span>
              </div>
              <Meter ratio={c.ratio} over={c.over} className="mt-1.5 h-1.5" />
            </li>
          )
        })}
      </ul>
    </Card>
  )
}

export function Meter({ ratio, over, className }: { ratio: number; over: boolean; className?: string }) {
  const fill = over ? 'bg-expense' : ratio > 0.8 ? 'bg-investment' : 'bg-primary-solid'
  return (
    <div className={cn('w-full overflow-hidden rounded-full bg-muted', className)} aria-hidden>
      <div
        className={cn('h-full rounded-full transition-[width] duration-700 ease-out', fill)}
        style={{ width: `${Math.min(Math.max(ratio, 0), 1) * 100}%` }}
      />
    </div>
  )
}
