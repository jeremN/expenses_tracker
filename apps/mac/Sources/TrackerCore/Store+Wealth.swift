import Foundation

extension Store {
    public func accounts() throws -> [Account] {
        try db.query("SELECT * FROM accounts ORDER BY is_active DESC, current_value DESC, name").compactMap { row in
            guard let kind = AccountKind(rawValue: row.string("kind") ?? "") else { return nil }
            return Account(
                id: row.int("id")!, name: row.string("name") ?? "", kind: kind, type: AccountType(rawValue: row.string("type") ?? "") ?? .other,
                isTracked: row.string("valuation") == "tracked", value: row.int("current_value") ?? 0,
                institution: row.string("institution"), isActive: row.bool("is_active"))
        }
    }

    /// A tracked account takes its value from its holdings, and keeps the one it
    /// has until the first is added.
    @discardableResult
    public func saveAccount(id: Int? = nil, _ draft: AccountDraft) throws -> Int {
        let values = [SQLValue(draft.name), SQLValue(draft.kind.rawValue), SQLValue(draft.type.rawValue),
                      SQLValue(draft.institution), SQLValue(draft.isActive), SQLValue(draft.isTracked ? "tracked" : "manual")]
        return try db.transaction {
            guard let id else {
                return try db.insert("""
                    INSERT INTO accounts (name, kind, type, institution, is_active, valuation, current_value) VALUES (?, ?, ?, ?, ?, ?, ?)
                    """, values + [SQLValue(draft.value)])
            }
            try db.query("""
                UPDATE accounts SET name = ?, kind = ?, type = ?, institution = ?, is_active = ?, valuation = ?,
                updated_at = current_timestamp WHERE id = ?
                """, values + [SQLValue(id)])
            if !draft.isTracked {
                try db.query("UPDATE accounts SET current_value = ? WHERE id = ?", [SQLValue(draft.value), SQLValue(id)])
            } else if try !db.query("SELECT 1 AS found FROM holdings WHERE account_id = ? LIMIT 1", [SQLValue(id)]).isEmpty {
                try sumHoldings(accountId: id)
            }
            return id
        }
    }

    /// Its holdings and history go; transfers stay, with this side left blank.
    public func deleteAccount(_ id: Int) throws {
        try db.transaction {
            for sql in [
                "DELETE FROM holdings WHERE account_id = ?",
                "DELETE FROM account_valuations WHERE account_id = ?",
                "UPDATE asset_transfers SET from_account_id = NULL WHERE from_account_id = ?",
                "UPDATE asset_transfers SET to_account_id = NULL WHERE to_account_id = ?",
                "DELETE FROM accounts WHERE id = ?",
            ] { try db.query(sql, [SQLValue(id)]) }
        }
    }

    /// Sets the balance seen at the bank. For cash accounts and credit cards the
    /// gap is booked in the Reconciliation category; elsewhere it is a revaluation.
    public func reconcile(accountId: Int, value: Int, date: String) throws {
        try db.transaction {
            guard let account = try accounts().first(where: { $0.id == accountId }) else { throw StoreError.notFound }
            let delta = value - account.value
            if delta != 0, account.type.isCashFlow {
                // Owing more is an expense, the mirror image of an asset growing.
                let isIncome = account.kind == .asset ? delta > 0 : delta < 0
                try db.query("INSERT INTO categories (name) VALUES (?) ON CONFLICT (name) DO NOTHING", [SQLValue(Self.reconciliationCategory)])
                let category = try db.query("SELECT id FROM categories WHERE name = ?", [SQLValue(Self.reconciliationCategory)]).first?.int("id")
                try saveTransaction(TransactionDraft(type: isIncome ? .income : .expense, amount: abs(delta),
                                                     description: "Rapprochement : \(account.name)", date: date, categoryId: category))
            }
            try db.query("""
                INSERT INTO account_valuations (account_id, date, value) VALUES (?, ?, ?)
                ON CONFLICT (account_id, date) DO UPDATE SET value = excluded.value
                """, [SQLValue(accountId), SQLValue(date), SQLValue(value)])
            try db.query("UPDATE accounts SET current_value = ?, updated_at = current_timestamp WHERE id = ?", [SQLValue(value), SQLValue(accountId)])
        }
    }

    /// Active accounts only.
    public func netWorth() throws -> NetWorth {
        let active = try accounts().filter(\.isActive)
        let sum = { (kind: AccountKind) in active.filter { $0.kind == kind }.reduce(0) { $0 + $1.value } }
        return NetWorth(assets: sum(.asset), liabilities: sum(.liability))
    }

    /// Oldest first.
    public func netWorthSnapshots() throws -> [NetWorthSnapshot] {
        try db.query("SELECT * FROM net_worth_snapshots ORDER BY date").map {
            NetWorthSnapshot(id: $0.int("id")!, date: $0.string("date")!, assets: $0.int("total_assets") ?? 0,
                             liabilities: $0.int("total_liabilities") ?? 0, total: $0.int("net_worth") ?? 0)
        }
    }

    /// One snapshot a day: a second one replaces the first.
    public func takeNetWorthSnapshot(date: String) throws {
        let now = try netWorth()
        try db.query("""
            INSERT INTO net_worth_snapshots (date, total_assets, total_liabilities, net_worth) VALUES (?, ?, ?, ?)
            ON CONFLICT (date) DO UPDATE SET total_assets = excluded.total_assets,
              total_liabilities = excluded.total_liabilities, net_worth = excluded.net_worth
            """, [SQLValue(date), SQLValue(now.assets), SQLValue(now.liabilities), SQLValue(now.total)])
    }

    public func deleteNetWorthSnapshot(_ id: Int) throws {
        try db.query("DELETE FROM net_worth_snapshots WHERE id = ?", [SQLValue(id)])
    }
}
