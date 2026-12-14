import { useState } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { Schema } from 'effect'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { Button } from '~/components/ui/button'
import { Card } from '~/components/ui/card'
import { cn } from '~/lib/utils'
import {
  MonthlyTrendChart,
  type MonthlySummaryRow,
} from '~/components/stats/monthly-trend-chart'
import {
  CategoryBreakdownChart,
  type CategoryBreakdownRow,
} from '~/components/stats/category-breakdown-chart'
import { Skeleton } from '~/components/ui/skeleton'
import { RouteError } from '~/components/route-error'
import { useTranslation } from '~/i18n'
import { withServerFn } from '~/server/logger'
import { runCapability, getMonthlySummaryCap, getCategoryBreakdownCap } from '~/server/capabilities'
import { sv } from '~/server/schema-validator'
import { PageHeader } from '~/components/layout/page-header'

// --- Server Functions ---

const getMonthlyStats = createServerFn({ method: 'GET' })
  .validator(sv(Schema.Struct({ year: Schema.String.check(Schema.isPattern(/^\d{4}$/)) })))
  .handler(withServerFn('server-fn:getMonthlyStats', ({ data }) => runCapability(getMonthlySummaryCap, data)))

const getCategoryStats = createServerFn({ method: 'GET' })
  .validator(sv(Schema.Struct({ month: Schema.String.check(Schema.isPattern(/^\d{4}-\d{2}$/)) })))
  .handler(withServerFn('server-fn:getCategoryStats', ({ data }) => runCapability(getCategoryBreakdownCap, data)))

// --- Helpers ---

function getCurrentYear(): number {
  return new Date().getFullYear()
}

function getCurrentMonth(): string {
  const now = new Date()
  const y = now.getFullYear()
  const m = String(now.getMonth() + 1).padStart(2, '0')
  return `${y}-${m}`
}

// --- Route ---

export const Route = createFileRoute('/stats')({
  loader: async () => {
    const year = String(getCurrentYear())
    const month = getCurrentMonth()

    const [monthlyData, categoryData] = await Promise.all([
      getMonthlyStats({ data: { year } }),
      getCategoryStats({ data: { month } }),
    ])

    return { monthlyData, categoryData, year, month }
  },
  component: StatsPage,
  pendingComponent: StatsSkeleton,
  errorComponent: ({ error }) => <RouteError error={error as Error} />,
})

function StatsSkeleton() {
  return (
    <div className="space-y-6">
      <div>
        <Skeleton className="h-8 w-20" />
        <Skeleton className="mt-2 h-4 w-64" />
      </div>
      <Skeleton className="h-80" />
      <Skeleton className="h-80" />
    </div>
  )
}

// --- Page Component ---

function StatsPage() {
  const { t } = useTranslation()
  const loaderData = Route.useLoaderData()

  const [year, setYear] = useState(Number(loaderData.year))
  const [selectedMonth, setSelectedMonth] = useState(loaderData.month)
  const [monthlyData, setMonthlyData] = useState<MonthlySummaryRow[]>(
    loaderData.monthlyData,
  )
  const [categoryData, setCategoryData] = useState<CategoryBreakdownRow[]>(
    loaderData.categoryData,
  )
  const [isLoadingMonthly, setIsLoadingMonthly] = useState(false)
  const [isLoadingCategory, setIsLoadingCategory] = useState(false)

  async function changeYear(newYear: number) {
    setYear(newYear)
    setIsLoadingMonthly(true)
    try {
      const data = await getMonthlyStats({ data: { year: String(newYear) } })
      setMonthlyData(data)
    } catch (error) {
      console.error('Failed to fetch monthly stats:', error)
    } finally {
      setIsLoadingMonthly(false)
    }
  }

  async function changeMonth(newMonth: string) {
    setSelectedMonth(newMonth)
    setIsLoadingCategory(true)
    try {
      const data = await getCategoryStats({ data: { month: newMonth } })
      setCategoryData(data)
    } catch (error) {
      console.error('Failed to fetch category stats:', error)
    } finally {
      setIsLoadingCategory(false)
    }
  }

  function shiftMonth(delta: number) {
    const [y, m] = selectedMonth.split('-').map(Number)
    const d = new Date(y, m - 1 + delta, 1)
    changeMonth(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
  }

  const [monthYear, monthNum] = selectedMonth.split('-')

  return (
    <div className="space-y-5 sm:space-y-6">
      <PageHeader title={t('stats.title')} subtitle={t('stats.subtitle')} />

      <Card className="pt-3 pb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-headline">{t('stats.monthlyTrends')}</h2>
          <PeriodStepper
            label={String(year)}
            onPrev={() => changeYear(year - 1)}
            onNext={() => changeYear(year + 1)}
            disabled={isLoadingMonthly}
          />
        </div>
        {/* Refetch keeps the frame: previous render dims, no skeleton flash. */}
        <div className={cn('mt-2 transition-opacity', isLoadingMonthly && 'opacity-50')} aria-busy={isLoadingMonthly}>
          <MonthlyTrendChart data={monthlyData} year={year} />
        </div>
      </Card>

      <Card className="pt-3 pb-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-headline">{t('stats.categoryBreakdown')}</h2>
          <PeriodStepper
            label={`${t(`common.month.full.${monthNum}`)} ${monthYear}`}
            onPrev={() => shiftMonth(-1)}
            onNext={() => shiftMonth(1)}
            disabled={isLoadingCategory}
          />
        </div>
        <div className={cn('mt-2 transition-opacity', isLoadingCategory && 'opacity-50')} aria-busy={isLoadingCategory}>
          <CategoryBreakdownChart data={categoryData} />
        </div>
      </Card>
    </div>
  )
}

/** Compact ‹ period › control in a pill; arrows are 44pt targets on phones. */
function PeriodStepper({
  label,
  onPrev,
  onNext,
  disabled,
}: {
  label: string
  onPrev: () => void
  onNext: () => void
  disabled?: boolean
}) {
  const { t } = useTranslation()
  return (
    <div className="flex shrink-0 items-center rounded-full bg-muted">
      <Button variant="ghost" size="icon" className="rounded-full text-foreground" onClick={onPrev} disabled={disabled} aria-label={t('stats.previousPeriod')}>
        <ChevronLeft className="h-4 w-4" />
      </Button>
      <span className="min-w-12 text-center text-sm font-semibold capitalize tabular-nums" aria-live="polite">
        {label}
      </span>
      <Button variant="ghost" size="icon" className="rounded-full text-foreground" onClick={onNext} disabled={disabled} aria-label={t('stats.nextPeriod')}>
        <ChevronRight className="h-4 w-4" />
      </Button>
    </div>
  )
}
