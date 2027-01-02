import SwiftUI
import TrackerCore

/// The shell every form shares: fields, then Cancel and Save.
private struct FormSheet<Fields: View>: View {
    @Environment(\.dismiss) private var dismiss
    let title: String
    let canSave: Bool
    let save: () -> Bool
    @ViewBuilder let fields: Fields

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(title).font(.system(.title2, design: .serif, weight: .semibold)).padding([.horizontal, .top], 20)
            Form { fields }.formStyle(.grouped)
            HStack {
                Spacer()
                Button("Annuler", role: .cancel) { dismiss() }.keyboardShortcut(.cancelAction)
                Button("Enregistrer") { if save() { dismiss() } }.keyboardShortcut(.defaultAction).disabled(!canSave)
            }
            .padding(20)
        }
        .frame(width: 440)
        .fixedSize(horizontal: false, vertical: true)
    }
}

private struct AmountField: View {
    var title = "Montant"
    @Binding var text: String
    var body: some View { TextField(title, text: $text, prompt: Text("0,00 €")).monospacedDigit() }
}

private struct CategoryPicker: View {
    let categories: [TrackerCore.Category]
    @Binding var selection: Int?
    var body: some View {
        Picker("Catégorie", selection: $selection) {
            Text("Aucune").tag(Int?.none)
            ForEach(categories) { Text($0.name).tag(Int?.some($0.id)) }
        }
    }
}

private func trimmed(_ text: String) -> String? {
    let value = text.trimmingCharacters(in: .whitespacesAndNewlines)
    return value.isEmpty ? nil : value
}

struct TransactionForm: View {
    @EnvironmentObject private var model: AppModel
    let store: Store
    let item: TrackerCore.Transaction?
    @State private var type: FlowType
    @State private var amount: String
    @State private var label: String
    @State private var date: Date
    @State private var category: Int?

    init(store: Store, item: TrackerCore.Transaction?) {
        self.store = store
        self.item = item
        _type = State(initialValue: item?.type ?? .expense)
        _amount = State(initialValue: item.map { Format.plain($0.amount) } ?? "")
        _label = State(initialValue: item?.description ?? "")
        _date = State(initialValue: item.flatMap { Day.date(from: $0.date) } ?? Date())
        _category = State(initialValue: item?.categoryId)
    }

    private var cents: Int { BankCSV.cents(amount) ?? 0 }

    var body: some View {
        FormSheet(title: item == nil ? "Nouvelle transaction" : "Modifier la transaction", canSave: cents > 0, save: save) {
            Picker("Type", selection: $type) { ForEach(FlowType.allCases) { Text($0.title).tag($0) } }.pickerStyle(.segmented)
            AmountField(text: $amount)
            TextField("Libellé", text: $label, prompt: Text("ex. Courses"))
            DatePicker("Date", selection: $date, displayedComponents: .date)
            CategoryPicker(categories: model.load([]) { try store.categories() }, selection: $category)
        }
    }

    private func save() -> Bool {
        let draft = TransactionDraft(type: type, amount: cents, description: trimmed(label), date: Day.string(from: date), categoryId: category)
        return model.perform { try store.saveTransaction(id: item?.id, draft) }
    }
}

struct RuleForm: View {
    @EnvironmentObject private var model: AppModel
    let store: Store
    let item: RecurringRule?
    @State private var type: FlowType
    @State private var amount: String
    @State private var label: String
    @State private var category: Int?
    @State private var frequency: Frequency
    @State private var start: Date
    @State private var hasEnd: Bool
    @State private var end: Date

    init(store: Store, item: RecurringRule?) {
        self.store = store
        self.item = item
        _type = State(initialValue: item?.type ?? .expense)
        _amount = State(initialValue: item.map { Format.plain($0.amount) } ?? "")
        _label = State(initialValue: item?.description ?? "")
        _category = State(initialValue: item?.categoryId)
        _frequency = State(initialValue: item?.frequency ?? .monthly)
        _start = State(initialValue: item.flatMap { Day.date(from: $0.startDate) } ?? Date())
        _hasEnd = State(initialValue: item?.endDate != nil)
        _end = State(initialValue: item?.endDate.flatMap { Day.date(from: $0) } ?? Date())
    }

    private var cents: Int { BankCSV.cents(amount) ?? 0 }
    private var endIsValid: Bool { !hasEnd || Day.string(from: end) >= Day.string(from: start) }

    var body: some View {
        FormSheet(title: item == nil ? "Nouvelle règle récurrente" : "Modifier la règle", canSave: cents > 0 && endIsValid, save: save) {
            Picker("Type", selection: $type) { ForEach(FlowType.allCases) { Text($0.title).tag($0) } }.pickerStyle(.segmented)
            AmountField(text: $amount)
            TextField("Libellé", text: $label, prompt: Text("ex. Loyer"))
            CategoryPicker(categories: model.load([]) { try store.categories() }, selection: $category)
            Picker("Fréquence", selection: $frequency) { ForEach(Frequency.allCases) { Text($0.title).tag($0) } }
            DatePicker("Début", selection: $start, displayedComponents: .date)
            Toggle("Date de fin", isOn: $hasEnd)
            if hasEnd { DatePicker("Fin", selection: $end, displayedComponents: .date) }
            Text("Les échéances passées depuis le début sont créées tout de suite.").font(.caption).foregroundStyle(Theme.secondary)
        }
    }

