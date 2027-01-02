import SwiftUI
import TrackerCore
import UniformTypeIdentifiers

/// Reads a file picked by the user.
private func contents(of url: URL) throws -> Data {
    let scoped = url.startAccessingSecurityScopedResource()
    defer { if scoped { url.stopAccessingSecurityScopedResource() } }
    return try Data(contentsOf: url)
}

struct BankImportView: View {
    @EnvironmentObject private var model: AppModel
    let store: Store
    @State private var picking = false
    @State private var filename = ""
    @State private var csv: BankCSV?
    @State private var mapping = ColumnMapping()
    @State private var rows: [BankRow] = []
    @State private var duplicates: Set<Int> = []
    @State private var included: Set<Int> = []

    var body: some View {
        Group {
            if let csv { review(csv) } else {
                ContentUnavailableView {
                    Label("Importer un relevé bancaire", systemImage: "doc.text")
                } description: {
                    Text("Choisissez le fichier CSV téléchargé depuis votre banque. Vous vérifiez les lignes avant l'import.")
                } actions: { Button("Choisir un fichier…") { picking = true }.buttonStyle(.borderedProminent) }
            }
        }
        .foregroundStyle(Theme.ink)
        .fileImporter(isPresented: $picking, allowedContentTypes: [.commaSeparatedText, .tabSeparatedText, .plainText]) { open($0) }
        .onChange(of: mapping) { refresh() }
    }

    private func review(_ csv: BankCSV) -> some View {
        VStack(alignment: .leading, spacing: 12) {
            Text(filename).font(.system(.title2, design: .serif, weight: .semibold))
            HStack(spacing: 14) {
                column("Date", \.date, csv)
                column("Libellé", \.description, csv)
                column("Montant", \.amount, csv)
                column("Débit", \.debit, csv)
                column("Crédit", \.credit, csv)
            }
            Table(rows) {
                TableColumn("") { row in
                    Toggle("Importer", isOn: Binding(get: { included.contains(row.id) },
                                                     set: { if $0 { included.insert(row.id) } else { included.remove(row.id) } })).labelsHidden()
                }
                .width(24)
                TableColumn("Date") { Text(Format.day($0.date)).monospacedDigit() }.width(110)
                TableColumn("Libellé") { Text($0.description).lineLimit(1) }
                TableColumn("") { Text(duplicates.contains($0.id) ? "Déjà présente" : "").foregroundStyle(Theme.warning) }.width(100)
                TableColumn("Montant") { Money(abs($0.amount), type: $0.amount < 0 ? .expense : .income).frame(maxWidth: .infinity, alignment: .trailing) }
                    .width(120)
            }
            .scrollContentBackground(.hidden)
            HStack {
                Text(summary(csv)).font(.callout).foregroundStyle(Theme.secondary)
                Spacer()
                Button("Annuler") { self.csv = nil }
                Button("Importer \(included.count) transactions", action: save).buttonStyle(.borderedProminent).disabled(included.isEmpty)
            }
        }
        .padding(20)
    }

