/**
 * "Nice" axis ticks: clean round steps (1, 2, 2.5, 5 × 10ⁿ) from 0 up to a
 * value that covers `max`. Always includes 0 (bars grow from the baseline).
 */
export function niceTicks(max: number, target = 4): number[] {
  if (!Number.isFinite(max) || max <= 0) return [0, 1]
  const raw = max / target
  const pow = 10 ** Math.floor(Math.log10(raw))
  const step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= raw) ?? 10 * pow
  const top = Math.ceil(max / step) * step
  const ticks: number[] = []
  for (let v = 0; v <= top + step / 2; v += step) ticks.push(Math.round(v))
  return ticks
}

/** Percentage change, or null when there is no baseline to compare to. */
export function pctChange(current: number, previous: number): number | null {
  if (!previous) return null
  return ((current - previous) / Math.abs(previous)) * 100
}

/** Last `n` calendar months ending at `end` (inclusive), as 'YYYY-MM' keys. */
export function lastMonths(n: number, end = new Date()): string[] {
  const out: string[] = []
  for (let i = n - 1; i >= 0; i--) {
    const d = new Date(end.getFullYear(), end.getMonth() - i, 1)
    out.push(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`)
  }
  return out
}

const TAGS = { en: 'en-US', fr: 'fr-FR' } as const

export function monthLabel(key: string, locale: 'en' | 'fr', style: 'short' | 'long' = 'short'): string {
  const [y, m] = key.split('-').map(Number)
  return new Date(y, m - 1, 1).toLocaleDateString(TAGS[locale], {
    month: style,
    ...(style === 'long' ? { year: 'numeric' } : {}),
  })
}

export type TimeRange = '1M' | '3M' | 'YTD' | '1Y' | 'ALL'
export const TIME_RANGES: TimeRange[] = ['1M', '3M', 'YTD', '1Y', 'ALL']

const isoDate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`

/** First day (ISO) covered by `range`, counted back from `today`; null for ALL. */
export function rangeStart(range: TimeRange, today = new Date()): string | null {
  const y = today.getFullYear(), m = today.getMonth(), d = today.getDate()
  switch (range) {
    case '1M': return isoDate(new Date(y, m - 1, d))
    case '3M': return isoDate(new Date(y, m - 3, d))
    case 'YTD': return isoDate(new Date(y, 0, 1))
    case '1Y': return isoDate(new Date(y - 1, m, d))
    case 'ALL': return null
  }
}

/**
 * Points inside `range`, oldest first. The last point *before* the range is
 * kept as the baseline, so the line (and the change figure) starts from the
 * value you held when the range began rather than from the first update in it.
 */
export function filterRange<T extends { date: string }>(points: T[], range: TimeRange, today = new Date()): T[] {
  const sorted = [...points].sort((a, b) => a.date.localeCompare(b.date))
  const start = rangeStart(range, today)
  if (start === null) return sorted
  const firstIn = sorted.findIndex((p) => p.date >= start)
  if (firstIn === -1) return sorted.slice(-1)
  return sorted.slice(Math.max(0, firstIn - 1))
}
