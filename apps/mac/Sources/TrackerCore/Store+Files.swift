import Foundation

public struct ImportReport: Equatable {
    public var counts: [String: Int]
    public var total: Int { counts.values.reduce(0, +) }
}

extension Store {
    // MARK: Backups

    /// Writes a consistent copy of the database and returns where.
    @discardableResult
    public func backup(named name: String) throws -> URL? {
        guard let backupsFolder else { return nil }
        let files = FileManager.default
        try files.createDirectory(at: backupsFolder, withIntermediateDirectories: true)
        let target = backupsFolder.appendingPathComponent("\(name).db")
        let partial = backupsFolder.appendingPathComponent("\(name).partial")
        try? files.removeItem(at: partial)
        try db.query("VACUUM INTO ?", [SQLValue(partial.path)])
        if files.fileExists(atPath: target.path) { try files.removeItem(at: target) }
        try files.moveItem(at: partial, to: target)
        return target
    }

    @discardableResult
    public func backupNow() throws -> URL? { try backup(named: "manuelle-\(Self.stamp())") }

    /// One automatic backup a day; the last 30 are kept. Other backups are never removed.
    public func dailyBackup(today: String) throws {
        guard let backupsFolder else { return }
        let files = FileManager.default
        guard !files.fileExists(atPath: backupsFolder.appendingPathComponent("auto-\(today).db").path) else { return }
        try backup(named: "auto-\(today)")
        let automatic = try files.contentsOfDirectory(atPath: backupsFolder.path)
            .filter { $0.hasPrefix("auto-") && $0.hasSuffix(".db") }.sorted()
        for old in automatic.dropLast(30) { try files.removeItem(at: backupsFolder.appendingPathComponent(old)) }
    }

    // MARK: Data from the web app

    public func isEmpty() throws -> Bool {
        for table in Schema.tables {
            if try !db.query("SELECT 1 AS found FROM \"\(table)\" LIMIT 1").isEmpty { return false }
        }
        return true
    }

    /// Replaces all data with a `wrangler d1 export` file, after a backup. The
    /// file is first loaded in a scratch database, so a bad one changes nothing.
    @discardableResult
    public func importCloudflareExport(_ sql: String) throws -> ImportReport {
        let scratch = try SQLiteDatabase(path: ":memory:")
        // A data-only export has no tables of its own.
        if sql.range(of: #"(^|\n)\s*CREATE TABLE"#, options: .regularExpression) == nil { try Schema.migrate(scratch) }
        try scratch.execute(script: "PRAGMA foreign_keys = OFF;")
        do { try scratch.execute(script: sql) } catch { throw StoreError.notAnExport }
        guard try scratch.tableExists("transactions"), try scratch.tableExists("categories") else { throw StoreError.notAnExport }

        if try !isEmpty() { try backup(named: "avant-import-\(Self.stamp())") }
        return try db.transaction {
            try db.execute(script: "PRAGMA defer_foreign_keys = ON;")
            for table in Schema.tables.reversed() { try db.query("DELETE FROM \"\(table)\"") }
            var counts: [String: Int] = [:]
            for table in Schema.tables where try scratch.tableExists(table) {
                let known = try db.columns(of: table)
                let shared = try scratch.columns(of: table).filter(known.contains)
                let list = shared.map { "\"\($0)\"" }.joined(separator: ", ")
                let marks = shared.map { _ in "?" }.joined(separator: ", ")
                let rows = try scratch.query("SELECT \(list) FROM \"\(table)\"")
                for row in rows { try db.query("INSERT INTO \"\(table)\" (\(list)) VALUES (\(marks))", shared.map { row[$0] }) }
                counts[table] = rows.count
            }
            return ImportReport(counts: counts)
        }
    }

    // MARK: Bank statements

    /// True for each row that matches a transaction already stored (same day, same
    /// signed amount). Two equal rows need two stored ones to both be duplicates.
    public func duplicates(of rows: [BankRow]) throws -> [Bool] {
        var stored: [String: Int] = [:]
        for month in Set(rows.map { String($0.date.prefix(7)) }) {
            for t in try transactions(.init(month: month)) { stored["\(t.date):\(t.signedAmount)", default: 0] += 1 }
        }
        return rows.map { row in
            let key = "\(row.date):\(row.amount)"
            guard let left = stored[key], left > 0 else { return false }
            stored[key] = left - 1
            return true
        }
    }

    /// The category most often given to each description, lowercased.
    public func categoryHabits() throws -> [String: Int] {
        var habits: [String: Int] = [:]
        for row in try db.query("""
            SELECT description, category_id, COUNT(*) AS uses FROM transactions
            WHERE description IS NOT NULL AND category_id IS NOT NULL
            GROUP BY description, category_id ORDER BY uses
            """) {
            habits[row.string("description")!.lowercased()] = row.int("category_id")
        }
        return habits
    }

    /// Books all rows, or none if one fails.
    public func importBankRows(_ rows: [BankRow], filename: String) throws {
        let habits = try categoryHabits()
        let rows = rows.filter { $0.amount != 0 }
        try db.transaction {
            for row in rows {
                try saveTransaction(TransactionDraft(
                    type: row.amount > 0 ? .income : .expense, amount: abs(row.amount),
                    description: row.description.isEmpty ? nil : row.description, date: row.date,
                    categoryId: habits[row.description.lowercased()]))
            }
            try db.query("INSERT INTO bank_imports (filename, row_count, status) VALUES (?, ?, 'completed')",
                         [SQLValue(filename), SQLValue(rows.count)])
        }
    }
}
