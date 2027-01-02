import XCTest
@testable import TrackerCore

final class StoreTests: XCTestCase {
    private var store: Store!
    private var folder: URL!

    override func setUpWithError() throws {
        folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        store = try Store(folder: folder)
    }

    override func tearDownWithError() throws {
        store = nil
        try FileManager.default.removeItem(at: folder)
    }

    private func backups() -> [String] {
        ((try? FileManager.default.contentsOfDirectory(atPath: folder.appendingPathComponent("Backups").path)) ?? []).sorted()
    }

    func testTablesListIsCompleteAndDataSurvivesReopening() throws {
        let names = try store.db.query("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%'").compactMap { $0.string("name") }
        XCTAssertEqual(Set(names), Set(Schema.tables))
        try store.saveCategory(name: "Courses", color: nil)
        store = nil
        store = try Store(folder: folder)
        XCTAssertEqual(try store.categories().map(\.name), ["Courses"])
    }

    func testFiltersAndTotalsLeaveReconciliationOut() throws {
        let food = try store.saveCategory(name: "Courses", color: "#2867b2")
        let fix = try store.saveCategory(name: Store.reconciliationCategory, color: nil)
        try store.saveTransaction(.init(type: .expense, amount: 1500, description: "Marché", date: "2026-12-30", categoryId: food))
        try store.saveTransaction(.init(type: .income, amount: 9000, date: "2026-12-01"))
        try store.saveTransaction(.init(type: .expense, amount: 77, date: "2026-12-02", categoryId: fix))
        XCTAssertEqual(try store.transactions(.init(month: "2026-12", type: .expense, search: "cours")).map(\.amount), [1500])
        XCTAssertEqual(try store.monthSummaries(from: "2026-11", to: "2026-12"), [
            MonthSummary(month: "2026-11", income: 0, expenses: 0), MonthSummary(month: "2026-12", income: 9000, expenses: 1500),
        ])
        try store.setBudget(categoryId: food, amount: 1000)
        try store.setBudget(categoryId: food, amount: 2000)
        XCTAssertEqual(try store.budgetLines(month: "2026-12").map(\.budget), [2000])
        XCTAssertEqual(try store.budgetLines(month: "2026-12").map(\.spent), [1500])
    }

    func testDeletingACategoryKeepsItsTransactions() throws {
        let food = try store.saveCategory(name: "Courses", color: nil)
        try store.saveTransaction(.init(type: .expense, amount: 1, date: "2026-12-30", categoryId: food))
        try store.saveRecurringRule(.init(type: .expense, amount: 1, categoryId: food, frequency: .monthly, startDate: "2026-12-30"))
        try store.setBudget(categoryId: food, amount: 5)
        try store.deleteCategory(food)
        XCTAssertEqual(try store.transactions().map(\.categoryId), [nil])
    }

    func testRecurringIsBookedOnceUpToToday() throws {
        try store.saveRecurringRule(.init(type: .expense, amount: 500, frequency: .monthly, startDate: "2026-10-31", endDate: "2026-12-31"))
        let paused = try store.saveRecurringRule(.init(type: .expense, amount: 1, frequency: .weekly, startDate: "2026-10-01"))
        try store.setRecurringRule(paused, active: false)
        XCTAssertEqual(try store.generateRecurring(today: "2026-11-30"), 2)
        XCTAssertEqual(try store.generateRecurring(today: "2026-11-30"), 0)
        XCTAssertEqual(try store.generateRecurring(today: "2027-03-01"), 1)
        XCTAssertEqual(try store.transactions().map(\.date), ["2026-12-30", "2026-11-30", "2026-10-31"])
    }

