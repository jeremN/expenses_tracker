import XCTest
@testable import TrackerCore

final class GazetteTests: XCTestCase {
    private var store: Store!

    override func setUpWithError() throws { store = try Store() }

    private func hold(_ symbol: String?, _ value: Int) throws {
        let account = try store.saveAccount(.init(name: "Titres", kind: .asset, type: .brokerage, value: 0, isTracked: true))
        try store.saveHolding(accountId: account, .init(name: "Acme", symbol: symbol, value: value))
    }

    func testTrackedAccountIsWorthItsHoldings() throws {
        let id = try store.saveAccount(.init(name: "Titres", kind: .asset, type: .brokerage, value: 5000, isTracked: true))
        XCTAssertEqual(try store.netWorth().assets, 5000, "keeps its value until the first holding")
        try store.saveHolding(accountId: id, .init(name: "A", symbol: "A", quantity: 1.5, costBasis: 900, value: 1000))
        let b = try store.saveHolding(accountId: id, .init(name: "B", value: 300))
        XCTAssertEqual(try store.netWorth().assets, 1300)
        try store.saveHolding(id: b, accountId: id, .init(name: "B", value: 400))
        XCTAssertEqual(try store.holdings().map(\.gain), [100, nil])
        try store.saveAccount(id: id, .init(name: "PEA", kind: .asset, type: .brokerage, value: 1, isTracked: true))
        XCTAssertEqual(try store.netWorth().assets, 1400, "editing the account leaves its value alone")
        try store.deleteHolding(try store.holdings()[0])
        XCTAssertEqual(try store.netWorth().assets, 400)
    }

    func testQuotesUseFinishedSessionsOnly() {
        let quotes = Gazette.quotes(symbol: "A", currency: "EUR", bars: [("2027-01-06", 50), ("2027-01-05", 90), ("2027-01-04", 100)], today: "2027-01-06")
        XCTAssertEqual(quotes.map(\.date), ["2027-01-05"])
        XCTAssertEqual(quotes[0].changePct, -10, accuracy: 0.0001)
        XCTAssertEqual(Gazette.impact(value: 9000, changePct: -10), -1000)
    }

