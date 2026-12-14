import Anthropic from '@anthropic-ai/sdk'
import type { DrizzleD1Database } from 'drizzle-orm/d1'
import { getGazetteArticle, getTrackedTickers, insertGazetteArticle, upsertQuotes } from '@tracker/db'
import { DEFAULT_MOVE_PCT, MAX_ARTICLES_PER_RUN, findSignificantMoves, type Move } from './moves'
import { fetchHeadlines, type Headline } from './news'
import { SYMBOLS_PER_MINUTE, fetchQuotes } from './twelve-data'
import { GAZETTE_MODEL, writeArticle, type Draft } from './writer'

export interface GazetteConfig {
  twelveDataKey?: string
  anthropicKey?: string
  locale: 'en' | 'fr'
  movePct: number
}

export interface GazetteDeps {
  fetchQuotes: typeof fetchQuotes
  fetchHeadlines: typeof fetchHeadlines
  write: (move: Move, headlines: Headline[], locale: 'en' | 'fr') => Promise<Draft>
  /** Pause between quote batches (free tier: 8 symbols a minute). */
  sleep: (ms: number) => Promise<void>
}

export interface GazetteRunResult {
  status: 'ok' | 'not_configured' | 'no_tickers'
  tickers: number
  quotes: number
  moves: number
  written: { symbol: string; date: string; headline: string }[]
  /** Tickers left out of this run (manual runs stay within one minute's quota). */
  skippedTickers: number
  errors: string[]
}

export function readGazetteConfig(env: Record<string, unknown>): GazetteConfig {
  const str = (k: string) => (typeof env[k] === 'string' && (env[k] as string).trim() ? (env[k] as string).trim() : undefined)
  const pct = Number.parseFloat(str('GAZETTE_MOVE_PCT') ?? '')
  return {
    twelveDataKey: str('TWELVE_DATA_API_KEY'),
    anthropicKey: str('ANTHROPIC_API_KEY'),
    locale: str('GAZETTE_LOCALE') === 'en' ? 'en' : 'fr',
    movePct: Number.isFinite(pct) && pct > 0 ? pct : DEFAULT_MOVE_PCT,
  }
}

export function defaultDeps(config: GazetteConfig): GazetteDeps {
  const client = config.anthropicKey ? new Anthropic({ apiKey: config.anthropicKey }) : null
  return {
    fetchQuotes,
    fetchHeadlines,
    write: (move, headlines, locale) => {
      if (!client) throw new Error('ANTHROPIC_API_KEY is not set')
      return writeArticle(client, move, headlines, locale)
    },
    sleep: (ms) => new Promise((r) => setTimeout(r, ms)),
  }
}

const message = (e: unknown) => (e instanceof Error ? e.message : String(e))

/**
 * One Gazette pass: quote every held ticker, store the closes, and write an
 * article for each significant move that doesn't have one yet.
 * `maxBatches` bounds how many quote requests run (each waits a minute after
 * the previous one); the cron uses all, a manual run only one.
 */
export async function runGazette(
  db: DrizzleD1Database,
  config: GazetteConfig,
  deps: GazetteDeps = defaultDeps(config),
  opts: { maxBatches?: number } = {},
): Promise<GazetteRunResult> {
  const result: GazetteRunResult = { status: 'ok', tickers: 0, quotes: 0, moves: 0, written: [], skippedTickers: 0, errors: [] }
  const tickers = await getTrackedTickers(db)
  result.tickers = tickers.length
  if (!config.twelveDataKey) return { ...result, status: 'not_configured' }
  if (tickers.length === 0) return { ...result, status: 'no_tickers' }

  const batches: string[][] = []
  for (let i = 0; i < tickers.length; i += SYMBOLS_PER_MINUTE) batches.push(tickers.slice(i, i + SYMBOLS_PER_MINUTE).map((t) => t.symbol))
  const run = batches.slice(0, opts.maxBatches ?? batches.length)
  result.skippedTickers = tickers.length - run.flat().length

  const quotes = []
  for (const [i, batch] of run.entries()) {
    if (i > 0) await deps.sleep(61_000)
    try {
      quotes.push(...(await deps.fetchQuotes(batch, config.twelveDataKey)))
    } catch (e) {
      result.errors.push(message(e))
    }
  }
  result.quotes = quotes.length
  if (quotes.length) await upsertQuotes(db, quotes)

  const moves = findSignificantMoves(quotes, tickers, config.movePct)
  result.moves = moves.length
  if (!config.anthropicKey) {
    if (moves.length) result.errors.push('ANTHROPIC_API_KEY is not set: moves were found but no article was written')
    return result
  }

  for (const move of moves) {
    if (result.written.length >= MAX_ARTICLES_PER_RUN) break
    if (await getGazetteArticle(db, move.symbol, move.date)) continue
    try {
      const headlines = await deps.fetchHeadlines(move.label, move.symbol, config.locale).catch(() => [])
      const draft = await deps.write(move, headlines, config.locale)
      const row = await insertGazetteArticle(db, {
        symbol: move.symbol,
        name: move.label,
        date: move.date,
        changePct: move.changePct,
        positionValue: move.positionValue,
        headline: draft.headline,
        dek: draft.dek,
        body: draft.body,
        explained: draft.explained,
        sources: JSON.stringify(draft.sources),
        locale: config.locale,
        model: GAZETTE_MODEL,
      })
      if (row) result.written.push({ symbol: row.symbol, date: row.date, headline: row.headline })
    } catch (e) {
      result.errors.push(`${move.symbol}: ${message(e)}`)
    }
  }
  return result
}
