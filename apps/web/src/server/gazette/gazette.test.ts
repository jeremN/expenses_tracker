import { describe, it, expect, vi } from 'vitest'
import { createAccount, createHolding, getLatestQuotes, listGazetteArticles, getTrackedTickers } from '@tracker/db'
import { makeTestDb } from '~/test/make-test-db'
import { findSignificantMoves, type Quote } from './moves'
import { parseQuoteResponse } from './twelve-data'
import { parseRss, baseTicker, newsSearchUrl } from './news'
import { buildPrompt, resolveCitations } from './writer'
import { readGazetteConfig, runGazette, type GazetteDeps } from './run'

const quote = (symbol: string, changePct: number, date = '2026-12-11'): Quote => ({
  symbol, date, name: `${symbol} Inc`, currency: 'USD', close: 100 + changePct, previousClose: 100, changePct,
})

describe('findSignificantMoves', () => {
  const tickers = [
    { symbol: 'AAPL', name: 'Apple', marketValue: 400_000 },
    { symbol: 'MSFT', name: 'Microsoft', marketValue: 200_000 },
  ]

  it('keeps moves at or beyond the threshold either way, biggest first', () => {
    const moves = findSignificantMoves([quote('AAPL', 2.9), quote('MSFT', -3), quote('NVDA', 7.5)], tickers, 3)
    expect(moves.map((m) => m.symbol)).toEqual(['NVDA', 'MSFT'])
  })

  it('derives the day impact from the current position value', () => {
    // 400 € now after +25 %: it was 320 €, so the day added 80 €.
    const [move] = findSignificantMoves([quote('AAPL', 25)], tickers, 3)
    expect(move.impact).toBe(80_000)
    expect(move.label).toBe('Apple')
  })

  it('falls back to the provider name and a zero position for unknown tickers', () => {
    const [move] = findSignificantMoves([quote('NVDA', -4)], tickers, 3)
    expect(move).toMatchObject({ label: 'NVDA Inc', positionValue: 0, impact: 0 })
  })
})

describe('parseQuoteResponse', () => {
  const one = { symbol: 'aapl', name: 'Apple Inc', currency: 'USD', datetime: '2026-12-11', close: '354.07', previous_close: '349.08', percent_change: '1.43' }

  it('reads a single-symbol response', () => {
    expect(parseQuoteResponse(one)).toEqual([
      { symbol: 'AAPL', date: '2026-12-11', name: 'Apple Inc', currency: 'USD', close: 354.07, previousClose: 349.08, changePct: 1.43 },
    ])
  })

  it('reads a keyed multi-symbol response and skips per-symbol errors', () => {
    const res = parseQuoteResponse({ AAPL: one, NOPE: { code: 404, message: 'not found', status: 'error' } })
    expect(res.map((q) => q.symbol)).toEqual(['AAPL'])
  })

  it('computes the change when the provider omits it, and rejects incomplete quotes', () => {
    const [q] = parseQuoteResponse({ ...one, percent_change: undefined, close: '110', previous_close: '100' })
    expect(q.changePct).toBeCloseTo(10)
    expect(parseQuoteResponse({ ...one, previous_close: '0' })).toEqual([])
    expect(parseQuoteResponse({ ...one, datetime: 'yesterday' })).toEqual([])
  })
})

describe('news', () => {
  const xml = `<?xml version="1.0"?><rss><channel>
    <item><title>Apple &amp; the iPhone beat expectations - Reuters</title><link>https://news.google.com/rss/articles/abc</link>
      <pubDate>Thu, 11 Dec 2026 21:05:00 GMT</pubDate><source url="https://www.reuters.com">Reuters</source></item>
    <item><title><![CDATA[Nvidia slides]]></title><link>https://example.com/x</link></item>
    <item><title>No link</title></item>
  </channel></rss>`

  it('parses items, strips the publisher suffix and decodes entities', () => {
    expect(parseRss(xml)).toEqual([
      { title: 'Apple & the iPhone beat expectations', url: 'https://news.google.com/rss/articles/abc', publisher: 'Reuters', publishedAt: '2026-12-11T21:05:00.000Z' },
      { title: 'Nvidia slides', url: 'https://example.com/x', publisher: null, publishedAt: null },
    ])
  })

  it('searches by company name and base ticker over recent days', () => {
    expect(baseTicker('AIR.PA')).toBe('AIR')
    expect(baseTicker('VWCE:XETR')).toBe('VWCE')
    expect(decodeURIComponent(newsSearchUrl('"Apple" OR AAPL', 'fr'))).toContain('"Apple" OR AAPL when:3d')
  })
})

describe('writer helpers', () => {
  const h = (title: string) => ({ title, url: `https://e.com/${title}`, publisher: 'P', publishedAt: null })

  it('renumbers citations in order of use and drops out-of-range ones', () => {
    const { body, sources } = resolveCitations('Sales rose [3]. Shares fell [1] [9].', [3, 1], [h('a'), h('b'), h('c')])
    expect(body).toBe('Sales rose [1]. Shares fell [2].')
    expect(sources.map((s) => s.title)).toEqual(['c', 'a'])
  })

  it('gives the model the exact figures and numbered headlines', () => {
    const [move] = findSignificantMoves([quote('AAPL', -7.35)], [{ symbol: 'AAPL', name: 'Apple', marketValue: 100_000 }], 3)
    const prompt = buildPrompt(move, [h('iPhone')], 'fr')
    expect(prompt).toContain('Write the article in French.')
    expect(prompt).toContain('Day change: -7.35 %')
    expect(prompt).toContain('[1] iPhone (P)')
  })
})

