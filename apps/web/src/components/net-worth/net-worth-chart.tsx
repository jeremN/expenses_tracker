import type { NetWorthSnapshot } from '@tracker/shared'
import { LineChart } from '~/components/charts/line-chart'
import { useTranslation } from '~/i18n'

interface NetWorthChartProps {
  snapshots: NetWorthSnapshot[]
}

/** Net worth over time. Values can be negative, so the axis fits the data, not zero. */
export function NetWorthChart({ snapshots }: NetWorthChartProps) {
  const { t } = useTranslation()

  if (snapshots.length < 2) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed p-10 text-center">
        <p className="font-medium text-muted-foreground">{t('netWorth.chart.notEnough.title')}</p>
        <p className="mt-1 text-sm text-muted-foreground">{t('netWorth.chart.notEnough.subtitle')}</p>
      </div>
    )
  }

  return (
    <div className="rounded-2xl bg-card p-4 sm:p-6">
      <LineChart
        label={t('netWorth.title')}
        points={snapshots.map((s) => ({ date: s.date, value: s.netWorth }))}
      />
    </div>
  )
}
