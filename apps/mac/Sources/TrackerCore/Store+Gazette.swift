import Foundation

public struct GazetteRun: Equatable {
    public var written = 0
    /// Moves that still have no article.
    public var pending = 0
    /// Held symbols the market data service knows nothing about.
    public var unknown: [String] = []
    public var errors: [String] = []
}

extension Store {
    /// Held symbols, biggest position first.
    public func tickers() throws -> [Ticker] {
        try db.query("""
            SELECT upper(trim(symbol)) AS ticker, min(name) AS name, sum(market_value) AS value
            FROM holdings WHERE trim(coalesce(symbol, '')) <> '' GROUP BY ticker ORDER BY value DESC
            """).map { Ticker(symbol: $0.string("ticker")!, name: $0.string("name") ?? "", value: $0.int("value") ?? 0) }
    }

    private static func quote(_ row: Row) -> Quote {
        Quote(symbol: row.string("symbol")!, date: row.string("date")!, currency: row.string("currency"), close: row.double("close") ?? 0,
              previousClose: row.double("previous_close") ?? 0, changePct: row.double("change_pct") ?? 0)
    }

    /// The last quote of each symbol.
    public func latestQuotes() throws -> [Quote] {
        try db.query("SELECT *, max(date) FROM market_quotes GROUP BY symbol ORDER BY symbol").map(Self.quote)
    }

    func saveQuotes(_ quotes: [Quote]) throws {
        try db.transaction {
            for quote in quotes {
                try db.query("""
                    INSERT INTO market_quotes (symbol, date, currency, close, previous_close, change_pct) VALUES (?, ?, ?, ?, ?, ?)
                    ON CONFLICT (symbol, date) DO UPDATE SET currency = excluded.currency, close = excluded.close,
                      previous_close = excluded.previous_close, change_pct = excluded.change_pct
                    """, [SQLValue(quote.symbol), SQLValue(quote.date), SQLValue(quote.currency), SQLValue(quote.close),
                          SQLValue(quote.previousClose), SQLValue(quote.changePct)])
            }
        }
    }

    /// Recent moves of held symbols that have no article yet, biggest first.
    func unwrittenMoves(today: String) throws -> [Move] {
        let held = Dictionary(uniqueKeysWithValues: try tickers().map { ($0.symbol, $0) })
        return try db.query("""
            SELECT q.* FROM market_quotes q WHERE q.date >= ? AND abs(q.change_pct) >= ?
              AND NOT EXISTS (SELECT 1 FROM gazette_articles a WHERE a.symbol = q.symbol AND a.date = q.date)
            ORDER BY abs(q.change_pct) DESC
            """, [SQLValue(Day.adding(days: -Gazette.catchUpDays, to: today)), SQLValue(Gazette.movePct)]).compactMap { row in
            let quote = Self.quote(row)
            return held[quote.symbol].map { Move(quote: quote, ticker: $0) }
        }
    }

    /// Newest first.
    public func articles(limit: Int = 50) throws -> [Article] {
        try db.query("SELECT * FROM gazette_articles ORDER BY date DESC, abs(change_pct) DESC LIMIT ?", [SQLValue(limit)]).map {
            Article(id: $0.int("id")!, symbol: $0.string("symbol")!, name: $0.string("name")!, date: $0.string("date")!,
                    changePct: $0.double("change_pct") ?? 0, positionValue: $0.int("position_value"), headline: $0.string("headline")!,
                    dek: $0.string("dek")!, body: $0.string("body")!, explained: $0.bool("explained"),
                    sources: (try? JSONDecoder().decode([Headline].self, from: Data(($0.string("sources") ?? "").utf8))) ?? [])
        }
    }

    func saveArticle(_ draft: ArticleDraft, for move: Move) throws {
        let sources = String(decoding: try JSONEncoder().encode(draft.sources), as: UTF8.self)
        try db.query("""
            INSERT INTO gazette_articles (symbol, name, date, change_pct, position_value, headline, dek, body, explained, sources, locale, model)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'fr', ?) ON CONFLICT (symbol, date) DO NOTHING
            """, [SQLValue(move.quote.symbol), SQLValue(move.ticker.name), SQLValue(move.quote.date), SQLValue(move.quote.changePct),
                  SQLValue(move.ticker.value), SQLValue(draft.headline), SQLValue(draft.dek), SQLValue(draft.body), SQLValue(draft.explained),
                  SQLValue(sources), SQLValue(Gazette.model)])
    }

    /// Stores the closes missed since the last run, then writes an article for
    /// each sharp move that has none. What fails is tried again on the next run.
    @MainActor
    public func runGazette(today: String, services: GazetteServices) async throws -> GazetteRun {
        var run = GazetteRun()
        let symbols = try tickers().map(\.symbol)
        let last = Dictionary(uniqueKeysWithValues: try latestQuotes().map { ($0.symbol, $0.date) })
        for start in stride(from: 0, to: symbols.count, by: GazetteServices.symbolsPerMinute) {
            if start > 0 { try await services.pause() }
            let batch = Array(symbols[start..<min(start + GazetteServices.symbolsPerMinute, symbols.count)])
            do {
                let bars = try await services.bars(batch)
                for symbol in batch {
                    guard let series = bars[symbol] else {
                        run.unknown.append(symbol)
                        continue
                    }
                    let quotes = Gazette.quotes(symbol: symbol, currency: series.currency, bars: series.days, today: today)
                    // A symbol seen for the first time starts at its last session.
                    try saveQuotes(last[symbol].map { date in quotes.filter { $0.date > date } } ?? Array(quotes.suffix(1)))
                }
            } catch let error as GazetteError { run.errors.append(error.message) }
        }

        let moves = try unwrittenMoves(today: today)
        run.pending = moves.count
        guard let write = services.write else { return run }
        for move in moves.prefix(Gazette.maxArticlesPerRun) {
            do {
                let headlines = (try? await services.headlines(move.ticker, Day.days(from: move.quote.date, to: today) + 3)) ?? []
                try saveArticle(try await write(move, headlines), for: move)
                run.written += 1
                run.pending -= 1
            } catch let error as GazetteError { run.errors.append("\(move.quote.symbol) : \(error.message)") }
        }
        return run
    }
}
