import { Link } from '@tanstack/react-router'
import { ChevronRight, TrendingDown, TrendingUp } from 'lucide-react'
import { Card } from '~/components/ui/card'
import { Amount } from '~/components/ui/amount'
import { Sparkline } from '~/components/charts/sparkline'
import { useTranslation } from '~/i18n'
import { cn } from '~/lib/utils'

interface NetWorthSummaryProps {
  netWorth: number
  totalAssets: number
  totalLiabilities: number
  /** Change vs the previous snapshot, or null when there's nothing to compare. */
  delta: number | null
  /** Snapshot values, oldest first (for the sparkline). */
  trend?: number[]
}

/** Stat tile: label · value · delta · 12-point trend. Whole card is the link. */
export function NetWorthSummary({ netWorth, totalAssets, totalLiabilities, delta, trend = [] }: NetWorthSummaryProps) {
  const { t } = useTranslation()

  return (
    <Card className="relative pt-3 pb-5">
      <Link
        to="/net-worth"
        className="absolute inset-0 focus-visible:outline-2"
        aria-label={`${t('dashboard.netWorth.title')} — ${t('dashboard.netWorth.viewAll')}`}
      />
      <div className="flex items-center justify-between">
        <h2 className="text-headline">
          {t('dashboard.netWorth.title')}
        </h2>
        <ChevronRight className="h-4 w-4 text-muted-foreground/60" aria-hidden />
      </div>

      <div className="mt-2 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <Amount
          cents={netWorth}
          tone="neutral"
          sign={netWorth < 0}
          className="font-figure text-[2.5rem] leading-none tracking-[-0.03em] proportional-nums"
        />
        {delta !== null && delta !== 0 && (
          <span
            className={cn(
              'inline-flex items-center gap-1 text-footnote font-semibold',
              delta > 0 ? 'text-income' : 'text-expense',
            )}
          >
            {delta > 0 ? <TrendingUp className="h-3 w-3" aria-hidden /> : <TrendingDown className="h-3 w-3" aria-hidden />}
            <Amount cents={delta} tone="neutral" sign />
          </span>
        )}
      </div>

      {trend.length >= 2 && (
        <Sparkline
          className="mt-3"
          values={trend}
          label={t('dashboard.netWorth.trend', { count: trend.length })}
        />
      )}

      <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
        <div>
          <dt className="text-footnote text-muted-foreground">{t('netWorth.assets')}</dt>
          <dd>
            <Amount cents={totalAssets} tone="neutral" className="font-semibold" />
          </dd>
        </div>
        <div>
          <dt className="text-footnote text-muted-foreground">{t('netWorth.liabilities')}</dt>
          <dd>
            <Amount cents={totalLiabilities} tone="neutral" className="font-semibold" />
          </dd>
        </div>
      </dl>
    </Card>
  )
}
