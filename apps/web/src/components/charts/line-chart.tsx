import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { useFormat } from '~/lib/format'
import { useTranslation } from '~/i18n'
import { cn } from '~/lib/utils'
import { ChartTable } from './column-chart'

export interface LinePoint {
  /** 'YYYY-MM-DD' */
  date: string
  value: number
}

interface LineChartProps {
  points: LinePoint[]
  /** Series name, used in the tooltip, table and accessible label. */
  label: string
  height?: number
  /** Set false when an adjacent list already serves as the table view. */
  showTable?: boolean
  className?: string
}

const TAGS = { en: 'en-US', fr: 'fr-FR' } as const

/**
 * Single-series trend line, responsive at any width.
 *
 * Geometry (line, area wash, gridlines) is an SVG stretched to the box with
 * non-scaling 2px/1px strokes; every piece of text (ticks, dates, tooltip) and
 * the end/active dots are HTML positioned in %, so they stay legible on a
 * phone instead of shrinking with a fixed viewBox. A solid hairline crosshair
 * snaps to the nearest point (pointer, touch, or ←/→ keys); the table view
 * keeps every value reachable without hovering.
 */
export function LineChart({ points, label, height = 200, showTable = true, className }: LineChartProps) {
  const { t, locale } = useTranslation()
  const { formatMoney, formatMoneyCompact } = useFormat()
  const id = useId()
  const plotRef = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState<number | null>(null)

  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date))
  if (sorted.length < 2) return null

  const values = sorted.map((p) => p.value)
  let min = Math.min(...values)
  let max = Math.max(...values)
  const pad = (max - min) * 0.12 || Math.abs(max) * 0.05 || 1
  min -= pad
  max += pad
  const span = max - min

  const x = (i: number) => (i / (sorted.length - 1)) * 100
  const y = (v: number) => 100 - ((v - min) / span) * 100
  const ticks = [0, 1, 2, 3].map((k) => min + (span * k) / 3)

  const d = sorted.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(3)},${y(p.value).toFixed(3)}`).join(' ')
  const fmtDate = (iso: string, style: 'short' | 'long') => {
    const [yy, mm, dd] = iso.split('-').map(Number)
    return new Date(yy, mm - 1, dd).toLocaleDateString(TAGS[locale], style === 'short' ? { month: 'short', day: 'numeric' } : { dateStyle: 'medium' })
  }
  const xLabelIdx = sorted.length <= 4 ? sorted.map((_, i) => i) : [0, Math.round((sorted.length - 1) / 2), sorted.length - 1]

  function nearest(e: PointerEvent<HTMLDivElement>) {
    const r = plotRef.current?.getBoundingClientRect()
    if (!r) return
    const ratio = Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1)
    setActive(Math.round(ratio * (sorted.length - 1)))
  }
  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const cur = active ?? sorted.length - 1
    setActive(Math.min(Math.max(cur + (e.key === 'ArrowRight' ? 1 : -1), 0), sorted.length - 1))
  }

  const shown = active ?? sorted.length - 1
  const first = sorted[0].value
  const last = sorted[sorted.length - 1].value

  return (
    <div className={cn('w-full', className)}>
      <div className="relative pr-12" style={{ height }}>
        {/* Trailing y ticks (HIG: keeps the leading edge clean) */}
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          {ticks.map((v) => (
            <span
              key={v}
              className="absolute right-0 -translate-y-1/2 text-[0.6875rem] tabular-nums text-muted-foreground"
              style={{ top: `${y(v)}%` }}
            >
              {formatMoneyCompact(Math.round(v))}
            </span>
          ))}
        </div>

        <div
          ref={plotRef}
          tabIndex={0}
          role="img"
          aria-label={`${label}: ${fmtDate(sorted[0].date, 'long')} ${formatMoney(first)} → ${fmtDate(sorted[sorted.length - 1].date, 'long')} ${formatMoney(last)}`}
          aria-describedby={`${id}-readout`}
          className="relative h-full touch-pan-y rounded-md outline-none focus-visible:ring-2 focus-visible:ring-ring"
          onPointerMove={nearest}
          onPointerDown={nearest}
          onPointerLeave={() => setActive(null)}
          onKeyDown={onKey}
          onBlur={() => setActive(null)}
        >
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 h-full w-full overflow-visible" aria-hidden>
            {ticks.map((v) => (
              <line key={v} x1="0" x2="100" y1={y(v)} y2={y(v)} stroke="var(--grid)" strokeWidth="1" vectorEffect="non-scaling-stroke" />
            ))}
            <path d={`${d} L100,100 L0,100 Z`} fill="var(--series-1)" opacity="0.1" />
            <path
              d={d}
              fill="none"
              stroke="var(--series-1)"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
              vectorEffect="non-scaling-stroke"
            />
            {active !== null && (
              <line
                x1={x(active)}
                x2={x(active)}
                y1="0"
                y2="100"
                stroke="var(--muted-foreground)"
                strokeWidth="1"
                vectorEffect="non-scaling-stroke"
                opacity="0.6"
              />
            )}
          </svg>

          {/* Active / end marker with a 2px surface ring */}
          <span
            aria-hidden
            data-mark
            className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card transition-[left,top] duration-75"
            style={{ left: `${x(shown)}%`, top: `${y(sorted[shown].value)}%`, backgroundColor: 'var(--series-1)' }}
          />

          {active !== null && (
            <div
              className={cn(
                'pointer-events-none absolute -top-2 z-20 min-w-32 -translate-y-full rounded-xl border bg-popover px-3 py-2 shadow-raised',
                x(active) < 25 ? '' : x(active) > 75 ? '-translate-x-full' : '-translate-x-1/2',
              )}
              style={{ left: `${x(active)}%` }}
            >
              <p className="text-caption text-muted-foreground">{fmtDate(sorted[active].date, 'long')}</p>
              <p className="text-sm font-semibold tabular-nums">{formatMoney(sorted[active].value)}</p>
            </div>
          )}
        </div>
      </div>

      <div className="relative mt-1.5 h-4 pr-12" aria-hidden>
        <div className="relative h-full">
          {xLabelIdx.map((i) => (
            <span
              key={i}
              className={cn(
                'absolute text-[0.6875rem] whitespace-nowrap text-muted-foreground',
                i === 0 ? '' : i === sorted.length - 1 ? '-translate-x-full' : '-translate-x-1/2',
              )}
              style={{ left: `${x(i)}%` }}
            >
              {fmtDate(sorted[i].date, 'short')}
            </span>
          ))}
        </div>
      </div>

      <p id={`${id}-readout`} className="sr-only" aria-live="polite">
        {active !== null ? `${fmtDate(sorted[active].date, 'long')}: ${formatMoney(sorted[active].value)}` : ''}
      </p>

      {showTable && (
        <ChartTable
          caption={t('chart.table')}
          columns={[label]}
          rows={[...sorted].reverse().map((p, i) => ({ key: `${p.date}-${i}`, label: fmtDate(p.date, 'long'), values: [formatMoney(p.value)] }))}
        />
      )}
    </div>
  )
}
