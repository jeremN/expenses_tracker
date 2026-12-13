import { useState } from 'react'
import { ChartTable } from '~/components/charts/column-chart'
import { useFormat } from '~/lib/format'
import { useTranslation } from '~/i18n'
import { cn } from '~/lib/utils'

export type CategoryBreakdownRow = {
  category_id: number | null
  category_name: string | null
  category_color: string | null
  total: number
}

/**
 * Ranked bars for spending by category. Categories are nominal, so every bar
 * wears one series color (slot 1) — identity comes from the label and the
 * category's own dot beside it, never from bar hue. Bars are thin with a 4px
 * rounded data-end and square baseline; the amount is the one number at the
 * end; the share lives in the tooltip/aria label and the table view.
 */
export function CategoryBreakdownChart({ data }: { data: CategoryBreakdownRow[] }) {
  const { t } = useTranslation()
  const { formatMoney } = useFormat()
  const [active, setActive] = useState<number | null>(null)

  if (data.length === 0) {
    return <p className="py-12 text-center text-sm text-muted-foreground">{t('stats.category.noData')}</p>
  }

  const rows = [...data].sort((a, b) => b.total - a.total)
  const grandTotal = rows.reduce((sum, row) => sum + row.total, 0)
  const max = Math.max(rows[0]?.total ?? 1, 1)
  const name = (r: CategoryBreakdownRow) => r.category_name ?? t('stats.uncategorized')
  const share = (r: CategoryBreakdownRow) => (grandTotal > 0 ? Math.round((r.total / grandTotal) * 100) : 0)

  return (
    <div>
      <p className="text-sm text-muted-foreground">
        {t('stats.category.headline', { name: name(rows[0]), pct: share(rows[0]) })}
      </p>

      <ul className="mt-4 space-y-3" onPointerLeave={() => setActive(null)}>
        {rows.map((row, i) => {
          const pct = share(row)
          return (
            <li key={row.category_id ?? 'uncategorized'}>
              <button
                type="button"
                className="group relative block w-full rounded-lg text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label={`${name(row)}: ${formatMoney(row.total)}, ${pct}%`}
                onPointerEnter={() => setActive(i)}
                onPointerDown={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
              >
                <span className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex min-w-0 items-center gap-2">
                    <span
                      aria-hidden
                      className="h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: row.category_color ?? 'var(--muted-foreground)' }}
                    />
                    <span className="truncate font-medium">{name(row)}</span>
                    {active === i && (
                      <span className="shrink-0 text-caption tabular-nums text-muted-foreground">{pct}%</span>
                    )}
                  </span>
                  <span className="shrink-0 font-semibold tabular-nums">{formatMoney(row.total)}</span>
                </span>
                <span className="mt-1.5 block h-2.5 w-full">
                  <span
                    data-mark
                    className={cn(
                      'block h-full rounded-r-[4px] transition-[width,filter] duration-500 ease-out',
                      active === i && 'brightness-110',
                    )}
                    style={{
                      width: `${Math.max((row.total / max) * 100, 1)}%`,
                      backgroundColor: 'var(--series-1)',
                    }}
                  />
                </span>
              </button>
            </li>
          )
        })}
      </ul>

      <div className="mt-4 flex items-center justify-between border-t border-border pt-3 text-sm">
        <span className="font-medium text-muted-foreground">{t('stats.totalExpenses')}</span>
        <span className="font-semibold tabular-nums">{formatMoney(grandTotal)}</span>
      </div>

      <ChartTable
        caption={t('chart.table')}
        columns={[t('transactions.field.amount'), t('stats.category.share')]}
        rows={rows.map((r) => ({
          key: String(r.category_id ?? 'none'),
          label: name(r),
          values: [formatMoney(r.total), `${share(r)}%`],
        }))}
      />
    </div>
  )
}
