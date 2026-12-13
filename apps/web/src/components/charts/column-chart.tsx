import { ChevronDown } from 'lucide-react'
import { useId, useState, type KeyboardEvent } from 'react'
import { cn } from '~/lib/utils'
import { useTranslation } from '~/i18n'
import { niceTicks } from './scale'

export interface ChartSeries {
  key: string
  label: string
  /** CSS color for the mark, e.g. `var(--series-1)`. Text never wears it. */
  color: string
}

export interface ColumnDatum {
  key: string
  /** Short axis label (e.g. "Dec"). */
  label: string
  /** Full label for tooltip / table / screen readers (e.g. "December 2026"). */
  fullLabel: string
  values: Record<string, number>
}

interface ColumnChartProps {
  series: ChartSeries[]
  data: ColumnDatum[]
  formatValue: (v: number) => string
  formatTick: (v: number) => string
  /** Plot height in px (axis band is added on top of this — never clipped). */
  height?: number
  /** Index highlighted by default (e.g. the current month). */
  defaultIndex?: number
  className?: string
}

/**
 * Grouped column chart (HTML/CSS, responsive without measuring).
 *
 * Dataviz rules applied: thin columns (<= 24px) with 4px rounded data-ends
 * square at the baseline, a 2px gap between neighbours, hairline solid grid,
 * y-ticks on the trailing edge (HIG: keeps the leading edge aligned), legend
 * for >= 2 series, one tooltip listing every series for the hovered/tapped
 * column, keyboard focus = hover, and a table view so no value is gated.
 */
export function ColumnChart({
  series,
  data,
  formatValue,
  formatTick,
  height = 176,
  defaultIndex,
  className,
}: ColumnChartProps) {
  const { t } = useTranslation()
  const id = useId()
  const [active, setActive] = useState<number | null>(null)
  const shown = active ?? defaultIndex ?? null

  const max = Math.max(1, ...data.flatMap((d) => series.map((s) => d.values[s.key] ?? 0)))
  const ticks = niceTicks(max, 3)
  const top = ticks[ticks.length - 1]

  function onKey(e: KeyboardEvent<HTMLButtonElement>, i: number) {
    const next = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : null
    if (next === null || next < 0 || next >= data.length) return
    e.preventDefault()
    document.getElementById(`${id}-col-${next}`)?.focus()
  }

  return (
    <div className={cn('w-full', className)}>
      {series.length > 1 && <Legend series={series} />}

      <div className="relative mt-3 pr-11" style={{ height }} onPointerLeave={() => setActive(null)}>
        {/* Grid + trailing tick labels */}
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          {ticks.map((v) => (
            <div
              key={v}
              className={cn('absolute right-0 left-0 flex items-center', v === 0 ? 'border-t border-axis' : 'border-t border-grid')}
              style={{ bottom: `${(v / top) * 100}%` }}
            >
              <span className="absolute right-0 -translate-y-1/2 bg-card pl-1.5 text-[0.6875rem] tabular-nums text-muted-foreground">
                {formatTick(v)}
              </span>
            </div>
          ))}
        </div>

        {/* Columns */}
        <div className="absolute inset-0 right-11 flex items-stretch" role="list" aria-label={series.map((s) => s.label).join(', ')}>
          {data.map((d, i) => {
            const isShown = shown === i
            return (
              <div key={d.key} role="listitem" className="relative flex flex-1 justify-center">
                <button
                  id={`${id}-col-${i}`}
                  type="button"
                  className={cn(
                    'group relative flex h-full w-full items-end justify-center gap-[2px] rounded-md outline-none transition-colors',
                    isShown && active !== null && 'bg-accent/60',
                    'focus-visible:ring-2 focus-visible:ring-ring',
                  )}
                  aria-label={`${d.fullLabel}: ${series.map((s) => `${s.label} ${formatValue(d.values[s.key] ?? 0)}`).join(', ')}`}
                  onPointerEnter={() => setActive(i)}
                  onPointerDown={() => setActive(i)}
                  onFocus={() => setActive(i)}
                  onBlur={() => setActive(null)}
                  onKeyDown={(e) => onKey(e, i)}
                >
                  {series.map((s, si) => {
                    const v = d.values[s.key] ?? 0
                    const pct = v > 0 ? Math.max((v / top) * 100, 1.5) : 0
                    return (
                      <span
                        key={s.key}
                        data-mark
                        className="block w-full max-w-6 origin-bottom rounded-t-[4px] motion-safe:animate-[bar-rise_550ms_var(--ease-out-expo)_both]"
                        style={{
                          height: `${pct}%`,
                          backgroundColor: s.color,
                          animationDelay: `${i * 50 + si * 25}ms`,
                        }}
                      />
                    )
                  })}
                </button>
              </div>
            )
          })}
        </div>

        {active !== null && data[active] && (
          <Tooltip
            index={active}
            count={data.length}
            title={data[active].fullLabel}
            rows={series.map((s) => ({ label: s.label, color: s.color, value: formatValue(data[active].values[s.key] ?? 0) }))}
          />
        )}
      </div>

      {/* X axis */}
      <div className="mt-1.5 flex pr-11" aria-hidden>
        {data.map((d, i) => (
          <span
            key={d.key}
            className={cn(
              'flex-1 truncate text-center text-[0.6875rem] capitalize',
              shown === i ? 'font-semibold text-foreground' : 'text-muted-foreground',
            )}
          >
            {d.label}
          </span>
        ))}
      </div>

      <ChartTable
        caption={t('chart.table')}
        columns={series.map((s) => s.label)}
        rows={data.map((d) => ({ key: d.key, label: d.fullLabel, values: series.map((s) => formatValue(d.values[s.key] ?? 0)) }))}
      />
    </div>
  )
}

