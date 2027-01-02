import Charts
import SwiftUI
import TrackerCore

struct NetWorthView: View {
    @EnvironmentObject private var model: AppModel
    let store: Store
    @State private var now = NetWorth(assets: 0, liabilities: 0)
    @State private var snapshots: [NetWorthSnapshot] = []
    @State private var accounts: [Account] = []

    var body: some View {
        Page {
            PageSection(title: "Aujourd'hui") {
                Money(now.total).font(.system(size: 52, weight: .medium, design: .serif))
                HStack(spacing: 40) {
                    figure("Actifs", now.assets)
                    figure("Passifs", now.liabilities)
                    Spacer()
                    Button("Enregistrer un relevé") { model.perform { try store.takeNetWorthSnapshot(date: model.today) } }
                        .disabled(accounts.isEmpty)
                }
            }
            PageSection(title: "Évolution") {
                if snapshots.count < 2 {
                    Text("Enregistrez au moins deux relevés, à des dates différentes, pour voir l'évolution.").foregroundStyle(Theme.secondary)
                } else {
                    Chart(snapshots) {
                        LineMark(x: .value("Date", Day.date(from: $0.date) ?? .now), y: .value("Patrimoine", Double($0.total) / 100))
                            .foregroundStyle(Theme.series)
                        PointMark(x: .value("Date", Day.date(from: $0.date) ?? .now), y: .value("Patrimoine", Double($0.total) / 100))
                            .foregroundStyle(Theme.series).symbolSize(20)
                    }
                    .chartYScale(domain: .automatic(includesZero: false))
                    .moneyAxis(hidden: model.hidesAmounts)
                    .frame(height: 240)
                }
            }
            if now.assets > 0 {
                PageSection(title: "Répartition des actifs") {
                    ForEach(shares, id: \.type) { share in
                        HStack(spacing: 12) {
                            Text(share.type.title).frame(width: 130, alignment: .leading)
                            GeometryReader { geometry in
                                Capsule().fill(Theme.series).frame(width: max(3, geometry.size.width * share.ratio))
                            }
                            .frame(height: 8).accessibilityHidden(true)
                            Text(Format.percent(share.ratio)).monospacedDigit().frame(width: 50, alignment: .trailing)
                            Money(share.value).frame(width: 120, alignment: .trailing)
                        }
                        .accessibilityElement(children: .combine)
                    }
                }
            }
            if !snapshots.isEmpty {
                PageSection(title: "Relevés") {
                    ForEach(snapshots.reversed()) { snapshot in
                        HStack {
                            Text(Format.day(snapshot.date))
                            Spacer()
                            Money(snapshot.total)
                            Button { model.perform { try store.deleteNetWorthSnapshot(snapshot.id) } } label: { Image(systemName: "trash") }
                                .buttonStyle(.borderless).accessibilityLabel("Supprimer le relevé du \(Format.day(snapshot.date))")
                        }
                        Hairline()
                    }
                }
            }
        }
        .task(id: model.revision) {
            now = model.load(now) { try store.netWorth() }
            snapshots = model.load([]) { try store.netWorthSnapshots() }
            accounts = model.load([]) { try store.accounts() }
        }
    }

    private struct Share {
        var type: AccountType
        var value: Int
        var ratio: Double
    }

    private var shares: [Share] {
        let assets = accounts.filter { $0.isActive && $0.kind == .asset && $0.value > 0 }
        var totals: [AccountType: Int] = [:]
        for account in assets { totals[account.type, default: 0] += account.value }
        return totals
            .map { Share(type: $0.key, value: $0.value, ratio: Double($0.value) / Double(now.assets)) }
            .sorted { $0.value > $1.value }
    }

    private func figure(_ title: String, _ cents: Int) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(.callout).foregroundStyle(Theme.secondary)
            Money(cents).font(.system(size: 20, weight: .medium, design: .serif))
        }
    }
}

struct AccountsView: View {
    @EnvironmentObject private var model: AppModel
    let store: Store
    @State private var accounts: [Account] = []
    @State private var toDelete: Account?
    @State private var holdings: [Int: [Holding]] = [:]
    @State private var holdingToDelete: Holding?

