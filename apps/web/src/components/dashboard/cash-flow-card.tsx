import type { MonthlySummary } from '@tracker/shared'
import { Card } from '~/components/ui/card'
import { ColumnChart } from '~/components/charts/column-chart'
import { lastMonths, monthLabel, pctChange } from '~/components/charts/scale'
import { useFormat } from '~/lib/format'
import { useTranslation } from '~/i18n'

/** Six-month cash flow with a one-line takeaway above the chart (HIG: headline summary). */
export function CashFlowCard({ data }: { data: MonthlySummary[] }) {
  const { t, locale } = useTranslation()
  const { formatMoney, formatMoneyCompact } = useFormat()

  const byMonth = new Map(data.map((m) => [m.month, m]))
  const keys = lastMonths(6)
  const rows = keys.map((key) => {
    const m = byMonth.get(key)
    return {
      key,
      label: monthLabel(key, locale),
      fullLabel: monthLabel(key, locale, 'long'),
      values: { income: m?.income ?? 0, expenses: m?.expenses ?? 0 },
    }
  })

  const cur = rows[rows.length - 1].values.expenses
  const prev = rows[rows.length - 2].values.expenses
  const change = pctChange(cur, prev)
  const headline =
    change === null
      ? t('dashboard.cashFlow.noBaseline')
      : Math.abs(change) < 1
        ? t('dashboard.cashFlow.flat')
        : t(change < 0 ? 'dashboard.cashFlow.down' : 'dashboard.cashFlow.up', {
            pct: Math.round(Math.abs(change)),
          })

  return (
    <Card className="p-4 sm:p-6">
      <div className="flex items-baseline justify-between gap-2">
        <h2 className="text-headline">{t('dashboard.cashFlow')}</h2>
        <span className="text-footnote text-muted-foreground">{t('dashboard.lastSixMonths')}</span>
      </div>
      <p className="mt-1 text-sm text-muted-foreground">{headline}</p>
      <ColumnChart
        className="mt-4"
        series={[
          { key: 'income', label: t('dashboard.income'), color: 'var(--series-1)' },
          { key: 'expenses', label: t('dashboard.expenses'), color: 'var(--series-2)' },
        ]}
        data={rows}
        formatValue={formatMoney}
        formatTick={formatMoneyCompact}
        defaultIndex={rows.length - 1}
      />
    </Card>
  )
}
