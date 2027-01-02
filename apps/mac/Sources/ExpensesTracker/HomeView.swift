import Charts
import SwiftUI
import TrackerCore

struct HomeView: View {
    @EnvironmentObject private var model: AppModel
    let store: Store
    @State private var data: HomeData?

    var body: some View {
        Page {
            if let data {
                if data.recent.isEmpty && data.netWorth == nil {
                    welcome
                } else {
                    content(data)
                }
            }
        }
        .task(id: model.revision) { data = model.load(data) { try HomeData(store: store, today: model.today) } }
    }

    private var welcome: some View {
        ContentUnavailableView {
            Label("Bienvenue, commençons", systemImage: "book.closed")
        } description: {
            Text("Reprenez les données de la version web, importez un relevé bancaire ou ajoutez une première transaction.")
        } actions: {
            Button("Reprendre les données web") { model.section = .data }.buttonStyle(.borderedProminent)
            Button("Importer un relevé") { model.section = .bankImport }
            Button("Ajouter une transaction") { model.sheet = .transaction(nil) }
        }
        .frame(minHeight: 420)
    }

    @ViewBuilder private func content(_ data: HomeData) -> some View {
        HStack(alignment: .top, spacing: 32) {
            lede(data)
            if let netWorth = data.netWorth {
                PageSection(title: "Patrimoine net") {
                    Money(netWorth.total).font(.system(size: 32, weight: .medium, design: .serif))
                    if data.trend.count > 1 { trend(data.trend) }
                    Button("Voir le détail") { model.section = .netWorth }.buttonStyle(.link)
                }
                .frame(width: 290)
            }
        }
        HStack(alignment: .top, spacing: 32) {
            VStack(alignment: .leading, spacing: 28) {
                pace(data)
                cashFlow(data.months)
                if data.budgets.contains(where: { $0.budget != nil }) { budgets(data) }
            }
            VStack(alignment: .leading, spacing: 28) {
                if !data.upcoming.isEmpty { upcoming(data.upcoming) }
                recent(data.recent)
            }
            .frame(width: 290)
        }
    }