    private func column(_ title: String, _ path: WritableKeyPath<ColumnMapping, Int?>, _ csv: BankCSV) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(title).font(.caption).foregroundStyle(Theme.secondary)
            Picker(title, selection: Binding(get: { mapping[keyPath: path] }, set: { mapping[keyPath: path] = $0 })) {
                Text("—").tag(Int?.none)
                ForEach(Array(csv.headers.enumerated()), id: \.offset) { index, name in Text(name).tag(Int?.some(index)) }
            }
            .labelsHidden()
        }
    }

    private func summary(_ csv: BankCSV) -> String {
        guard mapping.isComplete else { return "Indiquez la date, puis le montant ou le débit et le crédit." }
        let unread = csv.records.count - rows.count
        return ["\(rows.count) lignes lues", unread > 0 ? "\(unread) illisibles" : nil, duplicates.isEmpty ? nil : "\(duplicates.count) déjà présentes"]
            .compactMap { $0 }.joined(separator: " · ")
    }

    private func open(_ result: Result<URL, Error>) {
        do {
            let url = try result.get()
            guard let text = BankCSV.decode(try contents(of: url)) else { throw CocoaError(.fileReadUnknownStringEncoding) }
            let parsed = BankCSV(text)
            filename = url.lastPathComponent
            csv = parsed
            mapping = parsed.detectMapping()
            refresh()
        } catch {
            model.notice = .init(title: "Ce fichier n'a pas pu être lu", message: error.localizedDescription)
        }
    }

    private func refresh() {
        rows = (csv?.rows(mapping) ?? []).filter { $0.amount != 0 }
        let flags = model.load([]) { try store.duplicates(of: rows) }
        duplicates = Set(zip(rows, flags).filter(\.1).map(\.0.id))
        included = Set(rows.map(\.id)).subtracting(duplicates)
    }

    private func save() {
        let chosen = rows.filter { included.contains($0.id) }
        if model.perform({ try store.importBankRows(chosen, filename: filename) }) {
            csv = nil
            model.section = .transactions
            model.notice = .init(title: "Import terminé", message: "\(chosen.count) transactions ajoutées.")
        }
    }
}

struct DataView: View {
    @EnvironmentObject private var model: AppModel
    let store: Store
    @State private var picking = false
    @State private var pending: String?

    private let command = "npx wrangler d1 export expenses-tracker-v2-db --remote --output donnees-web.sql"

    var body: some View {
        Page {
            PageSection(title: "Reprendre les données de la version web") {
                Text("1. Dans le Terminal, connecté à votre compte Cloudflare, exportez la base :")
                HStack {
                    Text(command).font(.system(.callout, design: .monospaced)).textSelection(.enabled)
                    Spacer()
                    Button("Copier") {
                        NSPasteboard.general.clearContents()
                        NSPasteboard.general.setString(command, forType: .string)
                    }
                }
                .padding(10).background(Theme.raised)
                Text("Si vos données sont encore dans l'ancienne base, remplacez son nom par expenses-tracker-db.")
                    .font(.callout).foregroundStyle(Theme.secondary)
                Text("2. Choisissez le fichier obtenu. Il remplace tout le contenu de l'app.")
                Button("Choisir le fichier .sql…") { picking = true }.buttonStyle(.borderedProminent)
            }
            PageSection(title: "Sauvegardes") {
                Text("Une copie est faite chaque jour où l'app est ouverte, et avant chaque import. Les 30 dernières copies quotidiennes sont gardées, sur ce Mac.")
                HStack {
                    Button("Sauvegarder maintenant") { model.backupNow() }
                    Button("Afficher dans le Finder") { model.revealData() }
                }
            }
        }
        .fileImporter(isPresented: $picking, allowedContentTypes: [UTType(filenameExtension: "sql") ?? .plainText, .plainText]) { result in
            do {
                let sql = String(decoding: try contents(of: result.get()), as: UTF8.self)
                if try store.isEmpty() { run(sql) } else { pending = sql }
            } catch { model.notice = .init(title: "Ce fichier n'a pas pu être lu", message: error.localizedDescription) }
        }
        .confirmationDialog("Remplacer toutes les données de l'app ?",
                            isPresented: Binding(get: { pending != nil }, set: { if !$0 { pending = nil } }), presenting: pending) { sql in
            Button("Remplacer", role: .destructive) { run(sql) }
        } message: { _ in Text("Une sauvegarde des données actuelles est faite juste avant.") }
    }

    private func run(_ sql: String) {
        guard let report = model.importWebData(sql) else { return }
        model.notice = .init(title: "Données reprises", message: """
            \(report.counts["transactions"] ?? 0) transactions, \(report.counts["categories"] ?? 0) catégories, \
            \(report.counts["recurring_rules"] ?? 0) règles récurrentes, \(report.counts["accounts"] ?? 0) comptes.
            """)
    }
}
