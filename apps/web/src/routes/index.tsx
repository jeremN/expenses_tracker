import { createFileRoute, Link } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { Plus, Upload } from 'lucide-react'
import type { MonthlySummary, Transaction, Category, BudgetOverviewItem } from '@tracker/shared'
import { HeroSummary } from '~/components/dashboard/hero-summary'
import { CashFlowCard } from '~/components/dashboard/cash-flow-card'
import { RecentTransactions } from '~/components/dashboard/recent-transactions'
import { BudgetSummary } from '~/components/dashboard/budget-summary'
import { budgetPaceAlerts, type BudgetPaceAlert } from '~/components/dashboard/budget-summary.helpers'
import { NetWorthSummary } from '~/components/dashboard/net-worth-summary'
import { latestNetWorthDelta } from '~/lib/net-worth.helpers'
import { Card } from '~/components/ui/card'
import { Button } from '~/components/ui/button'
import { Skeleton } from '~/components/ui/skeleton'
import { RouteError } from '~/components/route-error'
import { useTranslation } from '~/i18n'
import { withServerFn } from '~/server/logger'
import { runCapability, generateRecurringCap, getMonthlySummaryCap, listTransactions, listCategories, getBudgetOverviewCap, getNetWorth, listNetWorthSnapshots, listRecurringRules } from '~/server/capabilities'
import { cumulativeByDay, upcomingOccurrences } from '~/lib/money-calendar'
import { SpendingPace, type PaceData } from '~/components/dashboard/spending-pace'
import { UpcomingBills, type UpcomingItem } from '~/components/dashboard/upcoming-bills'
import { PageHeader, headerActionClass } from '~/components/layout/page-header'
import { PrivacyToggle } from '~/components/privacy-toggle'

// --- Server Functions ---

interface OverviewRow {
  category_id: number
  category_name: string
  category_color: string | null
  budget: number | null
  spent: number
}

const getDashboardData = createServerFn({ method: 'GET' }).handler(withServerFn('server-fn:getDashboardData', async () => {
  // Generate any missing recurring transactions first
  await runCapability(generateRecurringCap, {})

  const now = new Date()
  const currentYear = now.getFullYear().toString()
  const currentMonth = `${currentYear}-${String(now.getMonth() + 1).padStart(2, '0')}`

  // Calculate previous month string
  const prevDate = new Date(now.getFullYear(), now.getMonth() - 1, 1)
  const previousMonth = `${prevDate.getFullYear()}-${String(prevDate.getMonth() + 1).padStart(2, '0')}`

  const [monthly, prevYearMonthly, recentTransactions, categories, budgetRows, netWorth, nwSnapshots, monthExpenses, prevMonthExpenses, ruleRows] = await Promise.all([
    runCapability(getMonthlySummaryCap, { year: currentYear }),
    // The 6-month cash-flow window can reach into the previous year.
    runCapability(getMonthlySummaryCap, { year: (now.getFullYear() - 1).toString() }),
    runCapability(listTransactions, { limit: 10 }),
    runCapability(listCategories, {}),
    runCapability(getBudgetOverviewCap, { month: currentMonth }),
    runCapability(getNetWorth, {}),
    runCapability(listNetWorthSnapshots, {}),
    runCapability(listTransactions, { month: currentMonth, type: 'expense', limit: 5000 }),
    runCapability(listTransactions, { month: previousMonth, type: 'expense', limit: 5000 }),
    runCapability(listRecurringRules, {}),
  ])

  // Spending pace: running daily totals, this month up to today vs all of last month.
  const daysInMonth = new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate()
  const prevDays = new Date(prevDate.getFullYear(), prevDate.getMonth() + 1, 0).getDate()
  const pace = {
    daysInMonth,
    current: cumulativeByDay(monthExpenses, daysInMonth, now.getDate()),
    previous: cumulativeByDay(prevMonthExpenses, prevDays),
  }

  // Next 31 days of recurring bills and income: long enough that every monthly rule shows once.
  const rules = ruleRows.map((r) => ({ ...r.recurring_rules, category: r.categories }))
  const upcoming = upcomingOccurrences(rules, now, 31).slice(0, 6).map((o) => ({
    id: `${o.rule.id}-${o.date}`,
    date: o.date,
    inDays: o.inDays,
    type: o.rule.type,
    amount: o.rule.amount,
    description: o.rule.description,
    category: o.rule.category ? { name: o.rule.category.name, color: o.rule.category.color, icon: o.rule.category.icon } : null,
  }))

  const budgetItems: BudgetOverviewItem[] = budgetRows.map((r) => ({
    categoryId: r.category_id,
    categoryName: r.category_name,
    categoryColor: r.category_color,
    budget: r.budget ?? null,
    spent: Number(r.spent) || 0,
  }))

  // Budgets heading over by month end (recurring spend fixed, variable extrapolated).
  const restOfMonth = upcomingOccurrences(rules, now, daysInMonth - now.getDate())
  const budgetPace = budgetPaceAlerts({
    items: budgetItems,
    expenses: monthExpenses,
    upcomingRecurring: restOfMonth
      .filter((o) => o.rule.type === 'expense')
      .map((o) => ({ categoryId: o.rule.categoryId, amount: o.rule.amount })),
    day: now.getDate(),
    daysInMonth,
  }).slice(0, 2)

  const allMonthlyData = [...prevYearMonthly, ...monthly]
  const currentMonthData = allMonthlyData.find((m) => m.month === currentMonth)
  const previousMonthData = allMonthlyData.find((m) => m.month === previousMonth)

  return {
    currentMonth: {
      income: currentMonthData?.income ?? 0,
      expenses: currentMonthData?.expenses ?? 0,
      balance: currentMonthData?.balance ?? 0,
    },
    previousMonth: {
      income: previousMonthData?.income ?? 0,
      expenses: previousMonthData?.expenses ?? 0,
      balance: previousMonthData?.balance ?? 0,
    },
    monthlyData: allMonthlyData as MonthlySummary[],
    recentTransactions,
    categories,
    budgetItems,
    budgetPace,
    pace,
    upcoming,
    netWorth: {
      has: netWorth.accounts.some((a) => a.isActive),
      netWorth: netWorth.netWorth,
      totalAssets: netWorth.totalAssets,
      totalLiabilities: netWorth.totalLiabilities,
      delta: latestNetWorthDelta(nwSnapshots),
      // Oldest → newest, last 12 snapshots (sparkline).
      trend: nwSnapshots.slice(0, 12).map((s) => s.netWorth).reverse(),
    },
  }
}))

