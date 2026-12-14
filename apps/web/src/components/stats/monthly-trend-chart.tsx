import { ColumnChart } from '~/components/charts/column-chart'
import { monthLabel } from '~/components/charts/scale'
import { Amount } from '~/components/ui/amount'
import { useFormat } from '~/lib/format'
import { useTranslation } from '~/i18n'
import { cn } from '~/lib/utils'

export type MonthlySummaryRow = {
  month: string
  income: number
  expenses: number
  balance: number
}

/** A year of income vs spending: headline takeaway, three totals, 12 columns. */
export function MonthlyTrendChart({ data, year }: { data: MonthlySummaryRow[]; year: number }) {
  const { t, locale } = useTranslation()
  const { formatMoney, formatMoneyCompact } = useFormat()

  if (data.length === 0) {
    return <p className="py-12 text-center text-sm text-muted-foreground">{t('stats.trend.noData')}</p>
  }

  const byMonth = new Map(data.map((r) => [r.month, r]))
  const rows = Array.from({ length: 12 }, (_, i) => {
    const key = `${year}-${String(i + 1).padStart(2, '0')}`
    const r = byMonth.get(key)
    return {
      key,
      label: monthLabel(key, locale).slice(0, 3),
      fullLabel: monthLabel(key, locale, 'long'),
      values: { income: r?.income ?? 0, expenses: r?.expenses ?? 0 },
    }
  })

  const income = data.reduce((s, r) => s + r.income, 0)
  const spent = data.reduce((s, r) => s + r.expenses, 0)
  const net = income - spent
  const now = new Date()
  const currentIndex = year === now.getFullYear() ? now.getMonth() : undefined

  return (
    <div>
      <p className="text-sm text-muted-foreground">
        {net >= 0 && income > 0
          ? t('stats.trend.headline', { pct: Math.round((net / income) * 100), year })
          : t('stats.trend.headlineNegative', { year })}
      </p>

      {/* Container query in rem: stacks when the text is enlarged, not just on narrow screens. */}
      <div className="@container">
      <dl className="mt-4 grid grid-cols-1 divide-y divide-border border-y border-border @xs:grid-cols-3 @xs:divide-x @xs:divide-y-0 @xs:[&>div]:px-3 @xs:[&>div:first-child]:pl-0">
        <Total label={t('stats.trend.totalIncome')} cents={income} />
        <Total label={t('stats.trend.totalSpent')} cents={spent} />
        <Total label={t('stats.trend.net')} cents={net} signed />
      </dl>
      </div>

      <ColumnChart
        className="mt-5"
        series={[
          { key: 'income', label: t('common.income'), color: 'var(--series-1)' },
          { key: 'expenses', label: t('common.expense'), color: 'var(--series-2)' },
        ]}
        data={rows}
        formatValue={formatMoney}
        formatTick={formatMoneyCompact}
        defaultIndex={currentIndex}
        height={200}
      />
    </div>
  )
}

function Total({ label, cents, signed }: { label: string; cents: number; signed?: boolean }) {
  const { formatMoney, formatMoneyCompact } = useFormat()
  return (
    <div className="min-w-0 py-1">
      <dt className="truncate text-caption text-muted-foreground">{label}</dt>
      {/* Compact on phones (€21.6K) so three tiles fit; full value for VoiceOver and on wider screens. */}
      <dd
        className={cn(
          'font-figure mt-0.5 truncate text-[1.375rem] leading-tight tracking-[-0.02em] proportional-nums',
          signed && (cents < 0 ? 'text-expense' : 'text-income'),
        )}
        aria-label={formatMoney(cents)}
      >
        <span className="sm:hidden">
          {signed && cents < 0 ? '−' : ''}
          {formatMoneyCompact(Math.abs(cents))}
        </span>
        <span className="hidden sm:inline">
          <Amount cents={cents} tone={signed ? 'signed' : 'neutral'} sign={signed ? cents < 0 : false} className="proportional-nums tracking-[-0.02em]" />
        </span>
      </dd>
    </div>
  )
}
