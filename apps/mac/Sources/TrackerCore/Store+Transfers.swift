import Foundation

/// Money moved between two accounts. A missing side is outside the tracked accounts.
public struct Transfer: Identifiable, Hashable {
    public var id: Int
    public var date: String
    public var amount: Int
    public var note: String?
    public var fromId: Int?
    public var toId: Int?
    public var fromName: String?
    public var toName: String?
    /// The income or expense booked along with it.
    public var transactionId: Int?
}

public struct TransferDraft {
    public var date: String
    public var amount: Int
    public var fromId: Int?
    public var toId: Int?
    public var note: String?
    /// Books an income or expense too. Only counts when one side is outside.
    public var countsAsCashFlow: Bool

    public init(date: String, amount: Int, fromId: Int?, toId: Int?, note: String? = nil, countsAsCashFlow: Bool = false) {
        self.date = date
        self.amount = amount
        self.fromId = fromId
        self.toId = toId
        self.note = note
        self.countsAsCashFlow = countsAsCashFlow
    }
}

/// The value of all investments on a day, as noted by the user.
public struct InvestmentSnapshot: Identifiable, Hashable {
    public var id: Int
    public var date: String
    public var value: Int
    public var note: String?
}

extension Store {
    // MARK: Transfers

    /// Newest first.
    public func transfers() throws -> [Transfer] {
        try db.query("""
            SELECT t.*, f.name AS from_name, d.name AS to_name FROM asset_transfers t
            LEFT JOIN accounts f ON f.id = t.from_account_id LEFT JOIN accounts d ON d.id = t.to_account_id
            ORDER BY t.date DESC, t.id DESC
            """).map {
            Transfer(id: $0.int("id")!, date: $0.string("date")!, amount: $0.int("amount") ?? 0, note: $0.string("note"),
                     fromId: $0.int("from_account_id"), toId: $0.int("to_account_id"), fromName: $0.string("from_name"),
                     toName: $0.string("to_name"), transactionId: $0.int("transaction_id"))
        }
    }

    /// Between two accounts, net worth stays the same. Tracked accounts can't take
    /// part: their holdings set their value.
    @discardableResult
    public func addTransfer(_ draft: TransferDraft) throws -> Int {
        try db.transaction {
            let sides = [draft.fromId, draft.toId].compactMap { $0 }
            guard draft.amount > 0, !sides.isEmpty, draft.fromId != draft.toId else { throw StoreError.invalidTransfer }
            let accounts = try accounts()
            for id in sides {
                guard let account = accounts.first(where: { $0.id == id }) else { throw StoreError.notFound }
                guard !account.isTracked else { throw StoreError.invalidTransfer }
            }
            var transaction: Int?
            if draft.countsAsCashFlow, sides.count == 1 {
                let comesIn = draft.toId != nil
                transaction = try saveTransaction(TransactionDraft(type: comesIn ? .income : .expense, amount: draft.amount,
                                                                   description: draft.note ?? (comesIn ? "Virement reçu" : "Virement émis"),
                                                                   date: draft.date))
            }
            try move(draft.amount, from: draft.fromId, to: draft.toId)
            return try db.insert("""
                INSERT INTO asset_transfers (date, amount, note, from_account_id, to_account_id, transaction_id) VALUES (?, ?, ?, ?, ?, ?)
                """, [SQLValue(draft.date), SQLValue(draft.amount), SQLValue(draft.note), SQLValue(draft.fromId), SQLValue(draft.toId),
                      SQLValue(transaction)])
        }
    }

    /// Undoes it: balances go back, and the income or expense it booked goes, split or not.
    public func deleteTransfer(_ id: Int) throws {
        try db.transaction {
            guard let transfer = try transfers().first(where: { $0.id == id }) else { throw StoreError.notFound }
            try move(-transfer.amount, from: transfer.fromId, to: transfer.toId)
            try db.query("DELETE FROM asset_transfers WHERE id = ?", [SQLValue(id)])
            if let booked = transfer.transactionId {
                let all = try db.query("""
                    SELECT id FROM transactions WHERE id = ?1 OR split_group = (SELECT split_group FROM transactions WHERE id = ?1)
                    """, [SQLValue(booked)]).compactMap { $0.int("id") }
                try deleteTransactions(Set(all))
            }
        }
    }