// --- Route ---

export const Route = createFileRoute('/')({
  loader: () => getDashboardData(),
  component: DashboardPage,
  pendingComponent: DashboardSkeleton,
  errorComponent: ({ error }) => <RouteError error={error as Error} />,
})

function DashboardSkeleton() {
  return (
    <div className="space-y-6">
      <div>
        <Skeleton className="h-8 w-40" />
        <Skeleton className="mt-2 h-4 w-64" />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Skeleton className="h-32" />
        <Skeleton className="h-32" />
        <Skeleton className="h-32" />
      </div>
      <div className="grid gap-6 lg:grid-cols-2">
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
      </div>
    </div>
  )
}

// --- Page Component ---

interface DashboardData {
  currentMonth: { income: number; expenses: number; balance: number }
  previousMonth: { income: number; expenses: number; balance: number }
  monthlyData: MonthlySummary[]
  recentTransactions: Transaction[]
  categories: Category[]
  budgetItems: BudgetOverviewItem[]
  budgetPace: BudgetPaceAlert[]
  pace: PaceData
  upcoming: UpcomingItem[]
  netWorth: {
    has: boolean
    netWorth: number
    totalAssets: number
    totalLiabilities: number
    delta: number | null
    trend: number[]
  }
}

function DashboardPage() {
  const data = Route.useLoaderData() as DashboardData
  const { t, locale } = useTranslation()
  // Dateline, as on a front page: "Sunday 13 December".
  const dateline = new Date().toLocaleDateString(locale === 'fr' ? 'fr-FR' : 'en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
  const hasBudgets = data.budgetItems.some((i) => i.budget != null)

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader
        title={t('dashboard.title')}
        subtitle={<span className="inline-block first-letter:uppercase">{dateline}</span>}
        actions={
          <>
          <PrivacyToggle className="md:hidden" />
          <Button asChild className={headerActionClass}>
            <Link to="/transactions/new">
              <Plus className="h-4 w-4" />
              <span className="max-sm:sr-only">{t('transactions.add')}</span>
            </Link>
          </Button>
          </>
        }
      />

      <div className="grid gap-5 lg:grid-cols-5 lg:gap-6">
        <div className={data.netWorth.has ? 'lg:col-span-3' : 'lg:col-span-5'}>
          <HeroSummary current={data.currentMonth} previous={data.previousMonth} />
        </div>
        {data.netWorth.has && (
          <div className="lg:col-span-2">
            <NetWorthSummary
              netWorth={data.netWorth.netWorth}
              totalAssets={data.netWorth.totalAssets}
              totalLiabilities={data.netWorth.totalLiabilities}
              delta={data.netWorth.delta}
              trend={data.netWorth.trend}
            />
          </div>
        )}
      </div>

      {data.recentTransactions.length === 0 ? (
        /* First-run: teach the next action instead of three empty panels. */
        <Card className="flex flex-col items-center gap-4 py-12 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-income-subtle text-income">
            <Plus className="h-6 w-6" />
          </span>
          <div className="max-w-md">
            <h2 className="text-title-3">{t('dashboard.onboarding.title')}</h2>
            <p className="mt-1 text-sm text-muted-foreground text-balance">
              {t('dashboard.onboarding.subtitle')}
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-2">
            <Button asChild>
              <Link to="/transactions/new">
                <Plus className="h-4 w-4" />
                {t('transactions.add')}
              </Link>
            </Button>
            <Button asChild variant="outline">
              <Link to="/import">
                <Upload className="h-4 w-4" />
                {t('import.title')}
              </Link>
            </Button>
          </div>
        </Card>
      ) : (
        <div className="grid gap-5 lg:grid-cols-5 lg:gap-6">
          <div className="space-y-5 lg:col-span-3 lg:space-y-6">
            <SpendingPace data={data.pace} />
            <CashFlowCard data={data.monthlyData} />
            {hasBudgets && <BudgetSummary items={data.budgetItems} paceAlerts={data.budgetPace} />}
          </div>
          <div className="space-y-5 lg:col-span-2 lg:space-y-6">
            <UpcomingBills items={data.upcoming} />
            <RecentTransactions transactions={data.recentTransactions} />
          </div>
        </div>
      )}
    </div>
  )
}