export function Legend({ series, shape = 'rect' }: { series: ChartSeries[]; shape?: 'rect' | 'line' }) {
  return (
    <ul className="flex flex-wrap items-center gap-x-4 gap-y-1">
      {series.map((s) => (
        <li key={s.key} className="inline-flex items-center gap-1.5 text-footnote text-muted-foreground">
          <span
            aria-hidden
            className={shape === 'rect' ? 'h-2.5 w-2.5 rounded-[3px]' : 'h-0.5 w-3 rounded-full'}
            style={{ backgroundColor: s.color }}
          />
          {s.label}
        </li>
      ))}
    </ul>
  )
}

/** Tooltip: values lead (strong), labels follow; line keys, not boxes. */
function Tooltip({
  index,
  count,
  title,
  rows,
}: {
  index: number
  count: number
  title: string
  rows: { label: string; color: string; value: string }[]
}) {
  const center = ((index + 0.5) / count) * 100
  // Keep the tooltip inside the plot near the edges.
  const align = center < 25 ? 'left' : center > 75 ? 'right' : 'center'
  return (
    <div
      role="status"
      className={cn(
        'pointer-events-none absolute -top-2 z-20 min-w-36 -translate-y-full rounded-xl bg-popover px-3 py-2 shadow-popover',
        align === 'center' && '-translate-x-1/2',
        align === 'right' && '-translate-x-full',
      )}
      style={{ left: `calc((100% - 2.75rem) * ${center / 100})` }}
    >
      <p className="text-caption capitalize text-muted-foreground">{title}</p>
      <ul className="mt-1 space-y-0.5">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center gap-2 text-sm">
            <span aria-hidden className="h-0.5 w-3 rounded-full" style={{ backgroundColor: r.color }} />
            <span className="font-semibold tabular-nums">{r.value}</span>
            <span className="text-muted-foreground">{r.label}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** Accessible table twin of a chart, collapsed by default. */
export function ChartTable({
  caption,
  columns,
  rows,
}: {
  caption: string
  columns: string[]
  rows: { key: string; label: string; values: string[] }[]
}) {
  return (
    <details className="group mt-3">
      <summary className="inline-flex min-h-8 cursor-pointer list-none items-center text-footnote font-medium text-primary [&::-webkit-details-marker]:hidden">
        {caption}
        <ChevronDown className="ml-1 h-3.5 w-3.5 transition-transform duration-200 ease-out group-open:rotate-180" aria-hidden />
      </summary>
      <div className="mt-2 overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-footnote text-muted-foreground">
              <th className="py-1.5 pr-3 font-medium" scope="col" />
              {columns.map((c) => (
                <th key={c} scope="col" className="py-1.5 pl-3 text-right font-medium">
                  {c}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.key} className="border-t border-border">
                <th scope="row" className="py-1.5 pr-3 text-left font-normal capitalize">
                  {r.label}
                </th>
                {r.values.map((v, i) => (
                  <td key={i} className="py-1.5 pl-3 text-right tabular-nums">
                    {v}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </details>
  )
}
