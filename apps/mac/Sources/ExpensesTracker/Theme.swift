import AppKit
import SwiftUI
import TrackerCore

/// "Money pages": salmon paper and ink by day, a warm night edition after dark.
/// Values come from DESIGN.md.
enum Theme {
    static let paper = dynamic(0xfff1e5, 0x1a1714)
    static let raised = dynamic(0xfff8f2, 0x2a2520)
    static let ink = dynamic(0x33302e, 0xf2e6da)
    static let secondary = dynamic(0x66605c, 0xb3a79b)
    static let link = dynamic(0x0f5499, 0x8cb8ec)
    static let income = dynamic(0x0a6b45, 0x5fcb95)
    static let expense = dynamic(0xa50e3f, 0xff8aa6)
    static let warning = dynamic(0x9a4a00, 0xf0a65a)
    static let hairline = dynamic(0xe6d9ce, 0x3a332d)
    static let series = dynamic(0x2867b2, 0x5b9be6)

    /// Category presets: the chart palette of DESIGN.md.
    static let palette = ["#2867b2", "#d3602b", "#008c80", "#a98000", "#c24d7c", "#4f8c1e", "#7058c4", "#c73b3b"]

    private static func dynamic(_ light: Int, _ dark: Int) -> Color {
        Color(nsColor: NSColor(name: nil) { $0.bestMatch(from: [.aqua, .darkAqua]) == .darkAqua ? rgb(dark) : rgb(light) })
    }

    private static func rgb(_ hex: Int) -> NSColor {
        NSColor(srgbRed: CGFloat(hex >> 16 & 255) / 255, green: CGFloat(hex >> 8 & 255) / 255, blue: CGFloat(hex & 255) / 255, alpha: 1)
    }

    static func color(_ hex: String?) -> Color {
        guard let hex, hex.hasPrefix("#"), hex.count == 7, let value = Int(hex.dropFirst(), radix: 16) else { return secondary }
        return Color(nsColor: rgb(value))
    }
}

enum Format {
    static let locale = Locale(identifier: "fr_FR")

    static func money(_ cents: Int) -> String {
        (Double(cents) / 100).formatted(.currency(code: "EUR").locale(locale))
    }

    static func moneyShort(_ cents: Int) -> String {
        (Double(cents) / 100).formatted(.currency(code: "EUR").precision(.fractionLength(0)).locale(locale))
    }

    /// For editing: `1234,5` with no currency sign.
    static func plain(_ cents: Int) -> String {
        (Double(cents) / 100).formatted(.number.grouping(.never).precision(.fractionLength(0...2)).locale(locale))
    }

    static func day(_ day: String) -> String {
        Day.date(from: day)?.formatted(Date.FormatStyle(locale: locale).day().month(.abbreviated).year()) ?? day
    }

    static func month(_ month: String, short: Bool = false) -> String {
        guard let date = Day.date(from: month + "-01") else { return month }
        let style = Date.FormatStyle(locale: locale)
        return short ? date.formatted(style.month(.abbreviated)) : date.formatted(style.month(.wide).year())
    }

    static func monthName(_ month: String) -> String {
        Day.date(from: month + "-01")?.formatted(Date.FormatStyle(locale: locale).month(.wide)) ?? month
    }

    /// A move in percent, signed: `−3,42 %`.
    static func change(_ percent: Double) -> String {
        let sign = percent > 0 ? "+" : percent < 0 ? "−" : ""
        return sign + abs(percent).formatted(.number.precision(.fractionLength(2)).locale(locale)) + "\u{00A0}%"
    }

    static func price(_ value: Double, currency: String?) -> String {
        guard let currency else { return value.formatted(.number.precision(.fractionLength(2)).locale(locale)) }
        return value.formatted(.currency(code: currency).locale(locale))
    }

    static func quantity(_ value: Double) -> String { value.formatted(.number.precision(.fractionLength(0...8)).locale(locale)) }

    static func percent(_ ratio: Double) -> String {
        ratio.formatted(.percent.precision(.fractionLength(0)).locale(locale))
    }
}

/// An amount, hidden when the user masks amounts.
struct Money: View {
    @EnvironmentObject private var model: AppModel
    let cents: Int
    var type: FlowType?

    init(_ cents: Int, type: FlowType? = nil) {
        self.cents = cents
        self.type = type
    }

    var body: some View {
        Text(model.hidesAmounts ? "•••• €" : sign + Format.money(cents))
            .foregroundStyle(type == .income ? Theme.income : type == .expense ? Theme.expense : Theme.ink)
            .monospacedDigit()
            .accessibilityLabel(model.hidesAmounts ? "Montant masqué" : sign + Format.money(cents))
    }

    private var sign: String { type == .income ? "+" : type == .expense ? "−" : "" }
}

/// A section of the page: an ink rule, then a serif headline.
struct PageSection<Content: View>: View {
    let title: String
    @ViewBuilder let content: Content

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Rectangle().fill(Theme.ink).frame(height: 2)
            Text(title).font(.system(.title3, design: .serif, weight: .semibold)).accessibilityAddTraits(.isHeader)
            content
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

struct Hairline: View {
    var body: some View { Rectangle().fill(Theme.hairline).frame(height: 1) }
}

struct CategoryDot: View {
    let color: String?
    var body: some View { Circle().fill(Theme.color(color)).frame(width: 9, height: 9).accessibilityHidden(true) }
}

struct Meter: View {
    let ratio: Double
    var body: some View {
        GeometryReader { geometry in
            ZStack(alignment: .leading) {
                Capsule().fill(Theme.hairline)
                Capsule().fill(ratio > 1 ? Theme.expense : ratio > 0.8 ? Theme.warning : Theme.ink)
                    .frame(width: geometry.size.width * min(max(ratio, 0), 1))
            }
        }
        .frame(height: 6)
        .accessibilityElement()
        .accessibilityLabel("Consommé")
        .accessibilityValue(Format.percent(ratio))
    }
}

/// A scrolling page with the app's margins.
struct Page<Content: View>: View {
    @ViewBuilder let content: Content
    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 28) { content }
                .frame(maxWidth: 980, alignment: .leading)
                .padding(28)
                .frame(maxWidth: .infinity)
        }
        .foregroundStyle(Theme.ink)
    }
}

extension FlowType {
    var title: String { self == .income ? "Revenu" : "Dépense" }
}

extension Frequency {
    var title: String {
        switch self {
        case .weekly: "Hebdomadaire"
        case .monthly: "Mensuel"
        case .yearly: "Annuel"
        }
    }
}

extension AccountKind {
    var title: String { self == .asset ? "Actif" : "Passif" }
}

extension AccountType {
    var title: String {
        switch self {
        case .cash: "Espèces"
        case .checking: "Compte courant"
        case .savings: "Épargne"
        case .brokerage: "Compte-titres"
        case .retirement: "Retraite"
        case .realEstate: "Immobilier"
        case .crypto: "Crypto"
        case .vehicle: "Véhicule"
        case .loan: "Prêt"
        case .creditCard: "Carte de crédit"
        case .other: "Autre"
        }
    }
}
