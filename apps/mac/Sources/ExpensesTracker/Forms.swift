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
    @State private var isTracked: Bool

    init(store: Store, item: Account?) {
        self.store = store
        self.item = item
        _name = State(initialValue: item?.name ?? "")
        _kind = State(initialValue: item?.kind ?? .asset)
        _type = State(initialValue: item?.type ?? .checking)
        _value = State(initialValue: item.map { Format.plain($0.value) } ?? "")
        _institution = State(initialValue: item?.institution ?? "")
        _isActive = State(initialValue: item?.isActive ?? true)
        _isTracked = State(initialValue: item?.isTracked ?? false)
    }

    private var cents: Int? { trimmed(value) == nil ? 0 : BankCSV.cents(value) }
    private var tracks: Bool { kind == .asset && isTracked }

    var body: some View {
        FormSheet(title: item == nil ? "Nouveau compte" : "Modifier le compte", canSave: trimmed(name) != nil && (cents ?? -1) >= 0, save: save) {
            TextField("Nom", text: $name, prompt: Text("ex. Compte courant principal"))
            Picker("Nature", selection: $kind) { ForEach(AccountKind.allCases) { Text($0.title).tag($0) } }.pickerStyle(.segmented)
            Picker("Type", selection: $type) { ForEach(AccountType.allCases) { Text($0.title).tag($0) } }
            if kind == .asset { Toggle("Suivre par positions", isOn: $isTracked) }
            if tracks {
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
                                                             institution: trimmed(institution), isActive: isActive, isTracked: tracks))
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

struct HoldingForm: View {
    @EnvironmentObject private var model: AppModel
    let store: Store
    let account: Account
    let item: Holding?
    @State private var name: String
    @State private var symbol: String
    @State private var quantity: String
    @State private var cost: String
    @State private var value: String

    init(store: Store, account: Account, item: Holding?) {
        self.store = store
        self.account = account
        self.item = item
        _name = State(initialValue: item?.name ?? "")
        _symbol = State(initialValue: item?.symbol ?? "")
        _quantity = State(initialValue: item?.quantity.map { $0.formatted(.number.grouping(.never).precision(.fractionLength(0...8)).locale(Format.locale)) } ?? "")
        _cost = State(initialValue: item?.costBasis.map(Format.plain) ?? "")
        _value = State(initialValue: item.map { Format.plain($0.value) } ?? "")
    }

    private var units: Double? { trimmed(quantity).flatMap { Double($0.replacingOccurrences(of: ",", with: ".")) } }
    private var cents: Int { BankCSV.cents(value) ?? -1 }
    private var invested: Int? { trimmed(cost) == nil ? nil : BankCSV.cents(cost) }

    private var isValid: Bool {
        trimmed(name) != nil && cents >= 0 && (trimmed(quantity) == nil || (units ?? -1) >= 0) && (trimmed(cost) == nil || (invested ?? -1) >= 0)
    }

    var body: some View {
        FormSheet(title: item == nil ? "Nouvelle position" : "Modifier la position", canSave: isValid, save: save) {
            LabeledContent("Compte", value: account.name)
            TextField("Nom", text: $name, prompt: Text("ex. Airbus"))
            TextField("Symbole", text: $symbol, prompt: Text("facultatif, ex. AIR:XPAR"))
            TextField("Quantité", text: $quantity, prompt: Text("facultatif"))
            AmountField(title: "Valeur actuelle", text: $value)
            TextField("Montant investi", text: $cost, prompt: Text("facultatif")).monospacedDigit()
            Text("La valeur du compte devient la somme de ses positions. Le symbole sert à la Gazette.").font(.caption).foregroundStyle(Theme.secondary)
        }
    }

    private func save() -> Bool {
        guard let name = trimmed(name) else { return false }
        let draft = HoldingDraft(name: name, symbol: trimmed(symbol)?.uppercased(), quantity: units, costBasis: invested, value: cents)
        return model.perform { try store.saveHolding(id: item?.id, accountId: account.id, draft) }
    }
}

struct GazetteForm: View {
    private enum Choice: Hashable { case nobody, claudeCode, api }

    @EnvironmentObject private var model: AppModel
    @State private var market = ""
    @State private var choice = Choice.nobody
    @State private var key = ""
    private let hasClaudeCode = ClaudeCode.find() != nil

    private var writer: ArticleWriter? {
        switch choice {
        case .nobody: .nobody
        case .claudeCode: hasClaudeCode ? .claudeCode : nil
        case .api: trimmed(key).map { .api(key: $0) }
        }
    }

    var body: some View {
        FormSheet(title: "Réglages de la Gazette", canSave: writer != nil, save: save) {
            Section("Cours de bourse") {
                SecureField("Clé Twelve Data", text: $market)
                Link("Créer une clé Twelve Data", destination: URL(string: "https://twelvedata.com")!)
            }
            Section("Articles") {
                Picker("Écrits avec", selection: $choice) {
                    Text("Personne").tag(Choice.nobody)
                    Text("Mon abonnement Claude").tag(Choice.claudeCode)
                    Text("Une clé de l'API Claude").tag(Choice.api)
                }
                switch choice {
                case .nobody: note("Seuls les cours sont suivis.")
                case .claudeCode:
                    note(hasClaudeCode
                        ? "Claude Code écrit les articles avec le compte connecté sur ce Mac. Ils comptent dans les limites de votre abonnement."
                        : "Claude Code est introuvable. Installez-le, puis lancez « claude » une fois dans le Terminal pour vous connecter.")
                    if !hasClaudeCode { Link("Installer Claude Code", destination: URL(string: "https://code.claude.com/docs")!) }
                case .api:
                    SecureField("Clé de l'API Claude", text: $key)
                    Link("Créer une clé", destination: URL(string: "https://platform.claude.com")!)
                }
            }
            note("""
                Les clés restent dans le trousseau de ce Mac. Une fois par jour, l'app envoie vos symboles à Twelve Data. Pour chaque grand \
                mouvement, elle cherche le nom de la valeur sur Google Actualités, puis envoie à Claude son cours et la valeur de votre position.
                """)
        }
        .onAppear {
            market = model.marketKey ?? ""
            switch model.writer {
            case .nobody: choice = .nobody
            case .claudeCode: choice = .claudeCode
            case .api(let value):
                choice = .api
                key = value
            }
        }
    }

    private func note(_ text: String) -> some View { Text(text).font(.caption).foregroundStyle(Theme.secondary) }

    private func save() -> Bool {
        guard let writer else { return false }
        return model.saveGazette(market: trimmed(market), writer: writer)
    }
}

struct TransferForm: View {
    @EnvironmentObject private var model: AppModel
    let store: Store
    @State private var accounts: [Account] = []
    @State private var from: Int?
    @State private var to: Int?
    @State private var amount = ""
    @State private var date = Date()
    @State private var note = ""
    @State private var countsAsCashFlow = false

    private var cents: Int { BankCSV.cents(amount) ?? 0 }
    private var isExternal: Bool { (from == nil) != (to == nil) }

    var body: some View {
        FormSheet(title: "Enregistrer un virement", canSave: cents > 0 && from != to, save: save) {
            side("Depuis", $from)
            side("Vers", $to)
            Button("Inverser les comptes") { (from, to) = (to, from) }.buttonStyle(.link)
            AmountField(text: $amount)
            DatePicker("Date", selection: $date, displayedComponents: .date)
            TextField("Note", text: $note, prompt: Text("facultatif, ex. Épargne mensuelle"))
            if isExternal {
                Toggle("Compter comme \(to == nil ? "dépense" : "revenu")", isOn: $countsAsCashFlow)
                Text("« Externe » désigne un compte que vous ne suivez pas ici. Votre patrimoine change alors du montant.")
                    .font(.caption).foregroundStyle(Theme.secondary)
            }
            Text("Les comptes suivis par positions n'apparaissent pas : leur valeur vient de leurs positions.")
                .font(.caption).foregroundStyle(Theme.secondary)
        }
        .onAppear {
            accounts = model.load([]) { try store.accounts() }.filter { $0.isActive && !$0.isTracked }
            from = accounts.first?.id
            to = accounts.dropFirst().first?.id
        }
    }

    private func side(_ title: String, _ selection: Binding<Int?>) -> some View {
        Picker(title, selection: selection) {
            Text("Externe").tag(Int?.none)
            ForEach(accounts) { Text($0.name).tag(Int?.some($0.id)) }
        }
    }

    private func save() -> Bool {
        let draft = TransferDraft(date: Day.string(from: date), amount: cents, fromId: from, toId: to, note: trimmed(note),
                                  countsAsCashFlow: isExternal && countsAsCashFlow)
        return model.perform { try store.addTransfer(draft) }
    }
}

struct InvestmentForm: View {
    @EnvironmentObject private var model: AppModel
    let store: Store
    @State private var value = ""
    @State private var date = Date()
    @State private var note = ""

    private var cents: Int { BankCSV.cents(value) ?? -1 }

    var body: some View {
        FormSheet(title: "Relevé d'investissement", canSave: cents >= 0, save: save) {
            AmountField(title: "Valeur totale du portefeuille", text: $value)
            DatePicker("Date", selection: $date, displayedComponents: .date)
            TextField("Note", text: $note, prompt: Text("facultatif, ex. Versement de 500 €"))
        }
    }

    private func save() -> Bool {
        model.perform { try store.addInvestmentSnapshot(date: Day.string(from: date), value: cents, note: trimmed(note)) }
    }
}

struct SplitForm: View {
    private struct Part: Identifiable {
        let id = UUID()
        var category: Int?
        var amount = ""
        var cents: Int { BankCSV.cents(amount) ?? 0 }
    }

    @EnvironmentObject private var model: AppModel
    let store: Store
    let item: TrackerCore.Transaction
    @State private var categories: [TrackerCore.Category] = []
    @State private var parts: [Part]

    init(store: Store, item: TrackerCore.Transaction) {
        self.store = store
        self.item = item
        _parts = State(initialValue: [Part(category: item.categoryId, amount: Format.plain(item.amount)), Part()])
    }

    private var left: Int { item.amount - parts.reduce(0) { $0 + $1.cents } }

    var body: some View {
        FormSheet(title: "Répartir la transaction", canSave: left == 0 && parts.allSatisfy { $0.cents > 0 }, save: save) {
            LabeledContent(item.description ?? "Sans titre") { Money(item.amount) }
            ForEach($parts) { $part in
                HStack {
                    Picker("Catégorie", selection: $part.category) {
                        Text("Aucune").tag(Int?.none)
                        ForEach(categories) { Text($0.name).tag(Int?.some($0.id)) }
                    }
                    .labelsHidden()
                    TextField("Montant", text: $part.amount, prompt: Text("0,00 €")).labelsHidden().monospacedDigit().frame(width: 100)
                    Button { parts.removeAll { $0.id == part.id } } label: { Image(systemName: "minus.circle") }
                        .buttonStyle(.borderless).disabled(parts.count < 3).accessibilityLabel("Retirer cette part")
                }
            }
            HStack {
                Button("Ajouter une part") { parts.append(Part(amount: left > 0 ? Format.plain(left) : "")) }.disabled(parts.count >= 10)
                Spacer()
                Text(left == 0 ? "Tout est réparti" : left > 0 ? "\(Format.money(left)) à répartir" : "\(Format.money(-left)) de trop")
                    .monospacedDigit().foregroundStyle(left == 0 ? Theme.income : Theme.warning)
            }
        }
        .onAppear { categories = model.load([]) { try store.categories() } }
    }

    private func save() -> Bool {
        model.perform { try store.splitTransaction(item.id, into: parts.map { ($0.category, $0.cents) }) }
    }
}
