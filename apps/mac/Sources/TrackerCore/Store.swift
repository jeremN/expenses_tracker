import Foundation

public enum StoreError: LocalizedError, Equatable {
    case notAnExport
    case notFound
    case invalidTransfer
    case invalidSplit

    public var errorDescription: String? {
        switch self {
        case .notAnExport: return "Ce fichier n'est pas un export de la base Expenses Tracker."
        case .notFound: return "Cet élément n'existe plus."
        case .invalidTransfer: return "Ce virement n'est pas possible entre ces comptes."
        case .invalidSplit: return "Les parts doivent faire le total de la transaction."
        }
    }
}

/// Every read and write of the app's data.
public final class Store {
    /// Balance corrections land here. They are kept out of income and expense totals.
    public static let reconciliationCategory = "Reconciliation"

    let db: SQLiteDatabase
    let backupsFolder: URL?

    /// Opens (or creates) the database in `folder`.
    public init(folder: URL) throws {
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        let backups = folder.appendingPathComponent("Backups", isDirectory: true)
        db = try SQLiteDatabase(path: folder.appendingPathComponent("expenses.db").path)
        backupsFolder = backups
        try db.execute(script: "PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;")
        if try Schema.needsMigration(db) { try backup(named: "avant-mise-a-jour-\(Self.stamp())") }
        try Schema.migrate(db)
    }

    /// An empty database in memory, for tests and previews.
    public init() throws {
        db = try SQLiteDatabase(path: ":memory:")
        backupsFolder = nil
        try db.execute(script: "PRAGMA foreign_keys = ON;")
        try Schema.migrate(db)
    }

    // MARK: Categories

    public func categories() throws -> [Category] {
        try db.query("SELECT id, name, color FROM categories ORDER BY name COLLATE NOCASE").map {
            Category(id: $0.int("id")!, name: $0.string("name")!, color: $0.string("color"))
        }
    }

    @discardableResult
    public func saveCategory(id: Int? = nil, name: String, color: String?) throws -> Int {
        if let id {
            try db.query("UPDATE categories SET name = ?, color = ? WHERE id = ?", [SQLValue(name), SQLValue(color), SQLValue(id)])
            return id
        }
        return try db.insert("INSERT INTO categories (name, color) VALUES (?, ?)", [SQLValue(name), SQLValue(color)])
    }

    /// Its transactions and rules stay, without a category. Its budget goes.
    public func deleteCategory(_ id: Int) throws {
        try db.transaction {
            try db.query("UPDATE transactions SET category_id = NULL WHERE category_id = ?", [SQLValue(id)])
            try db.query("UPDATE recurring_rules SET category_id = NULL WHERE category_id = ?", [SQLValue(id)])
            try db.query("DELETE FROM budgets WHERE category_id = ?", [SQLValue(id)])
            try db.query("DELETE FROM categories WHERE id = ?", [SQLValue(id)])
        }
    }

    // MARK: Transactions

    public func transactions(_ filter: TransactionFilter = .init(), limit: Int? = nil) throws -> [Transaction] {
        var conditions: [String] = []
        var params: [SQLValue] = []
        if let month = filter.month {
            conditions.append("substr(t.date, 1, 7) = ?")
            params.append(SQLValue(month))
        }
        if let type = filter.type {
            conditions.append("t.type = ?")
            params.append(SQLValue(type.rawValue))
        }
        if let category = filter.categoryId {
            conditions.append("t.category_id = ?")
            params.append(SQLValue(category))
        }
        let search = filter.search.trimmingCharacters(in: .whitespaces)
        if !search.isEmpty {
            conditions.append("(instr(lower(t.description), lower(?)) > 0 OR instr(lower(c.name), lower(?)) > 0)")
            params += [SQLValue(search), SQLValue(search)]
        }
        let filterSQL = conditions.isEmpty ? "" : "WHERE " + conditions.joined(separator: " AND ")
        return try db.query("""
            SELECT t.*, c.name AS category_name, c.color AS category_color
            FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
            \(filterSQL) ORDER BY t.date DESC, t.id DESC \(limit.map { "LIMIT \($0)" } ?? "")
            """, params).compactMap(Self.transaction)
    }

    private static func transaction(_ row: Row) -> Transaction? {
        guard let type = FlowType(rawValue: row.string("type") ?? "") else { return nil }
        return Transaction(
            id: row.int("id")!, type: type, amount: row.int("amount") ?? 0, description: row.string("description"),
            date: row.string("date") ?? "", categoryId: row.int("category_id"), categoryName: row.string("category_name"),
            categoryColor: row.string("category_color"), recurringId: row.int("recurring_id"), splitGroup: row.int("split_group"))
    }

    @discardableResult
    public func saveTransaction(id: Int? = nil, _ draft: TransactionDraft) throws -> Int {
        let values = [SQLValue(draft.type.rawValue), SQLValue(draft.amount), SQLValue(draft.description),
                      SQLValue(draft.date), SQLValue(draft.categoryId)]
        if let id {
            try db.query("""
                UPDATE transactions SET type = ?, amount = ?, description = ?, date = ?, category_id = ?,
                updated_at = current_timestamp WHERE id = ?
                """, values + [SQLValue(id)])
            return id
        }
        return try db.insert("INSERT INTO transactions (type, amount, description, date, category_id) VALUES (?, ?, ?, ?, ?)", values)
    }

    public func deleteTransactions(_ ids: Set<Int>) throws {
        try db.transaction {
            for id in ids {
                // The transfer that booked this entry stays, without its cash-flow link.
                try db.query("UPDATE asset_transfers SET transaction_id = NULL WHERE transaction_id = ?", [SQLValue(id)])
                try db.query("DELETE FROM transactions WHERE id = ?", [SQLValue(id)])
            }
        }
    }

