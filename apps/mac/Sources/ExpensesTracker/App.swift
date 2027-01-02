import SwiftUI
import TrackerCore

@main
struct ExpensesTrackerApp: App {
    @StateObject private var model = AppModel()

    var body: some Scene {
        Window("Expenses Tracker", id: "main") {
            RootView()
                .environmentObject(model)
                .frame(minWidth: 940, minHeight: 620)
        }
        .defaultSize(width: 1180, height: 780)
        .commands {
            CommandGroup(replacing: .newItem) {
                Button("Nouvelle transaction") { model.sheet = .transaction(nil) }
                    .keyboardShortcut("n")
                    .disabled(model.store == nil)
            }
            CommandGroup(replacing: .importExport) {
                Button("Importer un relevé bancaire…") { model.section = .bankImport }
                Button("Importer les données de la version web…") { model.section = .data }
                Divider()
                Button("Sauvegarder maintenant") { model.backupNow() }
                Button("Afficher les données dans le Finder") { model.revealData() }
            }
            CommandGroup(after: .sidebar) {
                Button(model.hidesAmounts ? "Afficher les montants" : "Masquer les montants") { model.hidesAmounts.toggle() }
                    .keyboardShortcut("h", modifiers: [.command, .shift])
            }
        }
    }
}

enum AppSection: String, CaseIterable, Identifiable {
    case home, transactions, budgets, recurring, stats, recap, netWorth, accounts, transfers, investments, gazette, categories, bankImport, data
    var id: Self { self }

    var title: String {
        switch self {
        case .home: "Accueil"
        case .transactions: "Transactions"
        case .budgets: "Budgets"
        case .recurring: "Récurrents"
        case .stats: "Stats"
        case .recap: "Bilan du mois"
        case .netWorth: "Patrimoine net"
        case .accounts: "Comptes"
        case .transfers: "Virements"
        case .investments: "Investissements"
        case .gazette: "La Gazette"
        case .categories: "Catégories"
        case .bankImport: "Importer un relevé"
        case .data: "Données"
        }
    }

    var symbol: String {
        switch self {
        case .home: "house"
        case .transactions: "arrow.left.arrow.right"
        case .budgets: "target"
        case .recurring: "repeat"
        case .stats: "chart.bar"
        case .recap: "doc.text"
        case .netWorth: "chart.line.uptrend.xyaxis"
        case .accounts: "building.columns"
        case .transfers: "arrow.left.arrow.right.circle"
        case .investments: "chart.xyaxis.line"
        case .gazette: "newspaper"
        case .categories: "tag"
        case .bankImport: "square.and.arrow.down"
        case .data: "externaldrive"
        }
    }
}

struct RootView: View {
    @EnvironmentObject private var model: AppModel
    @Environment(\.scenePhase) private var scenePhase

    private let groups: [(String, [AppSection])] = [
        ("Argent", [.home, .transactions, .budgets, .recurring, .stats, .recap]),
        ("Patrimoine", [.netWorth, .accounts, .transfers, .investments, .gazette]),
        ("Outils", [.categories, .bankImport, .data]),
    ]

    var body: some View {
        if let store = model.store {
            NavigationSplitView {
                List(selection: $model.section) {
                    ForEach(groups, id: \.0) { group in
                        Section(group.0) {
                            ForEach(group.1) { Label($0.title, systemImage: $0.symbol).tag($0) }
                        }
                    }
                }
                .navigationSplitViewColumnWidth(min: 190, ideal: 210)
            } detail: {
                detail(store)
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .background(Theme.paper)
                    .navigationTitle((model.section ?? .home).title)
                    .toolbar {
                        ToolbarItemGroup(placement: .primaryAction) {
                            Button { model.hidesAmounts.toggle() } label: {
                                Label(model.hidesAmounts ? "Afficher les montants" : "Masquer les montants",
                                      systemImage: model.hidesAmounts ? "eye.slash" : "eye")
                            }
                            Button { model.sheet = .transaction(nil) } label: { Label("Nouvelle transaction", systemImage: "plus") }
                        }
                    }
            }
            .tint(Theme.link)
            .sheet(item: $model.sheet) { sheet in
                switch sheet {
                case .transaction(let item): TransactionForm(store: store, item: item)
                case .rule(let item): RuleForm(store: store, item: item)
                case .category(let item): CategoryForm(store: store, item: item)
                case .account(let item): AccountForm(store: store, item: item)
                case .reconcile(let item): ReconcileForm(store: store, account: item)
                case .holding(let account, let item): HoldingForm(store: store, account: account, item: item)
                case .transfer: TransferForm(store: store)
                case .investment: InvestmentForm(store: store)
                case .split(let item): SplitForm(store: store, item: item)
                case .gazetteSettings: GazetteForm()
                }
            }
            .alert(model.notice?.title ?? "", isPresented: Binding(get: { model.notice != nil }, set: { if !$0 { model.notice = nil } })) {
                Button("OK") {}
            } message: { Text(model.notice?.message ?? "") }
            .onChange(of: scenePhase) { _, phase in if phase == .active { model.startDay() } }
        } else {
            ContentUnavailableView("Impossible d'ouvrir vos données", systemImage: "externaldrive.badge.xmark",
                                   description: Text(model.openError ?? ""))
        }
    }

    @ViewBuilder private func detail(_ store: Store) -> some View {
        switch model.section ?? .home {
        case .home: HomeView(store: store)
        case .transactions: TransactionsView(store: store)
        case .budgets: BudgetsView(store: store)
        case .recurring: RecurringView(store: store)
        case .stats: StatsView(store: store)
        case .recap: RecapView(store: store)
        case .netWorth: NetWorthView(store: store)
        case .accounts: AccountsView(store: store)
        case .transfers: TransfersView(store: store)
        case .investments: InvestmentsView(store: store)
        case .gazette: GazetteView(store: store)
        case .categories: CategoriesView(store: store)
        case .bankImport: BankImportView(store: store)
        case .data: DataView(store: store)
        }
    }
}
