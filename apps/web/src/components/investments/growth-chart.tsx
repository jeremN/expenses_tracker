import type { InvestmentSnapshot } from '@tracker/shared'
import { LineChart } from '~/components/charts/line-chart'
import { useTranslation } from '~/i18n'

interface GrowthChartProps {
  snapshots: InvestmentSnapshot[]
}

/** Portfolio value over time (same chart style as net worth: HIG chart consistency). */
export function GrowthChart({ snapshots }: GrowthChartProps) {
  const { t } = useTranslation()

  if (snapshots.length < 2) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed p-10 text-center">
        <p className="font-medium text-muted-foreground">{t('investments.chart.notEnough.title')}</p>
        <p className="mt-1 text-sm text-muted-foreground">{t('investments.chart.notEnough.subtitle')}</p>
      </div>
    )
  }

  return (
    <div className="rounded-2xl bg-card p-4 sm:p-6">
      <LineChart
        label={t('investments.summary.currentValue')}
        points={snapshots.map((s) => ({ date: s.date, value: s.totalValue }))}
      />
    </div>
  )
}
