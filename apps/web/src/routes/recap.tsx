import { createFileRoute, Link } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { Schema } from 'effect'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { RECONCILIATION_CATEGORY } from '@tracker/db'
import { Button } from '~/components/ui/button'
import { Skeleton } from '~/components/ui/skeleton'
import { RouteError } from '~/components/route-error'
import { PageHeader } from '~/components/layout/page-header'
import { useLocale, useTranslation } from '~/i18n'
import { LOCALE_TAGS, useFormat } from '~/lib/format'
import { cn } from '~/lib/utils'
import { buildRecap, nextMonth, previousMonth, type Recap } from '~/lib/recap'
import { withServerFn } from '~/server/logger'
import { sv } from '~/server/schema-validator'
import {
  runCapability,
  getMonthlySummaryCap,
  getCategoryBreakdownCap,
  listTransactions,
  getBudgetOverviewCap,
  listNetWorthSnapshots,
} from '~/server/capabilities'

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/

function currentMonth(): string {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`
}

// --- Server ---

const getRecap = createServerFn({ method: 'GET' })
  .validator(sv(Schema.Struct({ month: Schema.String.check(Schema.isPattern(MONTH_RE)) })))
  .handler(
    withServerFn('server-fn:getRecap', async ({ data: { month } }) => {
      const prev = previousMonth(month)
      const years = [...new Set([month.slice(0, 4), prev.slice(0, 4)])]
      const [summaries, categories, previousCategories, txs, budgets, snapshots] = await Promise.all([
        Promise.all(years.map((year) => runCapability(getMonthlySummaryCap, { year }))).then((r) => r.flat()),
        runCapability(getCategoryBreakdownCap, { month }),
        runCapability(getCategoryBreakdownCap, { month: prev }),
        runCapability(listTransactions, { month, type: 'expense', limit: 5000 }),
        runCapability(getBudgetOverviewCap, { month }),
        runCapability(listNetWorthSnapshots, {}),
      ])
      const cur = summaries.find((s) => s.month === month)
      const before = summaries.find((s) => s.month === prev)
      const toCategory = (c: (typeof categories)[number]) => ({
        id: c.category_id,
        name: c.category_name,
        color: c.category_color,
        total: Number(c.total) || 0,
      })
      return buildRecap({
        month,
        income: Number(cur?.income) || 0,
        expenses: Number(cur?.expenses) || 0,
        previous: before ? { income: Number(before.income) || 0, expenses: Number(before.expenses) || 0 } : null,
        categories: categories.map(toCategory),
        previousCategories: previousCategories.map(toCategory),
        // Balance corrections aren't purchases.
        expensesList: txs
          .filter((t) => t.category?.name !== RECONCILIATION_CATEGORY)
          .map((t) => ({ id: t.id, description: t.description, amount: t.amount, date: t.date, categoryName: t.category?.name ?? null })),
        budgets: budgets.map((b) => ({
          categoryId: b.category_id,
          categoryName: b.category_name,
          budget: b.budget ?? null,
          spent: Number(b.spent) || 0,
        })),
        netWorthSnapshots: snapshots.map((s) => ({ date: s.date, netWorth: s.netWorth })),
      })
    }),
  )

// --- Route ---

interface RecapSearch {
  month?: string
}

export const Route = createFileRoute('/recap')({
  validateSearch: (search: Record<string, unknown>): RecapSearch =>
    typeof search.month === 'string' && MONTH_RE.test(search.month) && search.month <= currentMonth()
      ? { month: search.month }
      : {},
  // Default to the last complete month; re-validate here too (raw values can reach loaderDeps).
  loaderDeps: ({ search }) => ({
    month:
      typeof search.month === 'string' && MONTH_RE.test(search.month) && search.month <= currentMonth()
        ? search.month
        : previousMonth(currentMonth()),
  }),
  loader: ({ deps }) => getRecap({ data: deps }),
  component: RecapPage,
  pendingComponent: RecapSkeleton,
  errorComponent: ({ error }) => <RouteError error={error as Error} />,
})

function RecapSkeleton() {
  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <Skeleton className="h-10 w-56" />
      <Skeleton className="h-24" />
      <Skeleton className="h-64" />
    </div>
  )
}

// --- Page ---

function RecapPage() {
  const recap = Route.useLoaderData() as Recap
  const { t } = useTranslation()
  const { locale } = useLocale()
  const { formatMoney, formatMoneyCompact, formatDate } = useFormat()
  const monthName = (m: string, withYear = true) => {
    const [y, mo] = m.split('-').map(Number)
    return new Date(y, mo - 1, 1).toLocaleDateString(LOCALE_TAGS[locale], withYear ? { month: 'long', year: 'numeric' } : { month: 'long' })
  }
  const prev = previousMonth(recap.month)
  const next = nextMonth(recap.month)
  const inProgress = recap.month === currentMonth()
  const pct = (ratio: number) => Math.round(Math.abs(ratio) * 100)

  const lede: string[] = []
  if (recap.kind !== 'empty') {
    if (recap.savingsRate != null && recap.kind === 'saved') lede.push(t('recap.lede.rate', { pct: pct(recap.savingsRate) }))
    if (recap.spendChange != null) {
      const prevName = monthName(prev, false)
      lede.push(
        Math.abs(recap.spendChange) < 0.01
          ? t('recap.lede.level', { month: prevName })
          : t(recap.spendChange > 0 ? 'recap.lede.rose' : 'recap.lede.fell', { pct: pct(recap.spendChange), month: prevName }),
      )
    }
    const movers = [
      recap.riser && t('recap.lede.riser', { name: recap.riser.name ?? t('recap.uncategorized'), amount: formatMoneyCompact(recap.riser.change ?? recap.riser.total) }),
      recap.faller && t('recap.lede.faller', { name: recap.faller.name ?? t('recap.uncategorized'), amount: formatMoneyCompact(-(recap.faller.change ?? 0)) }),
    ].filter(Boolean)
    if (movers.length) lede.push(movers.join(t('recap.lede.join')) + '.')
  }

  return (
    <article className="mx-auto max-w-2xl">
      <PageHeader
        title={t('recap.title')}
        subtitle={<span className="inline-block first-letter:uppercase">{monthName(recap.month)}</span>}
        actions={
          <nav aria-label={t('recap.monthNav')} className="flex items-center gap-1">
            <Button variant="outline" size="icon" asChild>
              <Link to="/recap" search={{ month: prev }} aria-label={t('recap.previous', { month: monthName(prev) })}>
                <ChevronLeft className="h-4 w-4" />
              </Link>
            </Button>
            {inProgress ? (
              <Button variant="outline" size="icon" disabled aria-label={t('recap.nextUnavailable')}>
                <ChevronRight className="h-4 w-4" />
              </Button>
            ) : (
              <Button variant="outline" size="icon" asChild>
                <Link to="/recap" search={{ month: next }} aria-label={t('recap.next', { month: monthName(next) })}>
                  <ChevronRight className="h-4 w-4" />
                </Link>
              </Button>
            )}
          </nav>
        }
      />

      {/* Headline + standfirst */}
      <header className="section-rule pt-4 pb-6">
        {inProgress && <p className="mb-2 text-footnote font-semibold text-investment">{t('recap.inProgress')}</p>}
        <h2 className="font-display text-[1.875rem] leading-[1.1] font-semibold tracking-[-0.015em] text-balance sm:text-[2.375rem]">
          {recap.kind === 'empty'
            ? t('recap.headline.empty')
            : recap.kind === 'saved'
              ? t('recap.headline.saved', { net: formatMoneyCompact(recap.net), income: formatMoneyCompact(recap.income) })
              : t('recap.headline.overspent', { amount: formatMoneyCompact(-recap.net) })}
        </h2>
        {lede.length > 0 && <p className="mt-3 text-[1.0625rem] leading-relaxed text-muted-foreground text-pretty">{lede.join(' ')}</p>}
        {recap.kind !== 'empty' && (
          <dl className="mt-5 grid grid-cols-2 divide-x divide-border border-y border-border">
            <div className="py-3 pr-3">
              <dt className="text-footnote text-muted-foreground">{t('dashboard.cameIn')}</dt>
              <dd className="font-figure text-[1.5rem] leading-tight tracking-[-0.02em] proportional-nums text-income">{formatMoney(recap.income)}</dd>
            </div>
            <div className="py-3 pl-3">
              <dt className="text-footnote text-muted-foreground">{t('dashboard.wentOut')}</dt>
              <dd className="font-figure text-[1.5rem] leading-tight tracking-[-0.02em] proportional-nums text-expense">{formatMoney(recap.expenses)}</dd>
            </div>
          </dl>
        )}
      </header>

      {recap.categories.length > 0 && (
        <section className="section-rule pt-3 pb-6" aria-labelledby="recap-where">
          <h2 id="recap-where" className="text-headline">{t('recap.where.title')}</h2>
          <ol className="mt-3">
            {recap.categories.slice(0, 6).map((c) => (
              <li key={c.id ?? 'none'} className="border-t border-border py-2.5 first:border-t-0">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="flex min-w-0 items-center gap-2 text-[0.9375rem] font-medium">
                    <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: c.color ?? 'var(--muted-foreground)' }} />
                    <span className="truncate">{c.name ?? t('recap.uncategorized')}</span>
                  </span>
                  <span className="shrink-0 text-[0.9375rem] font-semibold tabular-nums">{formatMoney(c.total)}</span>
                </div>
                <div className="mt-1.5 flex items-center gap-3">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted" aria-hidden>
                    <div className="h-full rounded-full bg-primary-solid" style={{ width: `${Math.max(c.share * 100, 1)}%` }} />
                  </div>
                  <span className="w-32 shrink-0 text-right text-footnote text-muted-foreground tabular-nums">
                    {t('recap.where.share', { pct: Math.round(c.share * 100) })}
                    {c.change != null && Math.abs(c.change) >= 100 && (
                      <>
                        {' · '}
                        <span className={cn(c.change > 0 ? 'text-expense' : 'text-income')}>
                          {c.change > 0 ? '+' : '−'}
                          {formatMoneyCompact(Math.abs(c.change))}
                        </span>
                      </>
                    )}
                    {c.change == null && recap.spendChange != null && <> · {t('recap.where.new')}</>}
                  </span>
                </div>
              </li>
            ))}
          </ol>
        </section>
      )}

      {recap.biggest.length > 0 && (
        <section className="section-rule pt-3 pb-6" aria-labelledby="recap-biggest">
          <h2 id="recap-biggest" className="text-headline">{t('recap.biggest.title')}</h2>
          <ol className="mt-3">
            {recap.biggest.map((e) => (
              <li key={e.id} className="flex items-baseline justify-between gap-3 border-t border-border py-2.5 first:border-t-0">
                <span className="min-w-0">
                  <Link to="/transactions/$id/edit" params={{ id: String(e.id) }} className="block truncate text-[0.9375rem] font-medium">
                    {e.description || t('dashboard.untitled')}
                  </Link>
                  <span className="block truncate text-footnote text-muted-foreground">
                    {formatDate(e.date)}
                    {e.categoryName && ` · ${e.categoryName}`}
                  </span>
                </span>
                <span className="shrink-0 text-[0.9375rem] font-semibold tabular-nums">{formatMoney(e.amount)}</span>
              </li>
            ))}
          </ol>
        </section>
      )}

      {recap.budgets.total > 0 && (
        <section className="section-rule pt-3 pb-6" aria-labelledby="recap-budgets">
          <h2 id="recap-budgets" className="text-headline">{t('recap.budgets.title')}</h2>
          <p className="mt-1 text-[0.9375rem] text-pretty">
            {t('recap.budgets.kept', { kept: recap.budgets.kept, total: recap.budgets.total })}
            {recap.budgets.over.length > 0 && (
              <>
                {' '}
                {t('recap.budgets.over', {
                  list: recap.budgets.over.map((o) => `${o.name} (+${formatMoneyCompact(o.by)})`).join(', '),
                })}
              </>
            )}
          </p>
          <p className="mt-1 text-footnote text-muted-foreground">{t('recap.budgets.note')}</p>
        </section>
      )}

      {recap.netWorth && (
        <section className="section-rule pt-3 pb-6" aria-labelledby="recap-nw">
          <h2 id="recap-nw" className="text-headline">{t('recap.netWorth.title')}</h2>
          <p className="mt-1 text-[0.9375rem] text-pretty">
            {t('recap.netWorth.sentence', {
              change: `${recap.netWorth.change >= 0 ? '+' : '−'}${formatMoney(Math.abs(recap.netWorth.change))}`,
              end: formatMoney(recap.netWorth.end),
            })}
          </p>
        </section>
      )}
    </article>
  )
}
