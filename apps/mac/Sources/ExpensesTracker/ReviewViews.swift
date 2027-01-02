import Charts
import SwiftUI
import TrackerCore

/// A label and its figure, side by side with others.
private struct Figure: View {
    let title: String
    let cents: Int
    var type: FlowType?

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(.callout).foregroundStyle(Theme.secondary)
            Money(cents, type: type).font(.system(size: 24, weight: .medium, design: .serif))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }
}

/// A category, its share of the spending and its amount.
private struct ShareRow: View {
    let category: CategoryTotal
    let share: Double
    var note: Text?

    var body: some View {
        VStack(spacing: 6) {
            HStack(spacing: 8) {
                CategoryDot(color: category.color)
                Text(category.name ?? "Sans catégorie").lineLimit(1)
                Spacer()
                Money(category.total).fontWeight(.medium)
            }
            HStack(spacing: 12) {
                GeometryReader { geometry in
                    Capsule().fill(Theme.series).frame(width: max(3, geometry.size.width * share))
                }
                .frame(height: 6).accessibilityHidden(true)
                HStack(spacing: 4) {
                    Text(Format.percent(share)).foregroundStyle(Theme.secondary)
                    note
                }
                .font(.callout).monospacedDigit().frame(width: 150, alignment: .trailing)
            }
        }
        .padding(.vertical, 3)
        .accessibilityElement(children: .combine)
    }
}

struct StatsView: View {
    @EnvironmentObject private var model: AppModel
    let store: Store
    @State private var year = 0
    @State private var month = ""
    @State private var months: [MonthSummary] = []
    @State private var categories: [CategoryTotal] = []
    @State private var pointed: String?

    private var shownYear: Int { year == 0 ? Int(model.today.prefix(4))! : year }
    private var shownMonth: String { month.isEmpty ? model.month : month }

    var body: some View {
        Page {
            PageSection(title: "Tendances de l'année") {
                HStack {
                    Text(headline).foregroundStyle(Theme.secondary)
                    Spacer()
                    stepper
                }
                if income == 0 && spent == 0 {
                    ContentUnavailableView("Aucune donnée en \(String(shownYear))", systemImage: "chart.bar")
                } else {
                    HStack(alignment: .top, spacing: 24) {
                        Figure(title: "Revenus", cents: income)
                        Figure(title: "Dépensé", cents: spent)
                        Figure(title: "Épargne nette", cents: income - spent)
                    }
                    chart
                    caption
                }
            }
            PageSection(title: "Répartition par catégorie") {
                HStack {
                    Text(breakdownHeadline).foregroundStyle(Theme.secondary)
                    Spacer()
                    MonthStepper(month: Binding(get: { shownMonth }, set: { month = $0 }))
                }
                ForEach(categories, id: \.self) { ShareRow(category: $0, share: share($0)) }
            }
        }
        .task(id: "\(model.revision) \(shownYear)") {
            months = model.load([]) { try store.monthSummaries(from: "\(shownYear)-01", to: "\(shownYear)-12") }
        }
        .task(id: "\(model.revision) \(shownMonth)") {
            categories = model.load([]) { try store.categoryTotals(month: shownMonth) }
        }
    }

    private var income: Int { months.reduce(0) { $0 + $1.income } }
    private var spent: Int { months.reduce(0) { $0 + $1.expenses } }

    private var headline: String {
        let net = income - spent
        if income == 0 && spent == 0 { return "" }
        if net >= 0 && income > 0 { return "Vous avez épargné \(Format.percent(Double(net) / Double(income))) de vos revenus en \(shownYear)." }
        return "Vous avez dépensé plus que vos revenus en \(shownYear)."
    }

    private var breakdownHeadline: String {
        guard let first = categories.first else { return "Aucune dépense ce mois-là." }
        return "\(first.name ?? "Sans catégorie") est votre plus grosse dépense : \(Format.percent(share(first))) du total."
    }

