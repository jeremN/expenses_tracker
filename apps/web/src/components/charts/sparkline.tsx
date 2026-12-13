import { cn } from '~/lib/utils'

interface SparklineProps {
  values: number[]
  /** Accessible summary, e.g. "Net worth trend over 12 snapshots, up 4%". */
  label: string
  className?: string
}

/**
 * Trend sparkline for stat tiles: the series in the de-emphasis ink, the
 * current point in the accent with a surface ring. No axes — the tile's
 * number and delta carry the values.
 */
export function Sparkline({ values, label, className }: SparklineProps) {
  if (values.length < 2) return null
  const min = Math.min(...values)
  const max = Math.max(...values)
  const span = max - min || 1
  const pts = values.map((v, i) => [(i / (values.length - 1)) * 100, 28 - ((v - min) / span) * 24])
  const d = pts.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)},${y.toFixed(2)}`).join(' ')
  const [lx, ly] = pts[pts.length - 1]

  return (
    <div className={cn('relative h-8 w-full', className)} role="img" aria-label={label}>
      <svg viewBox="0 0 100 32" preserveAspectRatio="none" className="h-full w-full overflow-visible" aria-hidden>
        <path d={`${d} L100,32 L0,32 Z`} fill="var(--series-1)" opacity="0.1" />
        <path
          d={d}
          fill="none"
          stroke="var(--muted-foreground)"
          strokeWidth="2"
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <span
        aria-hidden
        data-mark
        className="absolute h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-card"
        style={{ left: `${lx}%`, top: `${(ly / 32) * 100}%`, backgroundColor: 'var(--series-1)' }}
      />
    </div>
  )
}
