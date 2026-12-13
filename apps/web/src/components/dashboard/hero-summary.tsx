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

/**
 * The month at a glance: one hero figure (what's left), the two flows that
 * produce it, and a meter for how much of the income is already spent.
 */
export function HeroSummary({ current, previous }: { current: MonthData; previous: MonthData }) {
  const { t } = useTranslation()
  const spentRatio = current.income > 0 ? current.expenses / current.income : null

  return (
    <Card className="p-5 sm:p-6">
      <div>
        <h2 className="text-footnote font-medium text-muted-foreground">{t('dashboard.leftThisMonth')}</h2>
        <div className="mt-0.5 flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <Amount
            cents={current.balance}
            tone="neutral"
            sign={current.balance < 0}
            className="text-[2.75rem] leading-[1.1] font-bold tracking-tight proportional-nums sm:text-5xl"
          />
          <TrendChip current={current.balance} previous={previous.balance} />
        </div>
      </div>

      {spentRatio !== null ? (
        <SpendMeter ratio={spentRatio} />
      ) : (
        <p className="mt-4 text-footnote text-muted-foreground">{t('dashboard.noIncomeYet')}</p>
      )}

      {/* The two flows sit on the card itself, split by a hairline: no cards inside the card. */}
      <div className="mt-5 grid grid-cols-2 divide-x divide-border border-t border-border pt-4">
        <Flow
          label={t('dashboard.income')}
          icon={<ArrowDownRight className="h-4 w-4" />}
          iconClass="bg-income-subtle text-income"
          cents={current.income}
          tone="income"
          current={current.income}
          previous={previous.income}
        />
        <Flow
          label={t('dashboard.expenses')}
          icon={<ArrowUpRight className="h-4 w-4" />}
          iconClass="bg-expense-subtle text-expense"
          cents={current.expenses}
          tone="expense"
          current={current.expenses}
          previous={previous.expenses}
          upIsBad
        />
      </div>
    </Card>
  )
}

function Flow({
  label,
  icon,
  iconClass,
  cents,
  tone,
  current,
  previous,
  upIsBad,
}: {
  label: string
  icon: React.ReactNode
  iconClass: string
  cents: number
  tone: 'income' | 'expense'
  current: number
  previous: number
  upIsBad?: boolean
}) {
  return (
    <div className="min-w-0 px-0 first:pr-3 last:pl-4">
      <div className="flex items-center gap-2">
        <span className={cn('flex h-7 w-7 items-center justify-center rounded-full', iconClass)} aria-hidden>
          {icon}
        </span>
        <span className="text-footnote font-medium text-muted-foreground">{label}</span>
      </div>
      <Amount cents={cents} tone={tone} className="mt-2 block text-xl font-semibold proportional-nums sm:text-2xl" />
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
        'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-caption font-semibold tabular-nums',
        good ? 'bg-income-subtle text-income' : 'bg-expense-subtle text-expense',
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
        className="h-2 w-full overflow-hidden rounded-full bg-muted"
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
