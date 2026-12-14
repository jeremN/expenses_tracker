import { Effect, Schema } from "effect"
import { env } from "cloudflare:workers"
import { getLatestQuotes, getTrackedTickers, listGazetteArticles } from "@tracker/db"
import { DbService } from "~/server/effect/services"
import { readGazetteConfig, runGazette } from "~/server/gazette/run"
import type { Headline } from "~/server/gazette/news"
import { defineContract, implement, query } from "./core"

const parseSources = (raw: string): Headline[] => {
  try {
    const v = JSON.parse(raw)
    return Array.isArray(v) ? v : []
  } catch {
    return []
  }
}

export const getGazetteCap = implement(
  defineContract({
    name: "get_gazette",
    description: "The Gazette: articles written about significant daily moves of held tickers (newest first), the latest quote of each ticker, and whether the market-data and writer keys are configured.",
    input: Schema.Struct({ limit: Schema.optionalKey(Schema.Number.check(Schema.isInt(), Schema.isBetween({ minimum: 1, maximum: 100 }))) }),
  }),
  ({ limit }) =>
    Effect.gen(function* () {
      const [articles, quotes, tickers] = yield* query((db) =>
        Promise.all([listGazetteArticles(db, { limit: limit ?? 30 }), getLatestQuotes(db), getTrackedTickers(db)]),
      )
      const config = readGazetteConfig(env as unknown as Record<string, unknown>)
      return {
        articles: articles.map((a) => ({ ...a, sources: parseSources(a.sources) })),
        quotes,
        tickers,
        config: { marketData: Boolean(config.twelveDataKey), writer: Boolean(config.anthropicKey), movePct: config.movePct, locale: config.locale },
      }
    }),
)

export const runGazetteCap = implement(
  defineContract({
    name: "run_gazette",
    description: "Check held tickers now: fetch today's quotes (up to 8 tickers, the free-tier minute quota) and write articles for significant moves that have none yet.",
    input: Schema.Struct({}),
    mutates: true,
  }),
  () =>
    Effect.gen(function* () {
      const db = yield* DbService
      const config = readGazetteConfig(env as unknown as Record<string, unknown>)
      return yield* Effect.tryPromise({ try: () => runGazette(db, config, undefined, { maxBatches: 1 }), catch: (e) => e })
    }),
)

export const gazetteCapabilities = [getGazetteCap, runGazetteCap]
