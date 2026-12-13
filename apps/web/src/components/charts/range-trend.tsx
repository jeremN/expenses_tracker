import { useState } from 'react'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { useFormat } from '~/lib/format'
import { useTranslation } from '~/i18n'
import { cn } from '~/lib/utils'
import { LineChart, type LinePoint } from './line-chart'
import { TIME_RANGES, filterRange, pctChange, type TimeRange } from './scale'

/** iOS segmented control for the chart's time range (filters sit above the chart). */
export function RangeSelector({ value, onChange, className }: { value: TimeRange; onChange: (r: TimeRange) => void; className?: string }) {
  const { t } = useTranslation()
  return (
    <div role="radiogroup" aria-label={t('range.label')} className={cn('flex rounded-[0.625rem] bg-muted p-0.5', className)}>
      {TIME_RANGES.map((r) => (
        <button
          key={r}
          type="button"
          role="radio"
          aria-checked={value === r}
          aria-label={t(`range.${r}.long`)}
          onClick={() => onChange(r)}
          className={cn(
            'h-8 flex-1 rounded-lg px-2.5 text-footnote tabular-nums transition-colors sm:flex-none',
            value === r ? 'bg-card font-semibold shadow-soft dark:bg-accent' : 'font-medium text-muted-foreground hover:text-foreground',
          )}
        >
          {t(`range.${r}`)}
        </button>
      ))}
    </div>
  )
}

/**
 * Finary-style trend card: change over the selected range as a headline
 * (signed amount + %, arrow so it never relies on green/red alone), the range
 * selector, then the line.
 */
export function RangeTrend({ points, label, defaultRange = '1Y' }: { points: LinePoint[]; label: string; defaultRange?: TimeRange }) {
  const { t } = useTranslation()
  const { formatMoney } = useFormat()
  const [range, setRange] = useState<TimeRange>(defaultRange)

  const visible = filterRange(points, range)
  const first = visible[0]
  const last = visible[visible.length - 1]
  const delta = first && last && visible.length > 1 ? last.value - first.value : null
  const pct = delta !== null ? pctChange(last.value, first.value) : null
  const up = (delta ?? 0) > 0
  const flat = delta === null || delta === 0

  return (
    <div className="rounded-2xl bg-card p-4 sm:p-6">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-footnote text-muted-foreground">{t(`range.${range}.long`)}</p>
          {flat ? (
            <p className="flex items-center gap-1 text-headline text-muted-foreground">
              <Minus className="h-4 w-4" aria-hidden />
              {delta === null ? t('range.noData') : t('dashboard.trend.flat')}
            </p>
          ) : (
            <p className={cn('flex flex-wrap items-center gap-x-1.5 text-headline tabular-nums', up ? 'text-income' : 'text-expense')}>
              {up ? <ArrowUpRight className="h-4 w-4" aria-hidden /> : <ArrowDownRight className="h-4 w-4" aria-hidden />}
              <span>{`${up ? '+' : '−'}${formatMoney(Math.abs(delta))}`}</span>
              {pct !== null && (
                <span className="font-medium">({`${up ? '+' : '−'}${Math.abs(pct).toFixed(1)}%`})</span>
              )}
            </p>
          )}
        </div>
        <RangeSelector value={range} onChange={setRange} />
      </div>
      {visible.length >= 2 ? (
        <LineChart key={range} label={label} points={visible} />
      ) : (
        <p className="py-12 text-center text-footnote text-muted-foreground">{t('range.notEnough')}</p>
      )}
    </div>
  )
}
