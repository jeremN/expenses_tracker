import AppKit
import SwiftUI
import TrackerCore

@MainActor
final class AppModel: ObservableObject {
    enum Sheet: Identifiable {
        case transaction(TrackerCore.Transaction?)
        case rule(RecurringRule?)
        case category(TrackerCore.Category?)
        case account(Account?)
        case reconcile(Account)
        case holding(Account, Holding?)
        case transfer
        case investment
        case split(TrackerCore.Transaction)
        case gazetteSettings

        var id: String {
            switch self {
            case .transaction(let t): "transaction-\(t?.id ?? 0)"
            case .rule(let r): "rule-\(r?.id ?? 0)"
            case .category(let c): "category-\(c?.id ?? 0)"
            case .account(let a): "account-\(a?.id ?? 0)"
            case .reconcile(let a): "reconcile-\(a.id)"
            case .holding(let a, let h): "holding-\(a.id)-\(h?.id ?? 0)"
            case .transfer: "transfer"
            case .investment: "investment"
            case .split(let t): "split-\(t.id)"
            case .gazetteSettings: "gazette-settings"
            }
        }
    }

    struct Notice {
        var title: String
        var message: String
    }

    /// The app reopens on the last page shown.
    @Published var section: AppSection? = UserDefaults.standard.string(forKey: "section").flatMap(AppSection.init) ?? .home {
        didSet { UserDefaults.standard.set(section?.rawValue, forKey: "section") }
    }
    @Published var sheet: Sheet?
    @Published var notice: Notice?
    /// Goes up after every write, so each screen reads the database again.
    @Published private(set) var revision = 0
    @Published private(set) var today = Day.string(from: Date())
    @AppStorage("hidesAmounts") var hidesAmounts = false { willSet { objectWillChange.send() } }

    /// Nil until the user adds one. The Gazette stays off without the first.
    @Published private(set) var marketKey: String?
    @Published private(set) var writer = ArticleWriter.nobody
    @Published private(set) var gazetteRunning = false
    @Published private(set) var gazetteStatus: String?

    let store: Store?
    let openError: String?
    private let folder: URL
    private var startedDay: String?

    init() {
        let environment = ProcessInfo.processInfo.environment
        folder = environment["TRACKER_DATA_DIR"].map { URL(fileURLWithPath: $0, isDirectory: true) }
            ?? URL.applicationSupportDirectory.appendingPathComponent("Expenses Tracker", isDirectory: true)
        do {
            store = try Store(folder: folder)
            openError = nil
        } catch {
            store = nil
            openError = error.localizedDescription
        }
        // Trying the app on other data never touches the real keys.
        let usesKeychain = environment["TRACKER_DATA_DIR"] == nil
        marketKey = environment["TWELVE_DATA_API_KEY"] ?? (usesKeychain ? Keychain.read("twelve-data") : nil)
        if UserDefaults.standard.bool(forKey: "gazetteUsesClaudeCode") {
            writer = .claudeCode
        } else if let key = environment["ANTHROPIC_API_KEY"] ?? (usesKeychain ? Keychain.read("claude") : nil) {
            writer = .api(key: key)
        }
        startDay()
    }

    var month: String { String(today.prefix(7)) }

    /// Backs up, then books what recurring rules owe. Runs once per calendar day.
    func startDay() {
        let day = Day.string(from: Date())
        guard let store, startedDay != day else { return }
        startedDay = day
        today = day
        perform {
            try store.dailyBackup(today: day)
            try store.generateRecurring(today: day)
        }
        if UserDefaults.standard.string(forKey: "gazetteDay") != day { Task { await checkGazette() } }
    }

    // MARK: Gazette

    func saveGazette(market: String?, writer: ArticleWriter) -> Bool {
        var key: String?
        if case .api(let value) = writer { key = value }
        guard Keychain.write("twelve-data", market), Keychain.write("claude", key) else {
            notice = Notice(title: "Clés non enregistrées", message: "Le trousseau du Mac a refusé l'écriture.")
            return false
        }
        marketKey = market
        self.writer = writer
        UserDefaults.standard.set(writer == .claudeCode, forKey: "gazetteUsesClaudeCode")
        Task { await checkGazette() }
        return true
    }

    /// Runs by itself once a day, and when asked. Does nothing without a market data key.
    func checkGazette() async {
        guard let store, let marketKey, !gazetteRunning else { return }
        gazetteRunning = true
        defer { gazetteRunning = false }
        do {
            let run = try await store.runGazette(today: today, services: .live(marketKey: marketKey, writer: writer))
            if run.errors.isEmpty { UserDefaults.standard.set(today, forKey: "gazetteDay") }
            gazetteStatus = status(run)
        } catch { gazetteStatus = error.localizedDescription }
        revision += 1
    }

    private func status(_ run: GazetteRun) -> String {
        if let error = run.errors.first { return error }
        var parts: [String] = []
        if run.written > 0 { parts.append(run.written == 1 ? "Un nouvel article." : "\(run.written) nouveaux articles.") }
        if run.pending > 0 {
            parts.append(writer == .nobody ? "Des mouvements attendent leur article : choisissez qui les écrit dans les réglages." : "D'autres articles suivront à la prochaine vérification.")
        }
        if !run.unknown.isEmpty { parts.append("Cours introuvables : \(run.unknown.joined(separator: ", ")).") }
        return parts.isEmpty ? "Rien de nouveau au-delà de 3 %." : parts.joined(separator: " ")
    }

    // MARK: Hidden amounts

    func short(_ cents: Int) -> String { hidesAmounts ? "•••• €" : Format.moneyShort(cents) }

    /// Text that may quote amounts, such as an article.
    func masked(_ text: String) -> String {
        hidesAmounts ? text.replacing(#/\d[\d\s.,\u{00A0}\u{202F}]*(€|euros?)/#) { _ in "•••• €" } : text
    }

    /// Runs a write, refreshes every screen and reports a failure to the user.
    @discardableResult
    func perform(_ work: () throws -> Void) -> Bool {
        defer { revision += 1 }
        do {
            try work()
            return true
        } catch let error as SQLiteError where error.isUniqueViolation {
            notice = Notice(title: "Ce nom existe déjà", message: "Choisissez un autre nom.")
        } catch {
            notice = Notice(title: "L'opération a échoué", message: error.localizedDescription)
        }
        return false
    }

    func load<T>(_ fallback: T, _ work: () throws -> T) -> T {
        do { return try work() } catch {
            notice = Notice(title: "Lecture impossible", message: error.localizedDescription)
            return fallback
        }
    }

    func backupNow() {
        guard let store else { return }
        var file: URL?
        if perform({ file = try store.backupNow() }), let file {
            notice = Notice(title: "Sauvegarde terminée", message: file.lastPathComponent)
        }
    }

    func revealData() {
        NSWorkspace.shared.activateFileViewerSelecting([folder.appendingPathComponent("expenses.db")])
    }

    /// Books due rules right after new data comes in.
    func importWebData(_ sql: String) -> ImportReport? {
        guard let store else { return nil }
        var report: ImportReport?
        perform {
            report = try store.importCloudflareExport(sql)
            try store.generateRecurring(today: today)
        }
        return report
    }
}
