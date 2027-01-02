import Foundation

public struct GazetteError: LocalizedError, Equatable {
    public var message: String
    public var errorDescription: String? { message }
}

/// The outside services of the Gazette. Nothing else in the app uses the network.
public struct GazetteServices {
    public typealias Bars = (currency: String?, days: [(date: String, close: Double)])

    /// Daily closes by symbol, for at most `symbolsPerMinute` symbols.
    public var bars: (_ symbols: [String]) async throws -> [String: Bars]
    public var headlines: (_ ticker: Ticker, _ days: Int) async throws -> [Headline]
    /// Nil when nobody writes the articles.
    public var write: ((_ move: Move, _ headlines: [Headline]) async throws -> ArticleDraft)?
    public var pause: () async throws -> Void

    /// Free Twelve Data plan: 8 symbols a minute.
    static let symbolsPerMinute = 8

    public init(bars: @escaping ([String]) async throws -> [String: Bars],
                headlines: @escaping (Ticker, Int) async throws -> [Headline],
                write: ((Move, [Headline]) async throws -> ArticleDraft)?,
                pause: @escaping () async throws -> Void) {
        self.bars = bars
        self.headlines = headlines
        self.write = write
        self.pause = pause
    }

    public static func live(marketKey: String, writer: ArticleWriter) -> GazetteServices {
        GazetteServices(
            bars: { try await TwelveData.fetch($0, key: marketKey) },
            headlines: { try await News.fetch($0, days: $1) },
            write: writer.write,
            pause: { try await Task.sleep(for: .seconds(61)) })
    }
}

private func send(_ request: URLRequest, to service: String) async throws -> (Data, Int) {
    do {
        let (data, response) = try await URLSession.shared.data(for: request)
        return (data, (response as? HTTPURLResponse)?.statusCode ?? 0)
    } catch { throw GazetteError(message: "\(service) est injoignable : \(error.localizedDescription)") }
}

/// https://twelvedata.com/docs (time series, one credit per symbol)
enum TwelveData {
    static func fetch(_ symbols: [String], key: String) async throws -> [String: GazetteServices.Bars] {
        var url = URLComponents(string: "https://api.twelvedata.com/time_series")!
        url.queryItems = [URLQueryItem(name: "symbol", value: symbols.joined(separator: ",")),
                          URLQueryItem(name: "interval", value: "1day"), URLQueryItem(name: "outputsize", value: "8")]
        var request = URLRequest(url: url.url!)
        request.setValue("apikey \(key)", forHTTPHeaderField: "Authorization")
        let (data, _) = try await send(request, to: "Twelve Data")
        return try parse(data, symbols: symbols)
    }

    /// One symbol answers with its series; several answer with an object keyed by
    /// symbol, where one can fail without the others.
    static func parse(_ data: Data, symbols: [String]) throws -> [String: GazetteServices.Bars] {
        guard let root = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
            throw GazetteError(message: "Twelve Data a envoyé une réponse illisible.")
        }
        if root["status"] as? String == "error" {
            throw GazetteError(message: "Twelve Data : \(root["message"] as? String ?? "erreur inconnue")")
        }
        var result: [String: GazetteServices.Bars] = [:]
        for symbol in symbols {
            guard let series = (root["values"] != nil ? root : root[symbol]) as? [String: Any],
                  let values = series["values"] as? [[String: Any]] else { continue }
            let days: [(date: String, close: Double)] = values.compactMap { value in
                guard let date = value["datetime"] as? String, let close = (value["close"] as? String).flatMap(Double.init) ?? value["close"] as? Double
                else { return nil }
                return (String(date.prefix(10)), close)
            }
            result[symbol] = ((series["meta"] as? [String: Any])?["currency"] as? String, days)
        }
        return result
    }
}

/// Headlines from Google News search, each with its publisher.
enum News {
    static func fetch(_ ticker: Ticker, days: Int) async throws -> [Headline] {
        var url = URLComponents(string: "https://news.google.com/rss/search")!
        let name = ticker.name.replacingOccurrences(of: "\"", with: "")
        url.queryItems = [URLQueryItem(name: "q", value: "\"\(name)\" OR \(Gazette.baseSymbol(ticker.symbol)) when:\(days)d"),
                          URLQueryItem(name: "hl", value: "fr"), URLQueryItem(name: "gl", value: "FR"), URLQueryItem(name: "ceid", value: "FR:fr")]
        let (data, status) = try await send(URLRequest(url: url.url!), to: "Google Actualités")
        guard status == 200 else { throw GazetteError(message: "Google Actualités a répondu \(status).") }
        return parse(data)
    }

    static func parse(_ data: Data, limit: Int = 12) -> [Headline] {
        let reader = FeedReader()
        let parser = XMLParser(data: data)
        parser.delegate = reader
        parser.parse()
        return Array(reader.items.prefix(limit))
    }

    private final class FeedReader: NSObject, XMLParserDelegate {
        var items: [Headline] = []
        private var fields: [String: String]?
        private var text = ""
        private let dates: DateFormatter = {
            let formatter = DateFormatter()
            formatter.locale = Locale(identifier: "en_US_POSIX")
            formatter.dateFormat = "EEE, dd MMM yyyy HH:mm:ss zzz"
            return formatter
        }()