    func testTwelveDataAnswers() throws {
        let series = #"{"meta":{"symbol":"AIR","currency":"EUR"},"values":[{"datetime":"2027-01-05","close":"90.5"}],"status":"ok"}"#
        let one = try TwelveData.parse(Data(series.utf8), symbols: ["AIR:XPAR"])
        XCTAssertEqual(one["AIR:XPAR"]?.days.first?.close, 90.5)
        let several = #"{"AIR:XPAR":\#(series),"NOPE":{"code":404,"message":"no","status":"error"}}"#
        XCTAssertEqual(try TwelveData.parse(Data(several.utf8), symbols: ["AIR:XPAR", "NOPE"]).keys.sorted(), ["AIR:XPAR"])
        XCTAssertThrowsError(try TwelveData.parse(Data(#"{"code":401,"message":"bad key","status":"error"}"#.utf8), symbols: ["A"]))
    }

    func testNewsFeed() {
        let feed = """
            <rss><channel><title>x</title>
            <item><title>Acme chute &amp; inquiète - Le Journal</title><link>https://example.com/1</link>
            <pubDate>Mon, 04 Jan 2027 08:00:00 GMT</pubDate><source url="https://example.com">Le Journal</source></item>
            <item><title>Piège</title><link>javascript:alert(1)</link></item></channel></rss>
            """
        XCTAssertEqual(News.parse(Data(feed.utf8)), [
            Headline(title: "Acme chute & inquiète", url: "https://example.com/1", publisher: "Le Journal", publishedAt: "2027-01-04T08:00:00Z"),
        ])
    }

    func testCitationsAreCheckedAndRenumbered() {
        let headlines = (1...3).map { Headline(title: "T\($0)", url: "https://example.com/\($0)") }
        let result = Gazette.resolveCitations(body: "Un [3]. Deux [9]. Trois [1].", cited: [3, 3, 7], headlines: headlines)
        XCTAssertEqual(result.body, "Un [1]. Deux. Trois [2].")
        XCTAssertEqual(result.sources.map(\.title), ["T3", "T1"])
        XCTAssertTrue(Gazette.resolveCitations(body: "Rien [1].", cited: [1], headlines: []).sources.isEmpty)
    }

    func testClaudeAnswers() throws {
        let article = #"{\"headline\":\"H\",\"dek\":\"D\",\"body\":\"B\",\"explained\":true,\"cited\":[]}"#
        let reply = { (stop: String) in Data(#"{"content":[{"type":"thinking","thinking":""},{"type":"text","text":"\#(article)"}],"stop_reason":"\#(stop)"}"#.utf8) }
        let draft = try Writer.parse(reply("end_turn"), status: 200, headlines: [])
        XCTAssertEqual(draft, ArticleDraft(headline: "H", dek: "D", body: "B", explained: false, sources: []), "no source, no explanation")
        XCTAssertThrowsError(try Writer.parse(reply("refusal"), status: 200, headlines: []))
        XCTAssertThrowsError(try Writer.parse(Data(#"{"error":{"message":"invalid x-api-key"}}"#.utf8), status: 401, headlines: [])) {
            XCTAssertEqual($0.localizedDescription, "L'API Claude a répondu 401 : invalid x-api-key")
        }
        let move = Move(quote: Quote(symbol: "A", date: "2027-01-05", currency: nil, close: 9, previousClose: 10), ticker: Ticker(symbol: "A", name: "A", value: 1))
        XCTAssertTrue(JSONSerialization.isValidJSONObject(Writer.body(move, headlines: [])))
    }

    func testClaudeCodeWritesWithThePlan() async throws {
        let home = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        let command = home.appendingPathComponent(".local/bin/claude")
        try FileManager.default.createDirectory(at: command.deletingLastPathComponent(), withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: home) }
        // Answers like the real command, with what it was given in the article.
        try #"""
            #!/bin/sh
            printf '{"type":"result","is_error":false,"result":"","structured_output":{"headline":"%s","dek":"%s","body":"B [1]","explained":true,"cited":[1]}}' \
              "$(head -n 1)" "${ANTHROPIC_API_KEY:-none}"
            """#.write(to: command, atomically: true, encoding: .utf8)
        try FileManager.default.setAttributes([.posixPermissions: 0o755], ofItemAtPath: command.path)
        XCTAssertEqual(ClaudeCode.find(home: home), command)

        setenv("ANTHROPIC_API_KEY", "billed", 1)
        defer { unsetenv("ANTHROPIC_API_KEY") }
        let move = Move(quote: Quote(symbol: "A", date: "2027-01-05", currency: nil, close: 9, previousClose: 10), ticker: Ticker(symbol: "A", name: "A", value: 1))
        let source = Headline(title: "T", url: "https://example.com")
        let draft = try await ClaudeCode.write(move, headlines: [source], executable: command)
        XCTAssertEqual(draft, ArticleDraft(headline: "Write the article in French.", dek: "none", body: "B [1]", explained: true, sources: [source]))

        let failure = #"{"type":"result","subtype":"success","is_error":true,"result":"Not signed in"}"#
        XCTAssertThrowsError(try ClaudeCode.parse(Data(failure.utf8), headlines: [])) { XCTAssertEqual($0.localizedDescription, "Claude Code : Not signed in") }
        XCTAssertThrowsError(try ClaudeCode.parse(Data(), headlines: []))
    }

    @MainActor
    func testRunCatchesUpAndRetriesWhatFailed() async throws {
        try hold(" acme ", 9000)
        try hold("NOPE", 10)
        try hold(nil, 10)
        var days: [(date: String, close: Double)] = [("2027-01-01", 100), ("2027-01-04", 80), ("2027-01-05", 72)]
        var fails = true
        let services = GazetteServices(
            bars: { symbols in
                XCTAssertEqual(symbols, ["ACME", "NOPE"])
                return ["ACME": ("EUR", days)]
            },
            headlines: { _, _ in throw GazetteError(message: "hors ligne") },
            write: { move, headlines in
                XCTAssertEqual(headlines, [])
                if fails { throw GazetteError(message: "panne") }
                return ArticleDraft(headline: move.quote.date, dek: "", body: "", explained: false, sources: [])
            },
            pause: { XCTFail("two symbols fit in one request") })

        let first = try await store.runGazette(today: "2027-01-06", services: services)
        XCTAssertEqual(first, GazetteRun(written: 0, pending: 1, unknown: ["NOPE"], errors: ["ACME : panne"]), "starts at the last session only")

        fails = false
        days += [("2027-01-06", 73), ("2027-01-07", 80), ("2027-01-08", 1)]
        let second = try await store.runGazette(today: "2027-01-08", services: services)
        XCTAssertEqual(second.written, 2, "the failed one and the missed session")
        XCTAssertEqual(try store.articles().map(\.headline), ["2027-01-07", "2027-01-05"])
        XCTAssertEqual(try store.latestQuotes().map(\.close), [80])
        let third = try await store.runGazette(today: "2027-01-08", services: services)
        XCTAssertEqual(third.written, 0)
    }
}