    func testReconcileBooksCashGapsOnly() throws {
        let bank = try store.saveAccount(.init(name: "Courant", kind: .asset, type: .checking, value: 10_000))
        let card = try store.saveAccount(.init(name: "Carte", kind: .liability, type: .creditCard, value: 1000))
        let loan = try store.saveAccount(.init(name: "Prêt", kind: .liability, type: .loan, value: 50_000))
        try store.reconcile(accountId: bank, value: 12_000, date: "2027-01-01")
        try store.reconcile(accountId: card, value: 1500, date: "2027-01-02")
        try store.reconcile(accountId: loan, value: 40_000, date: "2027-01-02")
        XCTAssertEqual(try store.transactions().map(\.signedAmount), [-500, 2000])
        XCTAssertEqual(try store.netWorth(), NetWorth(assets: 12_000, liabilities: 41_500))
        try store.takeNetWorthSnapshot(date: "2027-01-02")
        try store.takeNetWorthSnapshot(date: "2027-01-02")
        XCTAssertEqual(try store.netWorthSnapshots().map(\.total), [-29_500])
        try store.deleteAccount(bank)
        XCTAssertEqual(try store.accounts().count, 2)
    }

    private let rows = """
        INSERT INTO "categories" ("id","name","color","icon","created_at") VALUES(7,'Courses',NULL,NULL,'2026-01-01 00:00:00');
        INSERT INTO "transactions" ("id","type","amount","description","date","category_id","recurring_id","created_at","updated_at") VALUES(3,'expense',999,'Pain; l''été','2026-02-01',7,NULL,'2026-02-01 00:00:00','2026-02-01 00:00:00');
        """

    func testImportReplacesDataAfterABackup() throws {
        XCTAssertEqual(try store.importCloudflareExport(rows).total, 2)
        XCTAssertEqual(backups(), [])
        // Older full export: fewer columns, and a bookkeeping table to ignore.
        let schema = """
            PRAGMA defer_foreign_keys=TRUE;
            CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY, name TEXT);
            CREATE TABLE "categories" (id integer PRIMARY KEY, name text, color text, icon text, created_at text);
            CREATE TABLE "transactions" (id integer PRIMARY KEY, type text, amount integer, description text, date text,
              category_id integer, recurring_id integer, created_at text, updated_at text);
            """
        try store.saveCategory(name: "Ancienne", color: nil)
        try store.importCloudflareExport(schema + rows)
        XCTAssertEqual(try store.categories().map(\.name), ["Courses"])
        XCTAssertEqual(try store.transactions().first?.description, "Pain; l'été")
        XCTAssertEqual(backups().count, 1)
    }

    func testABadImportChangesNothing() throws {
        try store.saveCategory(name: "Gardée", color: nil)
        let orphan = "INSERT INTO transactions (id, type, amount, date, category_id) VALUES (1, 'expense', 1, '2026-01-01', 42);"
        for bad in ["bonjour", "CREATE TABLE other (id integer);", rows + "INSERT INTO oops", orphan] {
            XCTAssertThrowsError(try store.importCloudflareExport(bad))
        }
        XCTAssertEqual(try store.categories().map(\.name), ["Gardée"])
    }

    func testBankRowsSkipDuplicatesAndReuseCategories() throws {
        let food = try store.saveCategory(name: "Courses", color: nil)
        try store.saveTransaction(.init(type: .expense, amount: 350, description: "Café", date: "2026-01-02", categoryId: food))
        let same = { (id: Int) in BankRow(id: id, date: "2026-01-02", description: "CAFÉ", amount: -350) }
        XCTAssertEqual(try store.duplicates(of: [same(0), same(1)]), [true, false])
        try store.importBankRows([same(1)], filename: "releve.csv")
        XCTAssertEqual(try store.transactions().map(\.categoryId), [food, food])
    }

    func testDailyBackupsKeepThirtyAndCanBeOpened() throws {
        try store.saveCategory(name: "Courses", color: nil)
        try store.backup(named: "manuelle-x")
        for day in 1...31 { try store.dailyBackup(today: String(format: "2027-01-%02d", day)) }
        XCTAssertEqual(backups().count, 31)
        XCTAssertEqual(backups().first, "auto-2027-01-02.db")
        let copy = try SQLiteDatabase(path: folder.appendingPathComponent("Backups/auto-2027-01-31.db").path)
        XCTAssertEqual(try copy.query("SELECT name FROM categories").first?.string("name"), "Courses")
    }
}
