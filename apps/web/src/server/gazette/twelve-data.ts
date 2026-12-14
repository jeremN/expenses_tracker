import type { Quote } from './moves'

// Twelve Data (https://twelvedata.com/docs#quote). Free tier: 800 credits a
// day, 8 a minute, one credit per symbol — so one request carries ≤ 8 symbols.
export const TWELVE_DATA_URL = 'https://api.twelvedata.com/quote'
export const SYMBOLS_PER_MINUTE = 8

const num = (v: unknown): number => (typeof v === 'number' ? v : typeof v === 'string' ? Number.parseFloat(v) : Number.NaN)

/** One quote object → Quote, or null when it's an error or incomplete. */
function toQuote(raw: unknown): Quote | null {
  if (!raw || typeof raw !== 'object') return null
  const r = raw as Record<string, unknown>
  if (r.status === 'error' || typeof r.symbol !== 'string') return null
  const close = num(r.close)
  const previousClose = num(r.previous_close)
  const datetime = typeof r.datetime === 'string' ? r.datetime.slice(0, 10) : ''
  if (!Number.isFinite(close) || !Number.isFinite(previousClose) || previousClose === 0 || !/^\d{4}-\d{2}-\d{2}$/.test(datetime)) return null
  const reported = num(r.percent_change)
  return {
    symbol: r.symbol.toUpperCase(),
    date: datetime,
    name: typeof r.name === 'string' ? r.name : null,
    currency: typeof r.currency === 'string' ? r.currency : null,
    close,
    previousClose,
    changePct: Number.isFinite(reported) ? reported : ((close - previousClose) / previousClose) * 100,
  }
}

/**
 * A /quote response is the quote itself for one symbol, or an object keyed by
 * symbol for several. Per-symbol errors are skipped.
 */
export function parseQuoteResponse(json: unknown): Quote[] {
  if (!json || typeof json !== 'object') return []
  const obj = json as Record<string, unknown>
  if (typeof obj.symbol === 'string' || obj.status === 'error') {
    const q = toQuote(obj)
    return q ? [q] : []
  }
  return Object.values(obj).map(toQuote).filter((q): q is Quote => q !== null)
}

export class MarketDataError extends Error {}

export async function fetchQuotes(symbols: string[], apiKey: string, fetchImpl: typeof fetch = fetch): Promise<Quote[]> {
  if (symbols.length === 0) return []
  const url = `${TWELVE_DATA_URL}?symbol=${encodeURIComponent(symbols.join(','))}`
  const res = await fetchImpl(url, { headers: { Authorization: `apikey ${apiKey}` } })
  if (!res.ok) throw new MarketDataError(`Twelve Data responded ${res.status}`)
  const json = (await res.json()) as Record<string, unknown>
  // A whole-request failure (bad key, rate limit) comes back as one error object.
  if (json.status === 'error' && typeof json.symbol !== 'string') {
    throw new MarketDataError(`Twelve Data: ${String(json.message ?? 'error')}`)
  }
  return parseQuoteResponse(json)
}
