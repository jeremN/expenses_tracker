import { and, desc, eq, gte, isNotNull, sql } from 'drizzle-orm'
import type { SQLiteAsyncDatabase } from 'drizzle-orm/sqlite-core/async'
import * as schema from './schema'

type DB = SQLiteAsyncDatabase<'async', any, any>

export interface TrackedTicker {
  symbol: string
  name: string
  /** Cents across every holding of this symbol. */
  marketValue: number
}

/** Tickers held anywhere, merged by symbol (case-insensitive), biggest position first. */
export async function getTrackedTickers(db: DB): Promise<TrackedTicker[]> {
  const rows = await db
    .select({
      symbol: sql<string>`upper(trim(${schema.holdings.symbol}))`,
      name: sql<string>`min(${schema.holdings.name})`,
      marketValue: sql<number>`coalesce(sum(${schema.holdings.marketValue}), 0)`,
    })
    .from(schema.holdings)
    .where(and(isNotNull(schema.holdings.symbol), sql`trim(${schema.holdings.symbol}) <> ''`))
    .groupBy(sql`upper(trim(${schema.holdings.symbol}))`)
  return rows.sort((a, b) => b.marketValue - a.marketValue)
}

export type NewQuote = Omit<typeof schema.marketQuotes.$inferInsert, 'id' | 'createdAt'>

/** Insert or refresh one quote per (symbol, date). */
export async function upsertQuotes(db: DB, quotes: NewQuote[]) {
  for (const q of quotes) {
    await db
      .insert(schema.marketQuotes)
      .values(q)
      .onConflictDoUpdate({
        target: [schema.marketQuotes.symbol, schema.marketQuotes.date],
        set: { close: q.close, previousClose: q.previousClose, changePct: q.changePct, name: q.name, currency: q.currency },
      })
  }
}

/** The most recent quote of each symbol. */
export function getLatestQuotes(db: DB) {
  const latest = db
    .select({ symbol: schema.marketQuotes.symbol, date: sql<string>`max(${schema.marketQuotes.date})`.as('max_date') })
    .from(schema.marketQuotes)
    .groupBy(schema.marketQuotes.symbol)
    .as('latest')
  return db
    .select({
      symbol: schema.marketQuotes.symbol,
      date: schema.marketQuotes.date,
      name: schema.marketQuotes.name,
      currency: schema.marketQuotes.currency,
      close: schema.marketQuotes.close,
      previousClose: schema.marketQuotes.previousClose,
      changePct: schema.marketQuotes.changePct,
    })
    .from(schema.marketQuotes)
    .innerJoin(latest, and(eq(latest.symbol, schema.marketQuotes.symbol), eq(latest.date, schema.marketQuotes.date)))
    .orderBy(schema.marketQuotes.symbol)
}

export function getGazetteArticle(db: DB, symbol: string, date: string) {
  return db
    .select()
    .from(schema.gazetteArticles)
    .where(and(eq(schema.gazetteArticles.symbol, symbol), eq(schema.gazetteArticles.date, date)))
    .get()
}

export function listGazetteArticles(db: DB, opts: { since?: string; limit?: number } = {}) {
  return db
    .select()
    .from(schema.gazetteArticles)
    .where(opts.since ? gte(schema.gazetteArticles.date, opts.since) : undefined)
    .orderBy(desc(schema.gazetteArticles.date), desc(sql`abs(${schema.gazetteArticles.changePct})`))
    .limit(opts.limit ?? 50)
}

export type NewGazetteArticle = Omit<typeof schema.gazetteArticles.$inferInsert, 'id' | 'createdAt'>

/** Insert unless an article for (symbol, date) already exists; returns the row or undefined. */
export function insertGazetteArticle(db: DB, article: NewGazetteArticle) {
  return db.insert(schema.gazetteArticles).values(article).onConflictDoNothing().returning().get()
}