    private func share(_ category: CategoryTotal) -> Double {
        Double(category.total) / Double(max(categories.reduce(0) { $0 + $1.total }, 1))
    }

    private var stepper: some View {
        HStack(spacing: 4) {
            Button { year = shownYear - 1 } label: { Image(systemName: "chevron.left") }.accessibilityLabel("Année précédente")
            Text(String(shownYear)).font(.system(.headline, design: .serif)).frame(minWidth: 60)
            Button { year = shownYear + 1 } label: { Image(systemName: "chevron.right") }.accessibilityLabel("Année suivante")
        }
        .buttonStyle(.borderless)
    }

    private func label(_ month: MonthSummary) -> String { Format.month(month.month, short: true) }

    private var chart: some View {
        Chart(months) { month in
            BarMark(x: .value("Mois", label(month)), y: .value("Montant", Double(month.income) / 100))
                .foregroundStyle(by: .value("Type", "Revenus")).position(by: .value("Type", "Revenus"))
            BarMark(x: .value("Mois", label(month)), y: .value("Montant", Double(month.expenses) / 100))
                .foregroundStyle(by: .value("Type", "Dépenses")).position(by: .value("Type", "Dépenses"))
        }
        .chartForegroundStyleScale(["Revenus": Theme.income, "Dépenses": Theme.expense])
        .chartXSelection(value: $pointed)
        .moneyAxis(hidden: model.hidesAmounts)
        .frame(height: 230)
    }

    @ViewBuilder private var caption: some View {
        if let month = months.first(where: { label($0) == pointed }) {
            HStack(spacing: 12) {
                Text(Format.month(month.month)).fontWeight(.medium)
                Money(month.income, type: .income)
                Money(month.expenses, type: .expense)
            }
            .font(.callout)
        } else {
            Text("Survolez un mois pour lire ses montants.").font(.callout).foregroundStyle(Theme.secondary)
        }
    }
}

struct RecapView: View {
    @EnvironmentObject private var model: AppModel
    let store: Store
    @State private var month = ""
    @State private var recap: Recap?

    /// Opens on the last complete month.
    private var shown: String { month.isEmpty ? Day.adding(months: -1, toMonth: model.month) : month }

    var body: some View {
        Page {
            VStack(alignment: .leading, spacing: 28) {
                HStack {
                    if shown == model.month { Text("Mois en cours : chiffres à date").foregroundStyle(Theme.warning) }
                    Spacer()
                    MonthStepper(month: Binding(get: { shown }, set: { month = $0 }), latest: model.month)
                }
                if let recap { article(recap) }
            }
            .frame(maxWidth: 680)
            .frame(maxWidth: .infinity)
        }
        .task(id: "\(model.revision) \(shown)") { recap = model.load(nil) { try store.recap(month: shown) } }
    }