describe('readGazetteConfig', () => {
  it('defaults to French and a 3 % threshold, ignoring blanks', () => {
    expect(readGazetteConfig({ TWELVE_DATA_API_KEY: ' ', GAZETTE_MOVE_PCT: 'x' })).toEqual({ twelveDataKey: undefined, anthropicKey: undefined, locale: 'fr', movePct: 3 })
    expect(readGazetteConfig({ GAZETTE_LOCALE: 'en', GAZETTE_MOVE_PCT: '5' })).toMatchObject({ locale: 'en', movePct: 5 })
  })
})

describe('runGazette', () => {
  async function seeded() {
    const db = await makeTestDb()
    const acc = await createAccount(db, { name: 'CTO', kind: 'asset', type: 'brokerage', valuation: 'tracked', currentValue: 0 })
    await createHolding(db, { accountId: acc.id, name: 'Apple', symbol: 'aapl', marketValue: 300_000 })
    await createHolding(db, { accountId: acc.id, name: 'Apple (PEA)', symbol: 'AAPL ', marketValue: 100_000 })
    await createHolding(db, { accountId: acc.id, name: 'Microsoft', symbol: 'MSFT', marketValue: 200_000 })
    await createHolding(db, { accountId: acc.id, name: 'Cash', marketValue: 50_000 })
    return db
  }

  const deps = (quotes: Quote[]): GazetteDeps => ({
    fetchQuotes: vi.fn(async () => quotes),
    fetchHeadlines: vi.fn(async () => [{ title: 'Results miss', url: 'https://e.com/1', publisher: 'AP', publishedAt: null }]),
    write: vi.fn(async (move) => ({ headline: `${move.symbol} falls`, dek: 'Dek.', body: 'Body [1].', explained: true, sources: [{ title: 'Results miss', url: 'https://e.com/1', publisher: 'AP', publishedAt: null }] })),
    sleep: vi.fn(async () => {}),
  })
  const config = { twelveDataKey: 'k', anthropicKey: 'k', locale: 'fr' as const, movePct: 3 }

  it('merges holdings by symbol', async () => {
    const db = await seeded()
    expect(await getTrackedTickers(db)).toEqual([
      { symbol: 'AAPL', name: 'Apple', marketValue: 400_000 },
      { symbol: 'MSFT', name: 'Microsoft', marketValue: 200_000 },
    ])
  })

  it('stores quotes and writes one article per significant move, once', async () => {
    const db = await seeded()
    const d = deps([quote('AAPL', -5), quote('MSFT', 1)])
    const first = await runGazette(db, config, d)
    expect(first).toMatchObject({ status: 'ok', tickers: 2, quotes: 2, moves: 1, errors: [] })
    expect(first.written).toEqual([{ symbol: 'AAPL', date: '2026-12-11', headline: 'AAPL falls' }])
    expect(d.fetchQuotes).toHaveBeenCalledWith(['AAPL', 'MSFT'], 'k')

    const [article] = await listGazetteArticles(db)
    expect(article).toMatchObject({ symbol: 'AAPL', name: 'Apple', positionValue: 400_000, explained: true, locale: 'fr' })
    expect(JSON.parse(article.sources)).toHaveLength(1)
    expect((await getLatestQuotes(db)).map((q) => q.symbol)).toEqual(['AAPL', 'MSFT'])

    const again = await runGazette(db, config, d)
    expect(again.written).toEqual([])
    expect(d.write).toHaveBeenCalledTimes(1)
  })

  it('reports missing keys instead of failing', async () => {
    const db = await seeded()
    expect((await runGazette(db, { ...config, twelveDataKey: undefined }, deps([]))).status).toBe('not_configured')
    const noWriter = await runGazette(db, { ...config, anthropicKey: undefined }, deps([quote('AAPL', -5)]))
    expect(noWriter.quotes).toBe(1)
    expect(noWriter.written).toEqual([])
    expect(noWriter.errors[0]).toMatch(/ANTHROPIC_API_KEY/)
  })

  it('keeps going when one article fails', async () => {
    const db = await seeded()
    const d = deps([quote('AAPL', -5), quote('MSFT', 6)])
    vi.mocked(d.write).mockRejectedValueOnce(new Error('declined'))
    const r = await runGazette(db, config, d)
    expect(r.errors).toEqual(['MSFT: declined'])
    expect(r.written.map((w) => w.symbol)).toEqual(['AAPL'])
  })

  it('batches quote requests by 8 symbols and limits manual runs to one batch', async () => {
    const db = await makeTestDb()
    const acc = await createAccount(db, { name: 'CTO', kind: 'asset', type: 'brokerage', valuation: 'tracked', currentValue: 0 })
    for (let i = 0; i < 10; i++) await createHolding(db, { accountId: acc.id, name: `T${i}`, symbol: `T${i}`, marketValue: 1000 - i })
    const d = deps([])
    const full = await runGazette(db, config, d)
    expect(d.fetchQuotes).toHaveBeenCalledTimes(2)
    expect(d.sleep).toHaveBeenCalledTimes(1)
    expect(full.skippedTickers).toBe(0)
    const manual = await runGazette(db, config, deps([]), { maxBatches: 1 })
    expect(manual.skippedTickers).toBe(2)
  })
})
