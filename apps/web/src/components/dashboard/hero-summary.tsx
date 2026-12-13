import { ArrowDownRight, ArrowUpRight, Minus, AlertTriangle } from 'lucide-react'
import { Card } from '~/components/ui/card'
import { Amount } from '~/components/ui/amount'
import { pctChange } from '~/components/charts/scale'
import { useTranslation } from '~/i18n'
import { cn } from '~/lib/utils'

interface MonthData {
  income: number
  expenses: number
  balance: number
}

const TAGS = { en: 'en-US', fr: 'fr-FR' } as const

/**
 * The month at a glance, written as the lede of a money page: one sentence
 * with the figure set large in the middle of it ("You have €6,142.11 left
 * this month, up 227% on November."), then what came in and went out in two
 * ruled columns, and the share of income already spent.
 */
export function HeroSummary({ current, previous }: { current: MonthData; previous: MonthData }) {
  const { t, locale } = useTranslation()
  const spentRatio = current.income > 0 ? current.expenses / current.income : null
  const now = new Date()
  const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1).toLocaleDateString(TAGS[locale], { month: 'long' })
  const pct = pctChange(current.balance, previous.balance)
  const short = current.balance < 0

  return (
    <Card className="pt-4 pb-5">
      <h2 className="sr-only">{t('dashboard.leftThisMonth')}</h2>
      <p className="font-display text-[1.375rem] leading-snug text-balance sm:text-2xl [font-optical-sizing:auto]">
        {t(short ? 'dashboard.lede.shortBefore' : 'dashboard.lede.before')}{' '}
        <Amount
          cents={current.balance}
          tone="neutral"
          className="font-figure my-1 block text-[3.25rem] leading-none tracking-[-0.035em] proportional-nums sm:text-6xl"
        />{' '}
        {t(short ? 'dashboard.lede.shortAfter' : 'dashboard.lede.after')}
        {!short && pct !== null && Math.abs(pct) >= 0.05 && (
          <>
            ,{' '}
            <span className={cn('font-semibold', pct > 0 ? 'text-income' : 'text-expense')}>
              {t(pct > 0 ? 'dashboard.lede.up' : 'dashboard.lede.down', { pct: Math.abs(pct) >= 100 ? Math.round(Math.abs(pct)) : Math.abs(pct).toFixed(1) })}
            </span>{' '}
            {t('dashboard.lede.on', { month: lastMonth })}
          </>
        )}
        .
      </p>

      <div className="mt-5 grid grid-cols-2 divide-x divide-border border-t border-border">
        <Flow label={t('dashboard.cameIn')} cents={current.income} tone="income" current={current.income} previous={previous.income} />
        <Flow label={t('dashboard.wentOut')} cents={current.expenses} tone="expense" current={current.expenses} previous={previous.expenses} upIsBad />
      </div>

      {spentRatio !== null ? (
        <SpendMeter ratio={spentRatio} />
      ) : (
        <p className="mt-4 text-footnote text-muted-foreground">{t('dashboard.noIncomeYet')}</p>
      )}
    </Card>
  )
}

function Flow({
  label,
  cents,
  tone,
  current,
  previous,
  upIsBad,
}: {
  label: string
  cents: number
  tone: 'income' | 'expense'
  current: number
  previous: number
  upIsBad?: boolean
}) {
  return (
    <div className="min-w-0 pt-3 first:pr-3 last:pl-4">
      <p className="text-footnote text-muted-foreground">{label}</p>
      <Amount cents={cents} tone={tone} className="font-figure mt-0.5 block text-[1.625rem] leading-tight tracking-[-0.02em] proportional-nums sm:text-[1.875rem]" />
      <div className="mt-1">
        <TrendChip current={current} previous={previous} upIsBad={upIsBad} short />
      </div>
    </div>
  )
}

/** Delta vs last month: arrow + signed % + good/bad tint (never hue alone). */
export function TrendChip({
  current,
  previous,
  upIsBad,
  short,
}: {
  current: number
  previous: number
  upIsBad?: boolean
  /** Just the %, for tight columns; "vs last month" stays for screen readers. */
  short?: boolean
}) {
  const { t } = useTranslation()
  const pct = pctChange(current, previous)

  if (pct === null || Math.abs(pct) < 0.05) {
    return (
      <span className="inline-flex items-center gap-1 text-caption text-muted-foreground">
        <Minus className="h-3 w-3" aria-hidden />
        {t('dashboard.trend.flat')}
      </span>
    )
  }

  const up = pct > 0
  const good = upIsBad ? !up : up
  const value = `${up ? '+' : '−'}${Math.abs(pct) >= 100 ? Math.round(Math.abs(pct)) : Math.abs(pct).toFixed(1)}`
  return (
    <span
      className={cn(
        'inline-flex items-center gap-0.5 text-footnote font-semibold tabular-nums',
        good ? 'text-income' : 'text-expense',
      )}
    >
      {up ? <ArrowUpRight className="h-3 w-3" aria-hidden /> : <ArrowDownRight className="h-3 w-3" aria-hidden />}
      {short ? (
        <>
          <span aria-hidden>{`${value}%`}</span>
          <span className="sr-only">{t('dashboard.trend.vsLastMonth', { value })}</span>
        </>
      ) : (
        t('dashboard.trend.vsLastMonth', { value })
      )}
    </span>
  )
}

/** Meter: fill carries severity, track is a lighter step; label + icon carry state. */
function SpendMeter({ ratio }: { ratio: number }) {
  const { t } = useTranslation()
  const pct = Math.round(ratio * 100)
  const state = ratio > 1 ? 'over' : ratio > 0.8 ? 'warn' : 'ok'
  const fill = state === 'over' ? 'bg-expense' : state === 'warn' ? 'bg-investment' : 'bg-primary-solid'

  return (
    <div className="mt-4">
      <div
        className="h-1.5 w-full overflow-hidden rounded-full bg-muted"
        role="meter"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.min(pct, 100)}
        aria-label={t('dashboard.spentOfIncome', { pct })}
      >
        <div
          className={cn('h-full rounded-full transition-[width] duration-700 ease-out', fill)}
          style={{ width: `${Math.min(ratio, 1) * 100}%` }}
        />
      </div>
      <p className="mt-1.5 flex items-center gap-1 text-footnote text-muted-foreground">
        {state !== 'ok' && <AlertTriangle className={cn('h-3.5 w-3.5', state === 'over' ? 'text-expense' : 'text-investment')} aria-hidden />}
        <span className="tabular-nums">{t('dashboard.spentOfIncome', { pct })}</span>
      </p>
    </div>
  )
}