        func parser(_ parser: XMLParser, didStartElement name: String, namespaceURI: String?, qualifiedName: String?, attributes: [String: String]) {
            if name == "item" { fields = [:] }
            text = ""
        }

        func parser(_ parser: XMLParser, foundCharacters string: String) { text += string }

        func parser(_ parser: XMLParser, didEndElement name: String, namespaceURI: String?, qualifiedName: String?) {
            guard name == "item" else {
                fields?[name] = text.trimmingCharacters(in: .whitespacesAndNewlines)
                return
            }
            defer { fields = nil }
            guard var title = fields?["title"], !title.isEmpty, let url = fields?["link"] else { return }
            let publisher = fields?["source"]
            // Google adds the publisher to every title.
            if let publisher, title.hasSuffix(" - \(publisher)") { title = String(title.dropLast(publisher.count + 3)) }
            let date = fields?["pubDate"].flatMap(dates.date)
            let item = Headline(title: title, url: url, publisher: publisher, publishedAt: date.map { ISO8601DateFormatter().string(from: $0) })
            if item.link != nil { items.append(item) }
        }
    }
}

/// Articles are written by Claude. There is no Swift SDK, so this is the plain HTTP API.
enum Writer {
    static func write(_ move: Move, headlines: [Headline], key: String) async throws -> ArticleDraft {
        var request = URLRequest(url: URL(string: "https://api.anthropic.com/v1/messages")!, timeoutInterval: 300)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.setValue(key, forHTTPHeaderField: "x-api-key")
        request.setValue("2026-10-21", forHTTPHeaderField: "anthropic-version")
        request.setValue("server-side-fallback-2026-07-01", forHTTPHeaderField: "anthropic-beta")
        request.httpBody = try JSONSerialization.data(withJSONObject: body(move, headlines: headlines))
        let (data, status) = try await send(request, to: "L'API Claude")
        return try parse(data, status: status, headlines: headlines)
    }

    static var schema: [String: Any] {
        let text = { (description: String) in ["type": "string", "description": description] }
        let properties: [String: Any] = [
            "headline": text("Newspaper headline, at most 90 characters, no trailing period."),
            "dek": text("One-sentence standfirst under the headline, at most 200 characters."),
            "body": text("2 to 4 short paragraphs separated by a blank line. Cite headlines inline as [n], n being the 1-based number of the headline in the list."),
            "explained": ["type": "boolean", "description": "true only if at least one headline plausibly explains the move."],
            "cited": ["type": "array", "items": ["type": "integer"], "description": "The 1-based numbers of the headlines cited in the body."] as [String: Any],
        ]
        return ["type": "object", "properties": properties, "additionalProperties": false,
                                     "required": ["headline", "dek", "body", "explained", "cited"]]
    }

    static func body(_ move: Move, headlines: [Headline]) -> [String: Any] {
        return [
            "model": Gazette.model,
            "max_tokens": 16000,
            // On a policy decline, the API runs the request again on another model.
            "fallbacks": "default",
            "output_config": ["effort": "medium", "format": ["type": "json_schema", "schema": schema] as [String: Any]] as [String: Any],
            "system": Gazette.system,
            "messages": [["role": "user", "content": Gazette.prompt(move, headlines: headlines)]],
        ]
    }

    private struct Reply: Decodable {
        struct Block: Decodable {
            var type: String
            var text: String?
        }
        struct Failure: Decodable { var message: String }
        var content: [Block]?
        var stop_reason: String?
        var error: Failure?
    }

    struct Output: Decodable {
        var headline: String
        var dek: String
        var body: String
        var explained: Bool
        var cited: [Int]

        func draft(headlines: [Headline]) -> ArticleDraft {
            let (text, sources) = Gazette.resolveCitations(body: body, cited: cited, headlines: headlines)
            return ArticleDraft(headline: headline, dek: dek, body: text, explained: explained && !sources.isEmpty, sources: sources)
        }
    }

    static func parse(_ data: Data, status: Int, headlines: [Headline]) throws -> ArticleDraft {
        let reply = try? JSONDecoder().decode(Reply.self, from: data)
        guard status == 200, let reply, let content = reply.content else {
            throw GazetteError(message: "L'API Claude a répondu \(status)\(reply?.error.map { " : \($0.message)" } ?? ".")")
        }
        guard reply.stop_reason == "end_turn" else {
            throw GazetteError(message: reply.stop_reason == "refusal" ? "Claude a refusé d'écrire cet article." : "L'article est arrivé incomplet.")
        }
        // After a switch of model, the answer is what follows the last switch.
        let answer = content.suffix(from: content.lastIndex { $0.type == "fallback" } ?? 0)
        let attempts = [answer.compactMap(\.text).joined(), content.compactMap(\.text).joined()]
        guard let output = attempts.lazy.compactMap({ try? JSONDecoder().decode(Output.self, from: Data($0.utf8)) }).first else {
            throw GazetteError(message: "L'article est arrivé illisible.")
        }
        return output.draft(headlines: headlines)
    }
}
