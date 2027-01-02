import Foundation

/// What a category cost over a month. `id` is nil for spending without a category.
public struct CategoryTotal: Hashable {
    public var id: Int?
    public var name: String?
    public var color: String?
    public var total: Int

    public init(id: Int?, name: String?, color: String? = nil, total: Int) {
        self.id = id
        self.name = name
        self.color = color
        self.total = total
    }
}

/// The month in money: one month's figures turned into the facts the recap page
/// writes up, so that every sentence rests on a tested number.
public struct Recap {
    public enum Kind { case empty, saved, overspent }

    public struct Line: Hashable {
        public var category: CategoryTotal
        /// Share of the month's spending, 0...1.
        public var share: Double
        /// Against the month before; nil when the category cost nothing then.
        public var change: Int?
    }

    public struct Overrun: Hashable {
        public var name: String
        public var by: Int
    }

    public var month: String
    public var income: Int
    public var expenses: Int
    public var net: Int { income - expenses }
    public var kind: Kind
    /// Share of income kept; nil without income.
    public var savingsRate: Double?
    /// 0.12 means spending rose by 12 %; nil without spending the month before.
    public var spendChange: Double?
    public var categories: [Line]
    public var riser: Line?
    public var faller: Line?
    public var biggest: [Transaction]
    public var budgetCount: Int
    public var overruns: [Overrun]
    public var netWorthChange: Int?
    public var netWorthEnd: Int?

    /// Under €10, a swing isn't news.
    static let minimumMove = 1000

    public init(now: MonthSummary, before: MonthSummary, categories: [CategoryTotal], previousCategories: [CategoryTotal],
                expenses list: [Transaction], budgets: [BudgetLine], snapshots: [NetWorthSnapshot]) {
        month = now.month
        income = now.income
        expenses = now.expenses
        kind = now.income == 0 && now.expenses == 0 ? .empty : now.balance >= 0 ? .saved : .overspent
        savingsRate = now.income > 0 ? Double(now.balance) / Double(now.income) : nil
        spendChange = before.expenses > 0 ? Double(now.expenses - before.expenses) / Double(before.expenses) : nil

        let previous = Dictionary(previousCategories.map { ($0.id, $0.total) }, uniquingKeysWith: +)
        var lines: [Line] = []
        for category in categories where category.total > 0 {
            lines.append(Line(category: category,
                              share: now.expenses > 0 ? Double(category.total) / Double(now.expenses) : 0,
                              change: previous[category.id].map { category.total - $0 }))
        }
        lines.sort { $0.category.total > $1.category.total }
        self.categories = lines

        // A category that vanished counts as a fall.
        let present = Set(lines.map(\.category.id))
        var moves: [(line: Line, delta: Int)] = lines.map { ($0, $0.change ?? $0.category.total) }
        for old in previousCategories where old.total > 0 && !present.contains(old.id) {
            var gone = old
            gone.total = 0
            moves.append((Line(category: gone, share: 0, change: -old.total), -old.total))
        }
        if !previousCategories.isEmpty {
            riser = moves.filter { $0.delta >= Self.minimumMove }.max { $0.delta < $1.delta }?.line
            faller = moves.filter { $0.delta <= -Self.minimumMove }.min { $0.delta < $1.delta }?.line
        }

        // Balance corrections aren't purchases.
        let purchases = list.filter { $0.categoryName != Store.reconciliationCategory }
        biggest = Array(purchases.sorted { $0.amount != $1.amount ? $0.amount > $1.amount : $0.date < $1.date }.prefix(3))

        let budgeted = budgets.filter { ($0.budget ?? 0) > 0 }
        budgetCount = budgeted.count
        overruns = budgeted.filter { $0.spent > $0.budget! }
            .map { Overrun(name: $0.categoryName, by: $0.spent - $0.budget!) }
            .sorted { $0.by > $1.by }

        let first = now.month + "-01", last = now.month + "-31"
        let sorted = snapshots.sorted { $0.date < $1.date }
        if let end = sorted.last(where: { $0.date >= first && $0.date <= last }), let start = sorted.last(where: { $0.date < first }) {
            netWorthChange = end.total - start.total
            netWorthEnd = end.total
        }
    }
}

extension Store {
    /// The month's expenses by category, biggest first, balance corrections left out.
    public func categoryTotals(month: String) throws -> [CategoryTotal] {
        try db.query("""
            SELECT c.id, c.name, c.color, SUM(t.amount) AS total
            FROM transactions t LEFT JOIN categories c ON c.id = t.category_id
            WHERE t.type = 'expense' AND substr(t.date, 1, 7) = ? AND c.name IS NOT ?
            GROUP BY c.id ORDER BY total DESC
            """, [SQLValue(month), SQLValue(Self.reconciliationCategory)]).map {
            CategoryTotal(id: $0.int("id"), name: $0.string("name"), color: $0.string("color"), total: $0.int("total") ?? 0)
        }
    }

    public func recap(month: String) throws -> Recap {
        let previous = Day.adding(months: -1, toMonth: month)
        let months = try monthSummaries(from: previous, to: month)
        return Recap(now: months[1], before: months[0],
                     categories: try categoryTotals(month: month), previousCategories: try categoryTotals(month: previous),
                     expenses: try transactions(.init(month: month, type: .expense)),
                     budgets: try budgetLines(month: month), snapshots: try netWorthSnapshots())
    }
}
