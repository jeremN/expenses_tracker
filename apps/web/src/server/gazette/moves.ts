import type { TrackedTicker } from '@tracker/db'

export interface Quote {
  symbol: string
  date: string // YYYY-MM-DD
  name: string | null
  currency: string | null
  close: number
  previousClose: number
  changePct: number
}

export interface Move extends Quote {
  /** Display name: the holding's name, else the provider's. */
  label: string
  /** Cents held in this ticker. */
  positionValue: number
  /** Cents the position gained (+) or lost (−) on the day. */
  impact: number
}

export const DEFAULT_MOVE_PCT = 3
/** At most this many articles per run: a market-wide sell-off shouldn't write twenty. */
export const MAX_ARTICLES_PER_RUN = 5

/**
 * Day moves at or beyond `thresholdPct` (either way), biggest absolute move
 * first. The position's day impact is derived from its current value:
 * value_before = value / (1 + p), so impact = value × p / (1 + p).
 */
export function findSignificantMoves(quotes: Quote[], tickers: TrackedTicker[], thresholdPct = DEFAULT_MOVE_PCT): Move[] {
  const bySymbol = new Map(tickers.map((t) => [t.symbol.toUpperCase(), t]))
  return quotes
    .filter((q) => Number.isFinite(q.changePct) && Math.abs(q.changePct) >= thresholdPct)
    .map((q) => {
      const t = bySymbol.get(q.symbol.toUpperCase())
      const positionValue = t?.marketValue ?? 0
      const p = q.changePct / 100
      return {
        ...q,
        label: t?.name ?? q.name ?? q.symbol,
        positionValue,
        impact: Math.round((positionValue * p) / (1 + p)) || 0, // || 0 folds −0
      }
    })
    .sort((a, b) => Math.abs(b.changePct) - Math.abs(a.changePct))
}