    // MARK: Totals

    /// Income and expenses of each month in the range, empty months included.
    public func monthSummaries(from first: String, to last: String) throws -> [MonthSummary] {
        let rows = try db.query("""
            SELECT substr(date, 1, 7) AS month,
              SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END) AS income,
              SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) AS expenses
            FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
            WHERE substr(date, 1, 7) BETWEEN ? AND ? AND c.name IS NOT ?
            GROUP BY month
            """, [SQLValue(first), SQLValue(last), SQLValue(Self.reconciliationCategory)])
        let byMonth = Dictionary(uniqueKeysWithValues: rows.map { ($0.string("month")!, $0) })
        var result: [MonthSummary] = []
        var month = first
        while month <= last {
            result.append(MonthSummary(month: month, income: byMonth[month]?.int("income") ?? 0, expenses: byMonth[month]?.int("expenses") ?? 0))
            month = Day.adding(months: 1, toMonth: month)
        }
        return result
    }

    // MARK: Budgets

    /// Every category with its monthly limit, if any, and what was spent.
    public func budgetLines(month: String) throws -> [BudgetLine] {
        try db.query("""
            SELECT c.id, c.name, c.color, b.amount AS budget,
              COALESCE((SELECT SUM(t.amount) FROM transactions t
                WHERE t.category_id = c.id AND t.type = 'expense' AND substr(t.date, 1, 7) = ?), 0) AS spent
            FROM categories c LEFT JOIN budgets b ON b.category_id = c.id
            WHERE c.name <> ? ORDER BY c.name COLLATE NOCASE
            """, [SQLValue(month), SQLValue(Self.reconciliationCategory)]).map {
            BudgetLine(categoryId: $0.int("id")!, categoryName: $0.string("name")!, categoryColor: $0.string("color"),
                       budget: $0.int("budget"), spent: $0.int("spent") ?? 0)
        }
    }

    /// `nil` removes the budget.
    public func setBudget(categoryId: Int, amount: Int?) throws {
        guard let amount else {
            try db.query("DELETE FROM budgets WHERE category_id = ?", [SQLValue(categoryId)])
            return
        }
        try db.query("""
            INSERT INTO budgets (category_id, amount) VALUES (?, ?)
            ON CONFLICT (category_id) DO UPDATE SET amount = excluded.amount, updated_at = current_timestamp
            """, [SQLValue(categoryId), SQLValue(amount)])
    }

    // MARK: Recurring rules

    public func recurringRules() throws -> [RecurringRule] {
        try db.query("""
            SELECT r.*, c.name AS category_name, c.color AS category_color
            FROM recurring_rules r LEFT JOIN categories c ON c.id = r.category_id
            ORDER BY r.is_active DESC, r.amount DESC, r.id
            """).compactMap { row in
            guard let type = FlowType(rawValue: row.string("type") ?? ""),
                  let frequency = Frequency(rawValue: row.string("frequency") ?? "") else { return nil }
            return RecurringRule(
                id: row.int("id")!, type: type, amount: row.int("amount") ?? 0, description: row.string("description"),
                categoryId: row.int("category_id"), categoryName: row.string("category_name"), categoryColor: row.string("category_color"),
                frequency: frequency, startDate: row.string("start_date") ?? "", endDate: row.string("end_date"), isActive: row.bool("is_active"))
        }
    }

    @discardableResult
    public func saveRecurringRule(id: Int? = nil, _ draft: RecurringDraft) throws -> Int {
        let values = [SQLValue(draft.type.rawValue), SQLValue(draft.amount), SQLValue(draft.description), SQLValue(draft.categoryId),
                      SQLValue(draft.frequency.rawValue), SQLValue(draft.startDate), SQLValue(draft.endDate)]
        if let id {
            try db.query("""
                UPDATE recurring_rules SET type = ?, amount = ?, description = ?, category_id = ?, frequency = ?,
                start_date = ?, end_date = ? WHERE id = ?
                """, values + [SQLValue(id)])
            return id
        }
        return try db.insert("""
            INSERT INTO recurring_rules (type, amount, description, category_id, frequency, start_date, end_date)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """, values)
    }

    public func setRecurringRule(_ id: Int, active: Bool) throws {
        try db.query("UPDATE recurring_rules SET is_active = ? WHERE id = ?", [SQLValue(active), SQLValue(id)])
    }

    /// Books every due occurrence not booked yet. Safe to call at any time.
    @discardableResult
    public func generateRecurring(today: String) throws -> Int {
        try db.transaction {
            var created = 0
            for rule in try recurringRules() where rule.isActive {
                let last = try db.query("SELECT MAX(date) AS date FROM transactions WHERE recurring_id = ?", [SQLValue(rule.id)]).first?.string("date")
                var date = last.map { Day.next(after: $0, every: rule.frequency) } ?? rule.startDate
                while date <= today, rule.endDate.map({ date <= $0 }) ?? true {
                    try db.insert("""
                        INSERT INTO transactions (type, amount, description, date, category_id, recurring_id) VALUES (?, ?, ?, ?, ?, ?)
                        """, [SQLValue(rule.type.rawValue), SQLValue(rule.amount), SQLValue(rule.description), SQLValue(date),
                              SQLValue(rule.categoryId), SQLValue(rule.id)])
                    created += 1
                    let next = Day.next(after: date, every: rule.frequency)
                    guard next > date else { break }
                    date = next
                }
            }
            return created
        }
    }

    static func stamp(_ date: Date = Date()) -> String {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyy-MM-dd-HHmmss"
        return formatter.string(from: date)
    }
}