    var body: some View {
        Page {
            HStack {
                Spacer()
                if accounts.contains(where: { $0.isActive && !$0.isTracked }) { Button("Virement…") { model.sheet = .transfer } }
                Button("Ajouter un compte") { model.sheet = .account(nil) }
            }
            if accounts.isEmpty {
                ContentUnavailableView("Aucun compte", systemImage: "building.columns",
                                       description: Text("Ajoutez un solde bancaire, un compte-titres ou un prêt pour suivre votre patrimoine."))
            }
            ForEach(AccountKind.allCases) { kind in
                let group = accounts.filter { $0.kind == kind }
                if !group.isEmpty {
                    PageSection(title: kind == .asset ? "Ce que vous avez" : "Ce que vous devez") {
                        ForEach(group) { account in
                            row(account)
                            if account.isTracked { positions(account) }
                            Hairline()
                        }
                    }
                }
            }
        }
        .task(id: model.revision) {
            accounts = model.load([]) { try store.accounts() }
            holdings = Dictionary(grouping: model.load([]) { try store.holdings() }, by: \.accountId)
        }
        .confirmationDialog("Supprimer « \(toDelete?.name ?? "") » ?",
                            isPresented: Binding(get: { toDelete != nil }, set: { if !$0 { toDelete = nil } }), presenting: toDelete) { account in
            Button("Supprimer", role: .destructive) { model.perform { try store.deleteAccount(account.id) } }
        } message: { _ in Text("Ses positions et son historique sont supprimés aussi.") }
        .confirmationDialog("Supprimer « \(holdingToDelete?.name ?? "") » ?",
                            isPresented: Binding(get: { holdingToDelete != nil }, set: { if !$0 { holdingToDelete = nil } }),
                            presenting: holdingToDelete) { holding in
            Button("Supprimer", role: .destructive) { model.perform { try store.deleteHolding(holding) } }
        } message: { _ in Text("La valeur du compte est recalculée sans cette position.") }
    }

    private func positions(_ account: Account) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            ForEach(holdings[account.id] ?? []) { holding in
                HStack(spacing: 14) {
                    VStack(alignment: .leading, spacing: 1) {
                        Text(holding.name)
                        Text([holding.symbol, holding.quantity.map { "\(Format.quantity($0)) parts" }].compactMap { $0 }.joined(separator: " · "))
                            .font(.caption).foregroundStyle(Theme.secondary)
                    }
                    Spacer()
                    if let gain = holding.gain, let cost = holding.costBasis, cost > 0 {
                        Text("\(gain < 0 ? "−" : "+")\(model.short(abs(gain))) (\(Format.change(Double(gain) / Double(cost) * 100)))")
                            .font(.callout).monospacedDigit().foregroundStyle(gain < 0 ? Theme.expense : Theme.income)
                    }
                    Money(holding.value).frame(width: 110, alignment: .trailing)
                    Menu {
                        Button("Modifier…") { model.sheet = .holding(account, holding) }
                        Button("Supprimer…", role: .destructive) { holdingToDelete = holding }
                    } label: { Image(systemName: "ellipsis.circle") }
                    .menuStyle(.borderlessButton).menuIndicator(.hidden).fixedSize()
                    .accessibilityLabel("Actions pour \(holding.name)")
                }
            }
            Button("Ajouter une position") { model.sheet = .holding(account, nil) }.buttonStyle(.link)
        }
        .padding(.leading, 24)
    }

    private func row(_ account: Account) -> some View {
        HStack(spacing: 14) {
            VStack(alignment: .leading, spacing: 2) {
                Text(account.name)
                Text([account.type.title, account.institution, account.isTracked ? "suivi par positions" : nil, account.isActive ? nil : "inactif"]
                    .compactMap { $0 }.joined(separator: " · "))
                    .font(.caption).foregroundStyle(Theme.secondary)
            }
            Spacer()
            Money(account.value).font(.system(.title3, design: .serif))
            Menu {
                if !account.isTracked { Button("Rapprocher le solde…") { model.sheet = .reconcile(account) } }
                Button("Modifier…") { model.sheet = .account(account) }
                Divider()
                Button("Supprimer…", role: .destructive) { toDelete = account }
            } label: { Image(systemName: "ellipsis.circle") }
            .menuStyle(.borderlessButton).menuIndicator(.hidden).fixedSize()
            .accessibilityLabel("Actions pour \(account.name)")
        }
        .opacity(account.isActive ? 1 : 0.6)
    }
}
