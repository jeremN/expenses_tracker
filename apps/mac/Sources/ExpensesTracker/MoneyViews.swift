import SwiftUI
import TrackerCore

struct TransactionsView: View {
    @EnvironmentObject private var model: AppModel
    let store: Store
    @State private var filter = TransactionFilter()
    @State private var allMonths = false
    @State private var month = ""
    @State private var rows: [TrackerCore.Transaction] = []
    @State private var categories: [TrackerCore.Category] = []
    @State private var selection: Set<Int> = []
    @State private var toDelete: Set<Int> = []

    private struct Key: Equatable {
        var revision: Int
        var filter: TransactionFilter
    }

    private var active: TransactionFilter {
        var active = filter
        active.month = allMonths ? nil : (month.isEmpty ? model.month : month)
        return active
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 12) {
                MonthStepper(month: Binding(get: { active.month ?? model.month }, set: { month = $0 })).disabled(allMonths)
                Toggle("Tous les mois", isOn: $allMonths)
                Spacer()
                Picker("Type", selection: $filter.type) {
                    Text("Tous les types").tag(FlowType?.none)
                    ForEach(FlowType.allCases) { Text($0.title).tag(FlowType?.some($0)) }
                }
                .labelsHidden().fixedSize()
                Picker("Catégorie", selection: $filter.categoryId) {
                    Text("Toutes les catégories").tag(Int?.none)
                    ForEach(categories) { Text($0.name).tag(Int?.some($0.id)) }
                }
                .labelsHidden().fixedSize()
            }
            .padding(12)

            Table(rows, selection: $selection) {
                TableColumn("Date") { Text(Format.day($0.date)).monospacedDigit() }.width(min: 90, ideal: 100, max: 130)
                TableColumn("Libellé") { row in
                    HStack(spacing: 6) {
                        Text(row.description ?? "Sans titre").lineLimit(1)
                        if row.recurringId != nil { Image(systemName: "repeat").help("Récurrent").foregroundStyle(Theme.secondary) }
                        if row.splitGroup != nil { Image(systemName: "square.split.2x1").help("Répartie").foregroundStyle(Theme.secondary) }
                    }
                }
                TableColumn("Catégorie") { row in
                    if let name = row.categoryName {
                        HStack(spacing: 6) { CategoryDot(color: row.categoryColor); Text(name).lineLimit(1) }
                    } else {
                        Text("Aucune").foregroundStyle(Theme.secondary)
                    }
                }
                .width(min: 110, ideal: 160)
                TableColumn("Montant") { Money($0.amount, type: $0.type).frame(maxWidth: .infinity, alignment: .trailing) }
                    .width(min: 100, ideal: 120)
            }
            .scrollContentBackground(.hidden)
            .contextMenu(forSelectionType: Int.self) { ids in
                if ids.count == 1, let row = rows.first(where: { ids.contains($0.id) }) {
                    Button("Modifier…") { edit(ids) }
                    splitActions(row)
                }
                if !ids.isEmpty { Button("Supprimer…", role: .destructive) { toDelete = ids } }
            } primaryAction: { edit($0) }
            .onDeleteCommand { toDelete = selection }
            .overlay {
                if rows.isEmpty {
                    ContentUnavailableView("Aucune transaction trouvée", systemImage: "tray", description: Text("Ajustez les filtres ou ajoutez une transaction."))
                }
            }

            HStack(spacing: 16) {
                Text(rows.count == 1 ? "1 transaction" : "\(rows.count) transactions")
                if selection.count == 1, let row = rows.first(where: { selection.contains($0.id) }) { splitActions(row) }
                Spacer()
                Money(sum(.income), type: .income)
                Money(sum(.expense), type: .expense)
            }
            .font(.callout).padding(.horizontal, 16).padding(.vertical, 8)
        }
        .foregroundStyle(Theme.ink)
        .searchable(text: $filter.search, prompt: "Libellé ou catégorie")
        .task(id: Key(revision: model.revision, filter: active)) {
            rows = model.load([]) { try store.transactions(active) }
            categories = model.load([]) { try store.categories() }
            selection.formIntersection(rows.map(\.id))
        }
        .confirmationDialog(toDelete.count == 1 ? "Supprimer cette transaction ?" : "Supprimer \(toDelete.count) transactions ?",
                            isPresented: Binding(get: { !toDelete.isEmpty }, set: { if !$0 { toDelete = [] } })) {
            Button("Supprimer", role: .destructive) {
                let ids = toDelete
                model.perform { try store.deleteTransactions(ids) }
            }
        } message: { Text("Cette action est irréversible.") }
    }

    private func sum(_ type: FlowType) -> Int { rows.filter { $0.type == type }.reduce(0) { $0 + $1.amount } }

    @ViewBuilder private func splitActions(_ row: TrackerCore.Transaction) -> some View {
        Button("Répartir…") { model.sheet = .split(row) }
        if let group = row.splitGroup { Button("Regrouper les parts") { model.perform { try store.joinSplit(group) } } }
    }

    private func edit(_ ids: Set<Int>) {
        if let row = rows.first(where: { ids.contains($0.id) }) { model.sheet = .transaction(row) }
    }
}

