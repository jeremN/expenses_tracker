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

        var id: String {
            switch self {
            case .transaction(let t): "transaction-\(t?.id ?? 0)"
            case .rule(let r): "rule-\(r?.id ?? 0)"
            case .category(let c): "category-\(c?.id ?? 0)"
            case .account(let a): "account-\(a?.id ?? 0)"
            case .reconcile(let a): "reconcile-\(a.id)"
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