    /// Money leaving an asset lowers it; money leaving a debt raises it. Accounts
    /// that have become tracked since are left alone.
    private func move(_ amount: Int, from: Int?, to: Int?) throws {
        for (id, change) in [(from, -amount), (to, amount)] {
            guard let id else { continue }
            try db.query("""
                UPDATE accounts SET updated_at = current_timestamp,
                  current_value = current_value + CASE WHEN kind = 'asset' THEN ? ELSE ? END
                WHERE id = ? AND valuation = 'manual'
                """, [SQLValue(change), SQLValue(-change), SQLValue(id)])
        }
    }

    // MARK: Split transactions

    /// Each part is an ordinary transaction, so budgets and stats need no special
    /// case. The first stays on the original row, which keeps its recurring link.
    public func splitTransaction(_ id: Int, into parts: [(categoryId: Int?, amount: Int)]) throws {
        try db.transaction {
            guard let row = try db.query("SELECT * FROM transactions WHERE id = ?", [SQLValue(id)]).first else { throw StoreError.notFound }
            guard parts.count > 1, parts.allSatisfy({ $0.amount > 0 }), parts.reduce(0, { $0 + $1.amount }) == row.int("amount") else {
                throw StoreError.invalidSplit
            }
            let group = row.int("split_group") ?? id
            try db.query("UPDATE transactions SET amount = ?, category_id = ?, split_group = ?, updated_at = current_timestamp WHERE id = ?",
                         [SQLValue(parts[0].amount), SQLValue(parts[0].categoryId), SQLValue(group), SQLValue(id)])
            for part in parts.dropFirst() {
                try db.insert("INSERT INTO transactions (type, amount, description, date, category_id, split_group) VALUES (?, ?, ?, ?, ?, ?)",
                              [SQLValue(row.string("type")), SQLValue(part.amount), SQLValue(row.string("description")), SQLValue(row.string("date")),
                               SQLValue(part.categoryId), SQLValue(group)])
            }
        }
    }

    /// The oldest part takes the whole amount and keeps its category.
    public func joinSplit(_ group: Int) throws {
        try db.transaction {
            let parts = try db.query("SELECT id, amount FROM transactions WHERE split_group = ? ORDER BY id", [SQLValue(group)])
            guard let first = parts.first?.int("id") else { throw StoreError.notFound }
            let total = parts.reduce(0) { $0 + ($1.int("amount") ?? 0) }
            try deleteTransactions(Set(parts.dropFirst().compactMap { $0.int("id") }))
            try db.query("UPDATE transactions SET amount = ?, split_group = NULL, updated_at = current_timestamp WHERE id = ?",
                         [SQLValue(total), SQLValue(first)])
        }
    }

    // MARK: Investment snapshots

    /// Oldest first.
    public func investmentSnapshots() throws -> [InvestmentSnapshot] {
        try db.query("SELECT * FROM investment_snapshots ORDER BY date, id").map {
            InvestmentSnapshot(id: $0.int("id")!, date: $0.string("date")!, value: $0.int("total_value") ?? 0, note: $0.string("note"))
        }
    }

    public func addInvestmentSnapshot(date: String, value: Int, note: String?) throws {
        try db.insert("INSERT INTO investment_snapshots (date, total_value, note) VALUES (?, ?, ?)", [SQLValue(date), SQLValue(value), SQLValue(note)])
    }

    public func deleteInvestmentSnapshot(_ id: Int) throws {
        try db.query("DELETE FROM investment_snapshots WHERE id = ?", [SQLValue(id)])
    }
}
