import { useId, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react'
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react'
import { useFormat } from '~/lib/format'
import { useTranslation } from '~/i18n'
import { cn } from '~/lib/utils'
import { niceTicks } from '~/components/charts/scale'
import { ChartTable } from '~/components/charts/column-chart'

export interface PaceData {
  daysInMonth: number
  /** Running spend through day i + 1 of this month, up to today. */
  current: number[]
  /** Running spend through day i + 1 of last month (whole month). */
  previous: number[]
}

/**
 * Copilot-style spending pace: this month's running spend (solid) against
 * last month's (dashed reference), on one money axis. The headline answers
 * "am I spending faster than last month?" before anyone reads the lines.
 */
export function SpendingPace({ data }: { data: PaceData }) {
  const { t } = useTranslation()
  const { formatMoney, formatMoneyCompact } = useFormat()
  const id = useId()
  const plotRef = useRef<HTMLDivElement>(null)
  const [active, setActive] = useState<number | null>(null)

  const { daysInMonth, current } = data
  const previous = data.previous.slice(0, daysInMonth)
  if (current.length === 0) return null

  const today = current.length // 1-based day of month
  const spent = current[today - 1]
  const hasBaseline = previous.length > 0 && previous[previous.length - 1] > 0
  const baselineAtToday = hasBaseline ? previous[Math.min(today, previous.length) - 1] : 0
  const diff = spent - baselineAtToday

  const ticks = niceTicks(Math.max(spent, ...previous, 1))
  const top = ticks[ticks.length - 1]
  const x = (i: number) => (daysInMonth > 1 ? (i / (daysInMonth - 1)) * 100 : 0)
  const y = (v: number) => 100 - (v / top) * 100
  const path = (vals: number[]) => vals.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(3)},${y(v).toFixed(3)}`).join(' ')

  function nearest(e: PointerEvent<HTMLDivElement>) {
    const r = plotRef.current?.getBoundingClientRect()
    if (!r) return
    const ratio = Math.min(Math.max((e.clientX - r.left) / r.width, 0), 1)
    setActive(Math.round(ratio * (daysInMonth - 1)))
  }
  function onKey(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    e.preventDefault()
    const cur = active ?? today - 1
    setActive(Math.min(Math.max(cur + (e.key === 'ArrowRight' ? 1 : -1), 0), daysInMonth - 1))
  }

  const ahead = diff > 0
  const flat = !hasBaseline || Math.abs(diff) < 100 // under €1: call it even
  const readout = (i: number) =>
    [
      t('dashboard.pace.day', { day: i + 1 }),
      i < current.length ? `${t('dashboard.pace.thisMonth')} ${formatMoney(current[i])}` : null,
      i < previous.length ? `${t('dashboard.pace.lastMonth')} ${formatMoney(previous[i])}` : null,
    ].filter(Boolean).join(' · ')

  return (
    <section className="section-rule pt-3 pb-5" aria-labelledby={`${id}-title`}>
      <h2 id={`${id}-title`} className="text-headline">{t('dashboard.pace.title')}</h2>
      <p className="font-figure mt-0.5 text-[2rem] leading-tight tracking-[-0.02em] proportional-nums">{formatMoney(spent)}</p>
      {flat ? (
        <p className="mt-0.5 flex items-center gap-1 text-footnote text-muted-foreground">
          <Minus className="h-3.5 w-3.5" aria-hidden />
          {hasBaseline ? t('dashboard.pace.even') : t('dashboard.pace.noBaseline')}
        </p>
      ) : (
        <p className={cn('mt-0.5 flex items-center gap-1 text-footnote font-medium', ahead ? 'text-expense' : 'text-income')}>
          {ahead ? <ArrowUpRight className="h-3.5 w-3.5" aria-hidden /> : <ArrowDownRight className="h-3.5 w-3.5" aria-hidden />}
          {t(ahead ? 'dashboard.pace.more' : 'dashboard.pace.less', { amount: formatMoney(Math.abs(diff)) })}
        </p>
      )}

      <div className="relative mt-8 pr-12" style={{ height: 170 }}>
        <div className="pointer-events-none absolute inset-0" aria-hidden>
          {ticks.map((v) => (
            <span key={v} className="absolute right-0 -translate-y-1/2 text-[0.6875rem] tabular-nums text-muted-foreground" style={{ top: `${y(v)}%` }}>
              {formatMoneyCompact(v)}
            </span>
          ))}
        </div>
        <div
          ref={plotRef}
          tabIndex={0}
          role="img"
          aria-label={`${t('dashboard.pace.title')}: ${readout(today - 1)}`}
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
              <line key={v} x1="0" x2="100" y1={y(v)} y2={y(v)} stroke={v === 0 ? 'var(--axis)' : 'var(--grid)'} strokeWidth="1" vectorEffect="non-scaling-stroke" />
            ))}
            {hasBaseline && (
              <path d={path(previous)} fill="none" stroke="var(--muted-foreground)" strokeWidth="2" strokeDasharray="4 4" strokeLinejoin="round" vectorEffect="non-scaling-stroke" opacity="0.7" />
            )}
            <path d={path(current)} fill="none" stroke="var(--series-1)" strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            {active !== null && (
              <line x1={x(active)} x2={x(active)} y1="0" y2="100" stroke="var(--muted-foreground)" strokeWidth="1" vectorEffect="non-scaling-stroke" opacity="0.6" />
            )}
          </svg>

          {/* Direct labels, as on a printed chart: each line is named where it
              ends, so no legend is needed. Line style (solid vs dashed) repeats
              the identity for anyone who can't tell the colors apart. */}
          <span
            aria-hidden
            className={cn(
              'pointer-events-none absolute -translate-y-[calc(100%+8px)] whitespace-nowrap text-caption font-semibold tabular-nums',
              x(today - 1) > 55 ? '-translate-x-full' : '',
            )}
            style={{ left: `${x(today - 1)}%`, top: `${y(spent)}%` }}
          >
            {t('dashboard.pace.today')} · {formatMoney(spent)}
          </span>
          {hasBaseline && x(today - 1) < 70 && (
            <span
              aria-hidden
              className="pointer-events-none absolute right-0 -translate-y-[calc(100%+6px)] whitespace-nowrap text-caption text-muted-foreground tabular-nums"
              style={{ top: `${y(previous[previous.length - 1])}%` }}
            >
              {t('dashboard.pace.lastMonth')} · {formatMoney(previous[previous.length - 1])}
            </span>
          )}

          {/* "Today" marker on the current line */}
          <span
            aria-hidden
            className="pointer-events-none absolute h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card"
            style={{ left: `${x(today - 1)}%`, top: `${y(spent)}%`, backgroundColor: 'var(--series-1)' }}
          />

          {active !== null && (
            <div
              className={cn(
                'pointer-events-none absolute -top-2 z-20 min-w-36 -translate-y-full rounded-xl bg-popover px-3 py-2 shadow-popover',
                x(active) < 25 ? '' : x(active) > 75 ? '-translate-x-full' : '-translate-x-1/2',
              )}
              style={{ left: `${x(active)}%` }}
            >
              <p className="text-caption text-muted-foreground">{t('dashboard.pace.day', { day: active + 1 })}</p>
              {active < current.length && (
                <p className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-[var(--series-1)]" />{t('dashboard.pace.thisMonth')}</span>
                  <span className="font-semibold tabular-nums">{formatMoney(current[active])}</span>
                </p>
              )}
              {hasBaseline && active < previous.length && (
                <p className="flex items-center justify-between gap-3 text-sm">
                  <span className="flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-muted-foreground" />{t('dashboard.pace.lastMonth')}</span>
                  <span className="font-semibold tabular-nums">{formatMoney(previous[active])}</span>
                </p>
              )}
            </div>
          )}
        </div>
      </div>
      <div className="relative mt-1.5 h-4 pr-12 text-[0.6875rem] text-muted-foreground" aria-hidden>
        <span className="absolute left-0">1</span>
        <span className="absolute -translate-x-1/2" style={{ left: `calc((100% - 3rem) * ${x(14) / 100})` }}>15</span>
        <span className="absolute -translate-x-full" style={{ left: 'calc(100% - 3rem)' }}>{daysInMonth}</span>
      </div>

      <p id={`${id}-readout`} className="sr-only" aria-live="polite">{active !== null ? readout(active) : ''}</p>

      <ChartTable
        caption={t('chart.table')}
        columns={hasBaseline ? [t('dashboard.pace.thisMonth'), t('dashboard.pace.lastMonth')] : [t('dashboard.pace.thisMonth')]}
        rows={Array.from({ length: daysInMonth }, (_, i) => ({
          key: String(i),
          label: t('dashboard.pace.day', { day: i + 1 }),
          values: [i < current.length ? formatMoney(current[i]) : '—', ...(hasBaseline ? [i < previous.length ? formatMoney(previous[i]) : '—'] : [])],
        }))}
      />
    </section>
  )
}
