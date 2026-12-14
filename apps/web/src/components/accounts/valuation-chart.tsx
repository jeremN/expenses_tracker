import type { AccountValuationEntry } from '@tracker/shared'
import { LineChart } from '~/components/charts/line-chart'
import { toValuationSeries } from '~/lib/net-worth.helpers'
import { useTranslation } from '~/i18n'

interface ValuationChartProps {
  valuations: AccountValuationEntry[]
}

/**
 * Balance over time for one account. Renders nothing below 2 points (a line
 * needs two) — the caller shows the plain history list in that case.
 */
export function ValuationChart({ valuations }: ValuationChartProps) {
  const { t } = useTranslation()
  const series = toValuationSeries(valuations)
  if (series.length < 2) return null
  return (
    <div data-testid="valuation-chart">
      {/* The balance list beside the chart is its table view. */}
      <LineChart label={t('accounts.history.title')} points={series} height={160} showTable={false} />
    </div>
  )
}