    @ViewBuilder private func article(_ recap: Recap) -> some View {
        VStack(alignment: .leading, spacing: 14) {
            Rectangle().fill(Theme.ink).frame(height: 2)
            Text(headline(recap)).font(.system(size: 34, weight: .semibold, design: .serif))
                .fixedSize(horizontal: false, vertical: true).accessibilityAddTraits(.isHeader)
            let lede = lede(recap)
            if !lede.isEmpty { Text(lede).font(.title3).foregroundStyle(Theme.secondary).fixedSize(horizontal: false, vertical: true) }
            if recap.kind != .empty {
                Hairline()
                HStack(alignment: .top, spacing: 24) {
                    Figure(title: "Rentrées", cents: recap.income, type: .income)
                    Figure(title: "Sorties", cents: recap.expenses, type: .expense)
                }
                Hairline()
            }
        }
        if !recap.categories.isEmpty {
            PageSection(title: "Où est passé l'argent") {
                ForEach(recap.categories.prefix(6), id: \.self) { line in
                    ShareRow(category: line.category, share: line.share, note: note(line, recap))
                }
            }
        }
        if !recap.biggest.isEmpty {
            PageSection(title: "Les plus gros achats") {
                ForEach(recap.biggest) { item in
                    Button { model.sheet = .transaction(item) } label: {
                        HStack {
                            VStack(alignment: .leading, spacing: 1) {
                                Text(item.description ?? "Sans titre").lineLimit(1)
                                Text([Format.day(item.date), item.categoryName].compactMap { $0 }.joined(separator: " · "))
                                    .font(.caption).foregroundStyle(Theme.secondary)
                            }
                            Spacer()
                            Money(item.amount).fontWeight(.medium)
                        }
                        .contentShape(Rectangle())
                    }
                    .buttonStyle(.plain).help("Modifier cette transaction")
                    Hairline()
                }
            }
        }
        if recap.budgetCount > 0 {
            PageSection(title: "Budgets") {
                Text(budgets(recap)).fixedSize(horizontal: false, vertical: true)
                Text("Comparé aux montants de budget actuels.").font(.callout).foregroundStyle(Theme.secondary)
            }
        }
        if let change = recap.netWorthChange, let end = recap.netWorthEnd {
            PageSection(title: "Patrimoine") {
                Text("\(change < 0 ? "−" : "+")\(model.short(abs(change))) sur le mois, pour atteindre \(model.short(end)).")
            }
        }
    }

    private func headline(_ recap: Recap) -> String {
        switch recap.kind {
        case .empty: "Rien d'enregistré ce mois-ci"
        case .saved: "Vous avez gardé \(model.short(recap.net)) sur les \(model.short(recap.income)) rentrés"
        case .overspent: "Les dépenses ont dépassé les rentrées de \(model.short(-recap.net))"
        }
    }

    private func lede(_ recap: Recap) -> String {
        guard recap.kind != .empty else { return "" }
        var sentences: [String] = []
        if let rate = recap.savingsRate, recap.kind == .saved { sentences.append("Soit \(Format.percent(rate)) des rentrées.") }
        if let change = recap.spendChange {
            let before = Format.monthName(Day.adding(months: -1, toMonth: recap.month))
            sentences.append(abs(change) < 0.01
                ? "Les dépenses sont restées au niveau du mois précédent (\(before))."
                : "Les dépenses ont \(change > 0 ? "augmenté" : "baissé") de \(Format.percent(abs(change))) par rapport au mois précédent (\(before)).")
        }
        var movers: [String] = []
        if let up = recap.riser {
            movers.append("\(up.category.name ?? "Sans catégorie") a le plus augmenté (+\(model.short(up.change ?? up.category.total)))")
        }
        if let down = recap.faller { movers.append("\(down.category.name ?? "Sans catégorie") a le plus baissé (−\(model.short(-(down.change ?? 0))))") }
        if !movers.isEmpty { sentences.append(movers.joined(separator: " ; ") + ".") }
        return sentences.joined(separator: " ")
    }

    private func note(_ line: Recap.Line, _ recap: Recap) -> Text? {
        guard let change = line.change else {
            return recap.spendChange == nil ? nil : Text("· nouveau").foregroundStyle(Theme.secondary)
        }
        guard abs(change) >= 100 else { return nil }
        return Text("· \(change > 0 ? "+" : "−")\(model.short(abs(change)))").foregroundStyle(change > 0 ? Theme.expense : Theme.income)
    }

    private func budgets(_ recap: Recap) -> String {
        let kept = recap.budgetCount - recap.overruns.count
        let over = recap.overruns.map { "\($0.name) (+\(model.short($0.by)))" }.joined(separator: ", ")
        return "\(kept) budget\(kept > 1 ? "s" : "") tenu\(kept > 1 ? "s" : "") sur \(recap.budgetCount)." + (over.isEmpty ? "" : " Dépassés : \(over).")
    }
}