struct MonthStepper: View {
    @Binding var month: String
    /// The last month one can go to.
    var latest: String?

    var body: some View {
        HStack(spacing: 4) {
            Button { month = Day.adding(months: -1, toMonth: month) } label: { Image(systemName: "chevron.left") }
                .accessibilityLabel("Mois précédent")
            Text(Format.month(month)).font(.system(.headline, design: .serif)).frame(minWidth: 130)
            Button { month = Day.adding(months: 1, toMonth: month) } label: { Image(systemName: "chevron.right") }
                .accessibilityLabel("Mois suivant").disabled(latest.map { month >= $0 } ?? false)
        }
        .buttonStyle(.borderless)
    }
}

struct BudgetRow: View {
    @EnvironmentObject private var model: AppModel
    let line: BudgetLine

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack(spacing: 8) {
                CategoryDot(color: line.categoryColor)
                Text(line.categoryName)
                Spacer()
                if let budget = line.budget, !model.hidesAmounts {
                    let over = line.spent > budget
                    Text(over ? "Dépassé de \(Format.money(line.spent - budget))" : "\(Format.money(budget - line.spent)) restants")
                        .foregroundStyle(over ? Theme.expense : Theme.secondary).monospacedDigit()
                }
            }
            if let budget = line.budget { Meter(ratio: Double(line.spent) / Double(max(budget, 1))) }
        }
        .padding(.vertical, 3)
        .accessibilityElement(children: .combine)
    }
}

struct BudgetsView: View {
    @EnvironmentObject private var model: AppModel
    let store: Store
    @State private var lines: [BudgetLine] = []
    @State private var month = ""

    private var shown: String { month.isEmpty ? model.month : month }

    var body: some View {
        Page {
            MonthStepper(month: Binding(get: { shown }, set: { month = $0 }))
            if lines.isEmpty {
                ContentUnavailableView {
                    Label("Aucune catégorie", systemImage: "tag")
                } description: { Text("Créez d'abord une catégorie, puis définissez sa limite mensuelle ici.") } actions: {
                    Button("Aller aux catégories") { model.section = .categories }
                }
            } else {
                let budgeted = lines.filter { $0.budget != nil }
                if !budgeted.isEmpty {
                    PageSection(title: "Ensemble") {
                        HStack(alignment: .firstTextBaseline, spacing: 6) {
                            Money(budgeted.reduce(0) { $0 + $1.spent }).font(.system(size: 28, weight: .medium, design: .serif))
                            Text("dépensés sur").foregroundStyle(Theme.secondary)
                            Money(budgeted.reduce(0) { $0 + ($1.budget ?? 0) })
                        }
                    }
                }
                PageSection(title: "Par catégorie") {
                    ForEach(lines) { line in
                        HStack(alignment: .center, spacing: 20) {
                            if line.budget != nil {
                                BudgetRow(line: line)
                            } else {
                                CategoryDot(color: line.categoryColor)
                                Text(line.categoryName)
                                Spacer()
                                Money(line.spent).foregroundStyle(Theme.secondary)
                            }
                            BudgetField(store: store, line: line)
                        }
                        Hairline()
                    }
                    Text("La limite vaut pour tous les mois. Videz le champ pour la supprimer.").font(.caption).foregroundStyle(Theme.secondary)
                }
            }
        }
        .task(id: "\(model.revision) \(shown)") { lines = model.load([]) { try store.budgetLines(month: shown) } }
    }
}

private struct BudgetField: View {
    @EnvironmentObject private var model: AppModel
    let store: Store
    let line: BudgetLine
    @State private var text = ""
    @FocusState private var focused: Bool

    var body: some View {
        TextField("Limite", text: $text)
            .frame(width: 90).multilineTextAlignment(.trailing).focused($focused)
            .accessibilityLabel("Limite mensuelle, \(line.categoryName)")
            .onAppear(perform: reset)
            .onChange(of: line.budget) { reset() }
            .onChange(of: focused) { _, now in if !now { save() } }
            .onSubmit(save)
    }

