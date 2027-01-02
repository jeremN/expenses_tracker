import SwiftUI
import TrackerCore

struct GazetteView: View {
    @EnvironmentObject private var model: AppModel
    let store: Store
    @State private var articles: [Article] = []
    @State private var quotes: [Quote] = []
    @State private var tickers: [Ticker] = []

    var body: some View {
        Page {
            VStack(alignment: .leading, spacing: 28) {
                toolbar
                if model.marketKey == nil { setup }
                if tickers.isEmpty { noTickers }
                if let lead = articles.first {
                    VStack(alignment: .leading, spacing: 12) {
                        Rectangle().fill(Theme.ink).frame(height: 2)
                        meta(lead)
                        Text(model.masked(lead.headline)).font(.system(size: 34, weight: .semibold, design: .serif))
                            .fixedSize(horizontal: false, vertical: true).accessibilityAddTraits(.isHeader)
                        Text(model.masked(lead.dek)).font(.title3).foregroundStyle(Theme.secondary).fixedSize(horizontal: false, vertical: true)
                        text(lead)
                    }
                } else if model.marketKey != nil && !tickers.isEmpty {
                    PageSection(title: "Rien à signaler pour l'instant") {
                        Text("Un article paraît ici après une séance où l'une de vos lignes bouge de 3 % ou plus.").foregroundStyle(Theme.secondary)
                    }
                }
                if articles.count > 1 {
                    PageSection(title: "Précédemment") {
                        ForEach(articles.dropFirst()) { article in
                            DisclosureGroup {
                                text(article).padding(.vertical, 8).frame(maxWidth: .infinity, alignment: .leading)
                            } label: {
                                VStack(alignment: .leading, spacing: 3) {
                                    meta(article)
                                    Text(model.masked(article.headline)).font(.system(.title3, design: .serif, weight: .semibold))
                                    Text(model.masked(article.dek)).foregroundStyle(Theme.secondary)
                                }
                                .padding(.leading, 4)
                            }
                            Hairline()
                        }
                    }
                }
                if !quotes.isEmpty { prices }
                if !articles.isEmpty {
                    Text("Les articles sont rédigés par Claude à partir des titres cités sous chacun. Vérifiez les sources avant toute décision.")
                        .font(.callout).foregroundStyle(Theme.secondary)
                }
            }
            .frame(maxWidth: 680)
            .frame(maxWidth: .infinity)
        }
        .task(id: model.revision) {
            articles = model.load([]) { try store.articles() }
            quotes = model.load([]) { try store.latestQuotes() }
            tickers = model.load([]) { try store.tickers() }
        }
    }

    private var toolbar: some View {
        HStack(spacing: 12) {
            if model.gazetteRunning { ProgressView().controlSize(.small) }
            Text(model.gazetteRunning ? "La Gazette enquête…" : model.gazetteStatus ?? "").foregroundStyle(Theme.secondary)
            Spacer()
            Button("Réglages…") { model.sheet = .gazetteSettings }
            if model.marketKey != nil && !tickers.isEmpty {
                Button("Vérifier") { Task { await model.checkGazette() } }.disabled(model.gazetteRunning)
            }
        }
    }

    private var setup: some View {
        PageSection(title: "Activer la Gazette") {
            Text("La Gazette suit le cours de vos lignes et explique les mouvements de 3 % ou plus. Sans clé, l'app ne se connecte à rien.")
            Text("Twelve Data fournit les cours : l'offre gratuite couvre les actions américaines, les places européennes demandent une offre payante.")
            Text("Les articles peuvent être écrits avec votre abonnement Claude, par Claude Code, ou avec une clé de l'API Claude.")
            Button("Configurer…") { model.sheet = .gazetteSettings }.buttonStyle(.borderedProminent)
        }
    }

    private var noTickers: some View {
        PageSection(title: "Aucune valeur à suivre") {
            Text("La Gazette suit les positions qui ont un symbole boursier, comme AAPL ou AIR:XPAR.")
            Button("Ajouter des positions") { model.section = .accounts }.buttonStyle(.link)
        }
    }

    private func meta(_ article: Article) -> some View {
        HStack(spacing: 6) {
            Text("\(Format.day(article.date)) ·").foregroundStyle(Theme.secondary)
            Text(article.symbol).fontWeight(.semibold)
            change(article.changePct)
            if article.impact != 0 {
                Text("· votre ligne \(article.impact > 0 ? "+" : "−")\(model.short(abs(article.impact)))").foregroundStyle(Theme.secondary)
            }
        }
        .font(.callout)
    }

    private func change(_ percent: Double) -> some View {
        Text(Format.change(percent)).fontWeight(.semibold).monospacedDigit()
            .foregroundStyle(percent > 0 ? Theme.income : percent < 0 ? Theme.expense : Theme.secondary)
    }

    private func text(_ article: Article) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            ForEach(Array(model.masked(article.body).components(separatedBy: "\n\n").enumerated()), id: \.offset) { _, paragraph in
                Text(linked(paragraph, article.sources)).font(.title3).lineSpacing(3).fixedSize(horizontal: false, vertical: true)
            }
            if !article.explained {
                Text("Aucune actualité publiée n'explique ce mouvement.").font(.callout).foregroundStyle(Theme.secondary)
            }
            if !article.sources.isEmpty {
                Text("Sources").font(.callout.weight(.semibold)).foregroundStyle(Theme.secondary)
                ForEach(Array(article.sources.enumerated()), id: \.offset) { index, source in
                    HStack(alignment: .firstTextBaseline, spacing: 6) {
                        Text("\(index + 1).").monospacedDigit()
                        if let link = source.link { Link(source.title, destination: link) } else { Text(source.title) }
                        if let publisher = source.publisher { Text("· \(publisher)") }
                    }
                    .font(.callout).foregroundStyle(Theme.secondary)
                }
            }
        }
        .textSelection(.enabled)
    }

    /// Turns each `[n]` into a small link to its source.
    private func linked(_ paragraph: String, _ sources: [Headline]) -> AttributedString {
        var result = AttributedString()
        var rest = paragraph[...]
        while let match = rest.firstMatch(of: #/\[(\d+)\]/#) {
            result += AttributedString(String(rest[..<match.range.lowerBound]))
            if let number = Int(match.output.1), sources.indices.contains(number - 1) {
                var mark = AttributedString(String(number))
                mark.font = .caption
                mark.baselineOffset = 5
                mark.link = sources[number - 1].link
                result += mark
            }
            rest = rest[match.range.upperBound...]
        }
        return result + AttributedString(String(rest))
    }

    private var prices: some View {
        PageSection(title: "Vos valeurs") {
            ForEach(quotes, id: \.symbol) { quote in
                HStack {
                    VStack(alignment: .leading, spacing: 1) {
                        Text(quote.symbol).fontWeight(.medium)
                        Text([tickers.first { $0.symbol == quote.symbol }?.name, Format.day(quote.date)].compactMap { $0 }.joined(separator: " · "))
                            .font(.caption).foregroundStyle(Theme.secondary)
                    }
                    Spacer()
                    Text(Format.price(quote.close, currency: quote.currency)).monospacedDigit()
                    change(quote.changePct).frame(width: 90, alignment: .trailing)
                }
                Hairline()
            }
        }
    }
}