    private func lede(_ data: HomeData) -> some View {
        let now = data.thisMonth
        return VStack(alignment: .leading, spacing: 12) {
            Rectangle().fill(Theme.ink).frame(height: 2)
            Text(now.balance < 0 ? "Vous êtes à" : "Il vous reste").font(.system(.title2, design: .serif))
            Money(now.balance).font(.system(size: 52, weight: .medium, design: .serif)).minimumScaleFactor(0.6).lineLimit(1)
            Text(ledeEnding(data)).font(.system(.title2, design: .serif))
            Hairline()
            HStack(alignment: .top, spacing: 32) {
                flow("Rentrées", now.income, .income)
                flow("Sorties", now.expenses, .expense)
            }
            if now.income > 0 {
                let ratio = Double(now.expenses) / Double(now.income)
                Meter(ratio: ratio)
                Text("\(Format.percent(ratio)) des revenus dépensés").font(.callout).foregroundStyle(Theme.secondary)
            } else {
                Text("Aucun revenu ce mois-ci").font(.callout).foregroundStyle(Theme.secondary)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func ledeEnding(_ data: HomeData) -> String {
        if data.thisMonth.balance < 0 { return "dans le rouge ce mois-ci." }
        let before = data.lastMonth.balance
        guard before > 0 else { return "ce mois-ci." }
        let change = Double(data.thisMonth.balance - before) / Double(before)
        guard abs(change) >= 0.005 else { return "ce mois-ci, comme le mois dernier." }
        return "ce mois-ci, soit \(Format.percent(abs(change))) de \(change > 0 ? "plus" : "moins") que le mois dernier."
    }

    private func flow(_ title: String, _ cents: Int, _ type: FlowType) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(.callout).foregroundStyle(Theme.secondary)
            Money(cents, type: type).font(.system(size: 24, weight: .medium, design: .serif))
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func trend(_ snapshots: [NetWorthSnapshot]) -> some View {
        Chart(snapshots) {
            LineMark(x: .value("Date", Day.date(from: $0.date) ?? .now), y: .value("Patrimoine", Double($0.total) / 100))
                .foregroundStyle(Theme.series)
        }
        .chartXAxis(.hidden).chartYAxis(.hidden)
        .chartYScale(domain: .automatic(includesZero: false))
        .frame(height: 48)
        .accessibilityLabel("Évolution du patrimoine net")
    }

    private func pace(_ data: HomeData) -> some View {
        PageSection(title: "Dépensé ce mois-ci") {
            let spent = data.pace.last ?? 0
            let reference = data.lastPace.isEmpty ? 0 : data.lastPace[min(data.pace.count, data.lastPace.count) - 1]
            Money(spent).font(.system(size: 28, weight: .medium, design: .serif))
            if (data.lastPace.last ?? 0) == 0 {
                Text("Aucune dépense le mois dernier pour comparer").font(.callout).foregroundStyle(Theme.secondary)
            } else if abs(spent - reference) < 100 {
                Text("Au même rythme que le mois dernier").font(.callout).foregroundStyle(Theme.secondary)
            } else {
                let more = spent > reference
                HStack(spacing: 4) {
                    Image(systemName: more ? "arrow.up.right" : "arrow.down.right")
                    Text(model.hidesAmounts ? "••••" : Format.money(abs(spent - reference)))
                    Text("de \(more ? "plus" : "moins") qu'à la même date le mois dernier")
                }
                .font(.callout.weight(.medium)).foregroundStyle(more ? Theme.expense : Theme.income)
            }
            Chart {
                ForEach(Array(data.lastPace.enumerated()), id: \.offset) { index, value in
                    LineMark(x: .value("Jour", index + 1), y: .value("Dépensé", Double(value) / 100), series: .value("Mois", "Mois dernier"))
                        .foregroundStyle(Theme.secondary).lineStyle(StrokeStyle(lineWidth: 1.5, dash: [4, 4]))
                }
                ForEach(Array(data.pace.enumerated()), id: \.offset) { index, value in
                    LineMark(x: .value("Jour", index + 1), y: .value("Dépensé", Double(value) / 100), series: .value("Mois", "Ce mois-ci"))
                        .foregroundStyle(Theme.series).lineStyle(StrokeStyle(lineWidth: 2))
                }
                PointMark(x: .value("Jour", data.pace.count), y: .value("Dépensé", Double(spent) / 100))
                    .foregroundStyle(Theme.series)
            }
            .chartXScale(domain: 1...data.daysInMonth)
            .moneyAxis(hidden: model.hidesAmounts)
            .frame(height: 170)
            Text("Trait plein : ce mois-ci. Pointillés : mois dernier.").font(.caption).foregroundStyle(Theme.secondary)
        }
    }

    private func cashFlow(_ months: [MonthSummary]) -> some View {
        PageSection(title: "Six derniers mois") {
            Chart(months) { month in
                BarMark(x: .value("Mois", Format.month(month.month, short: true)), y: .value("Montant", Double(month.income) / 100))
                    .foregroundStyle(by: .value("Type", "Rentrées")).position(by: .value("Type", "Rentrées"))
                BarMark(x: .value("Mois", Format.month(month.month, short: true)), y: .value("Montant", Double(month.expenses) / 100))
                    .foregroundStyle(by: .value("Type", "Sorties")).position(by: .value("Type", "Sorties"))
            }
            .chartForegroundStyleScale(["Rentrées": Theme.income, "Sorties": Theme.expense])
            .moneyAxis(hidden: model.hidesAmounts)
            .frame(height: 180)
        }
    }

    private func budgets(_ data: HomeData) -> some View {
        PageSection(title: "Budgets du mois") {
            ForEach(data.budgets.filter { $0.budget != nil }.sorted { ratio($0) > ratio($1) }.prefix(4)) { BudgetRow(line: $0) }
            ForEach(data.alerts.prefix(2)) { alert in
                Label {
                    Text(model.hidesAmounts
                        ? "À ce rythme, \(alert.line.categoryName) dépassera son budget."
                        : "À ce rythme, \(alert.line.categoryName) finira le mois vers \(Format.moneyShort(alert.projected)), pour un budget de \(Format.moneyShort(alert.line.budget ?? 0)).")
                } icon: { Image(systemName: "exclamationmark.triangle") }
                .font(.callout).foregroundStyle(Theme.warning)
            }
            Button("Voir tous les budgets") { model.section = .budgets }.buttonStyle(.link)
        }
    }

    private func ratio(_ line: BudgetLine) -> Double { Double(line.spent) / Double(max(line.budget ?? 1, 1)) }

    private func upcoming(_ items: [Occurrence]) -> some View {
        PageSection(title: "À venir") {
            ForEach(items) { item in
                entry(item.rule.description ?? item.rule.categoryName ?? "Sans titre",
                      item.inDays == 1 ? "Demain" : item.inDays < 7 ? "Dans \(item.inDays) jours" : Format.day(item.date),
                      item.rule.amount, item.rule.type, item.rule.categoryColor)
            }
        }
    }

    private func recent(_ items: [TrackerCore.Transaction]) -> some View {
        PageSection(title: "Transactions récentes") {
            ForEach(items) { entry($0.description ?? $0.categoryName ?? "Sans titre", Format.day($0.date), $0.amount, $0.type, $0.categoryColor) }
            Button("Voir toutes les transactions") { model.section = .transactions }.buttonStyle(.link)
        }
    }

    private func entry(_ title: String, _ detail: String, _ cents: Int, _ type: FlowType, _ color: String?) -> some View {
        VStack(spacing: 8) {
            HStack(spacing: 8) {
                CategoryDot(color: color)
                VStack(alignment: .leading, spacing: 1) {
                    Text(title).lineLimit(1)
                    Text(detail).font(.caption).foregroundStyle(Theme.secondary)
                }
                Spacer(minLength: 8)
                Money(cents, type: type).fontWeight(.medium)
            }
            Hairline()
        }
        .accessibilityElement(children: .combine)
    }
}

struct HomeData {
    var thisMonth: MonthSummary
    var lastMonth: MonthSummary
    var months: [MonthSummary]
    var pace: [Int]
    var lastPace: [Int]
    var daysInMonth: Int
    var budgets: [BudgetLine]
    var alerts: [BudgetAlert]
    var upcoming: [Occurrence]
    var recent: [TrackerCore.Transaction]
    var netWorth: NetWorth?
    var trend: [NetWorthSnapshot]

    init(store: Store, today: String) throws {
        let date = Day.parts(today)!
        let month = String(today.prefix(7)), previous = Day.adding(months: -1, toMonth: month)
        let before = Day.parts(previous + "-01")!
        daysInMonth = Day.daysInMonth(year: date.year, month: date.month)
        months = try store.monthSummaries(from: Day.adding(months: -5, toMonth: month), to: month)
        thisMonth = months[5]
        lastMonth = months[4]
        let expenses = try store.transactions(.init(month: month, type: .expense))
        pace = Array(Planning.cumulative(expenses, days: daysInMonth).prefix(date.day))
        lastPace = Planning.cumulative(try store.transactions(.init(month: previous, type: .expense)),
                                       days: Day.daysInMonth(year: before.year, month: before.month))
        if lastPace.count > daysInMonth { lastPace = Array(lastPace.prefix(daysInMonth)) }
        budgets = try store.budgetLines(month: month)
        let rules = try store.recurringRules()
        alerts = Planning.budgetAlerts(budgets, expenses: expenses,
                                       upcoming: Planning.upcoming(rules, today: today, days: daysInMonth - date.day),
                                       day: date.day, daysInMonth: daysInMonth)
        upcoming = Array(Planning.upcoming(rules, today: today, days: 31).prefix(6))
        recent = try store.transactions(limit: 8)
        netWorth = try store.accounts().contains(where: \.isActive) ? store.netWorth() : nil
        trend = Array(try store.netWorthSnapshots().suffix(12))
    }
}

extension View {
    /// Euro labels on the value axis, or none while amounts are hidden.
    func moneyAxis(hidden: Bool) -> some View {
        chartYAxis {
            AxisMarks(position: .trailing) { value in
                AxisGridLine().foregroundStyle(Theme.hairline)
                if !hidden, let euros = value.as(Double.self) {
                    AxisValueLabel { Text(Format.moneyShort(Int(euros * 100))).foregroundStyle(Theme.secondary) }
                }
            }
        }
    }
}