    private func reset() { text = line.budget.map(Format.plain) ?? "" }

    private func save() {
        let typed = text.trimmingCharacters(in: .whitespaces)
        let amount = BankCSV.cents(typed)
        guard typed.isEmpty || (amount ?? 0) > 0 else { return reset() }
        guard amount != line.budget else { return }
        model.perform { try store.setBudget(categoryId: line.categoryId, amount: amount) }
    }
}

struct RecurringView: View {
    @EnvironmentObject private var model: AppModel
    let store: Store
    @State private var rules: [RecurringRule] = []

    var body: some View {
        Page {
            HStack {
                Text("Chaque règle crée ses transactions à l'ouverture de l'app.").foregroundStyle(Theme.secondary)
                Spacer()
                Button("Ajouter une règle") { model.sheet = .rule(nil) }
            }
            if rules.isEmpty {
                ContentUnavailableView("Aucune règle récurrente", systemImage: "repeat", description: Text("Loyer, salaire, abonnements : ajoutez ce qui revient."))
            }
            ForEach(FlowType.allCases) { type in
                let group = rules.filter { $0.type == type }
                if !group.isEmpty {
                    PageSection(title: type == .expense ? "Dépenses" : "Revenus") {
                        ForEach(group) { rule in
                            row(rule)
                            Hairline()
                        }
                    }
                }
            }
        }
        .task(id: model.revision) { rules = model.load([]) { try store.recurringRules() } }
    }

    private func row(_ rule: RecurringRule) -> some View {
        HStack(spacing: 10) {
            CategoryDot(color: rule.categoryColor)
            VStack(alignment: .leading, spacing: 2) {
                Text(rule.description ?? rule.categoryName ?? "Règle sans titre")
                Text(detail(rule)).font(.caption).foregroundStyle(Theme.secondary)
            }
            Spacer()
            Money(rule.amount, type: rule.type)
            Toggle("Active", isOn: Binding(get: { rule.isActive }, set: { active in
                model.perform {
                    try store.setRecurringRule(rule.id, active: active)
                    if active { try store.generateRecurring(today: model.today) }
                }
            }))
            .toggleStyle(.switch).controlSize(.small).labelsHidden()
            .accessibilityLabel("Active, \(rule.description ?? "règle sans titre")")
            Button("Modifier…") { model.sheet = .rule(rule) }.buttonStyle(.link)
        }
    }

    private func detail(_ rule: RecurringRule) -> String {
        var parts = [rule.frequency.title]
        if !rule.isActive { parts.append("en pause") } else if let next = Planning.upcoming([rule], today: model.today, days: 366).first {
            parts.append("prochaine le \(Format.day(next.date))")
        }
        if let end = rule.endDate { parts.append("fin le \(Format.day(end))") }
        return parts.joined(separator: " · ")
    }
}

struct CategoriesView: View {
    @EnvironmentObject private var model: AppModel
    let store: Store
    @State private var categories: [TrackerCore.Category] = []
    @State private var toDelete: TrackerCore.Category?

    var body: some View {
        Page {
            HStack {
                Spacer()
                Button("Ajouter une catégorie") { model.sheet = .category(nil) }
            }
            PageSection(title: "Catégories") {
                if categories.isEmpty { Text("Aucune catégorie pour le moment.").foregroundStyle(Theme.secondary) }
                ForEach(categories) { category in
                    HStack(spacing: 10) {
                        CategoryDot(color: category.color)
                        Text(category.name)
                        Spacer()
                        // Reconciling relies on this exact name.
                        if category.name == Store.reconciliationCategory {
                            Text("Utilisée par les rapprochements").font(.caption).foregroundStyle(Theme.secondary)
                        } else {
                            Button("Modifier…") { model.sheet = .category(category) }.buttonStyle(.link)
                            Button("Supprimer…") { toDelete = category }.buttonStyle(.link)
                        }
                    }
                    Hairline()
                }
            }
        }
        .task(id: model.revision) { categories = model.load([]) { try store.categories() } }
        .confirmationDialog("Supprimer « \(toDelete?.name ?? "") » ?",
                            isPresented: Binding(get: { toDelete != nil }, set: { if !$0 { toDelete = nil } }), presenting: toDelete) { category in
            Button("Supprimer", role: .destructive) { model.perform { try store.deleteCategory(category.id) } }
        } message: { _ in Text("Ses transactions restent, sans catégorie. Son budget est supprimé.") }
    }
}
