import Foundation

/// A line of a tracked account: shares, funds, coins.
public struct Holding: Identifiable, Hashable {
    public var id: Int
    public var accountId: Int
    public var name: String
    public var symbol: String?
    public var quantity: Double?
    /// Total invested, in cents.
    public var costBasis: Int?
    public var value: Int

    public var gain: Int? { costBasis.map { value - $0 } }
}

public struct HoldingDraft {
    public var name: String
    public var symbol: String?
    public var quantity: Double?
    public var costBasis: Int?
    public var value: Int

    public init(name: String, symbol: String? = nil, quantity: Double? = nil, costBasis: Int? = nil, value: Int) {
        self.name = name
        self.symbol = symbol
        self.quantity = quantity
        self.costBasis = costBasis
        self.value = value
    }
}

extension Store {
    public func holdings() throws -> [Holding] {
        try db.query("SELECT * FROM holdings ORDER BY market_value DESC, name").map {
            Holding(id: $0.int("id")!, accountId: $0.int("account_id")!, name: $0.string("name") ?? "", symbol: $0.string("symbol"),
                    quantity: $0.double("quantity"), costBasis: $0.int("cost_basis"), value: $0.int("market_value") ?? 0)
        }
    }

    @discardableResult
    public func saveHolding(id: Int? = nil, accountId: Int, _ draft: HoldingDraft) throws -> Int {
        try db.transaction {
            let values = [SQLValue(draft.name), SQLValue(draft.symbol), SQLValue(draft.quantity), SQLValue(draft.costBasis), SQLValue(draft.value)]
            let saved: Int
            if let id {
                try db.query("""
                    UPDATE holdings SET name = ?, symbol = ?, quantity = ?, cost_basis = ?, market_value = ?,
                    updated_at = current_timestamp WHERE id = ?
                    """, values + [SQLValue(id)])
                saved = id
            } else {
                saved = try db.insert("""
                    INSERT INTO holdings (name, symbol, quantity, cost_basis, market_value, account_id) VALUES (?, ?, ?, ?, ?, ?)
                    """, values + [SQLValue(accountId)])
            }
            try sumHoldings(accountId: accountId)
            return saved
        }
    }

    public func deleteHolding(_ holding: Holding) throws {
        try db.transaction {
            try db.query("DELETE FROM holdings WHERE id = ?", [SQLValue(holding.id)])
            try sumHoldings(accountId: holding.accountId)
        }
    }

    /// A tracked account is worth the sum of its holdings.
    func sumHoldings(accountId: Int) throws {
        try db.query("""
            UPDATE accounts SET updated_at = current_timestamp,
              current_value = COALESCE((SELECT SUM(market_value) FROM holdings WHERE account_id = accounts.id), 0)
            WHERE id = ? AND valuation = 'tracked'
            """, [SQLValue(accountId)])
    }
}