    private func save() -> Bool {
        let draft = RecurringDraft(type: type, amount: cents, description: trimmed(label), categoryId: category, frequency: frequency,
                                   startDate: Day.string(from: start), endDate: hasEnd ? Day.string(from: end) : nil)
        return model.perform {
            try store.saveRecurringRule(id: item?.id, draft)
            try store.generateRecurring(today: model.today)
        }
    }
}

struct CategoryForm: View {
    @EnvironmentObject private var model: AppModel
    let store: Store
    let item: TrackerCore.Category?
    @State private var name: String
    @State private var color: String?

    init(store: Store, item: TrackerCore.Category?) {
        self.store = store
        self.item = item
        _name = State(initialValue: item?.name ?? "")
        _color = State(initialValue: item == nil ? Theme.palette[0] : item?.color)
    }

    /// The presets, plus the current color when it is not one of them.
    private var colors: [String] {
        guard let current = item?.color, !Theme.palette.contains(current) else { return Theme.palette }
        return [current] + Theme.palette
    }

    var body: some View {
        FormSheet(title: item == nil ? "Nouvelle catégorie" : "Modifier la catégorie", canSave: trimmed(name) != nil, save: save) {
            TextField("Nom", text: $name, prompt: Text("ex. Courses"))
            LabeledContent("Couleur") {
                HStack(spacing: 8) {
                    ForEach(Array(colors.enumerated()), id: \.element) { index, hex in
                        Button { color = hex } label: {
                            Circle().fill(Theme.color(hex)).frame(width: 20, height: 20)
                                .overlay { if color == hex { Image(systemName: "checkmark").font(.caption.bold()).foregroundStyle(.white) } }
                        }
                        .buttonStyle(.plain)
                        .accessibilityLabel("Couleur \(index + 1)")
                        .accessibilityAddTraits(color == hex ? .isSelected : [])
                    }
                }
            }
        }
    }

    private func save() -> Bool {
        guard let name = trimmed(name) else { return false }
        return model.perform { try store.saveCategory(id: item?.id, name: name, color: color) }
    }
}

struct AccountForm: View {
    @EnvironmentObject private var model: AppModel
    let store: Store
    let item: Account?
    @State private var name: String
    @State private var kind: AccountKind
    @State private var type: AccountType
    @State private var value: String
    @State private var institution: String
    @State private var isActive: Bool

    init(store: Store, item: Account?) {
        self.store = store
        self.item = item
        _name = State(initialValue: item?.name ?? "")
        _kind = State(initialValue: item?.kind ?? .asset)
        _type = State(initialValue: item?.type ?? .checking)
        _value = State(initialValue: item.map { Format.plain($0.value) } ?? "")
        _institution = State(initialValue: item?.institution ?? "")
        _isActive = State(initialValue: item?.isActive ?? true)
    }

    private var cents: Int? { trimmed(value) == nil ? 0 : BankCSV.cents(value) }

    var body: some View {
        FormSheet(title: item == nil ? "Nouveau compte" : "Modifier le compte", canSave: trimmed(name) != nil && (cents ?? -1) >= 0, save: save) {
            TextField("Nom", text: $name, prompt: Text("ex. Compte courant principal"))
            Picker("Nature", selection: $kind) { ForEach(AccountKind.allCases) { Text($0.title).tag($0) } }.pickerStyle(.segmented)
            Picker("Type", selection: $type) { ForEach(AccountType.allCases) { Text($0.title).tag($0) } }
            if item?.isTracked == true {
                LabeledContent("Valeur", value: "Somme des positions")
            } else {
                AmountField(title: kind == .asset ? "Valeur actuelle" : "Montant dû", text: $value)
            }
            TextField("Établissement", text: $institution, prompt: Text("facultatif"))
            if item != nil { Toggle("Compte actif", isOn: $isActive) }
        }
    }

    private func save() -> Bool {
        guard let name = trimmed(name), let cents else { return false }
        return model.perform {
            try store.saveAccount(id: item?.id, AccountDraft(name: name, kind: kind, type: type, value: cents,
                                                             institution: trimmed(institution), isActive: isActive))
        }
    }
}

struct ReconcileForm: View {
    @EnvironmentObject private var model: AppModel
    let store: Store
    let account: Account
    @State private var value: String
    @State private var date = Date()

    init(store: Store, account: Account) {
        self.store = store
        self.account = account
        _value = State(initialValue: Format.plain(account.value))
    }

    private var cents: Int { BankCSV.cents(value) ?? -1 }

    var body: some View {
        FormSheet(title: "Rapprocher « \(account.name) »", canSave: cents >= 0, save: save) {
            AmountField(title: account.kind == .asset ? "Solde réel" : "Montant réellement dû", text: $value)
            DatePicker("Date", selection: $date, displayedComponents: .date)
            Text(account.type.isCashFlow
                ? "L'écart est enregistré dans la catégorie \(Store.reconciliationCategory), hors revenus et dépenses."
                : "Seule la valeur du compte change : aucune transaction n'est créée.")
                .font(.caption).foregroundStyle(Theme.secondary)
        }
    }

    private func save() -> Bool {
        model.perform { try store.reconcile(accountId: account.id, value: cents, date: Day.string(from: date)) }
    }
}
