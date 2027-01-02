import XCTest
@testable import TrackerCore

final class RecapTests: XCTestCase {
    private func recap(_ categories: [CategoryTotal], expenses: Int = 200_000, previous: Int = 160_000) -> Recap {
        let expense = { (id: Int, amount: Int, date: String, category: String) in
            Transaction(id: id, type: .expense, amount: amount, date: date, categoryName: category)
        }
        return Recap(
            now: MonthSummary(month: "2026-11", income: 300_000, expenses: expenses),
            before: MonthSummary(month: "2026-10", income: 300_000, expenses: previous),
            categories: categories,
            previousCategories: previous == 0 ? [] : [.init(id: 1, name: "Logement", total: 120_000), .init(id: 2, name: "Courses", total: 30_000),
                                                      .init(id: 4, name: "Voyages", total: 10_000)],
            expenses: [expense(1, 120_000, "2026-11-01", "Logement"), expense(2, 5000, "2026-11-03", "Courses"), expense(3, 9000, "2026-11-08", "Sorties"),
                       expense(4, 9000, "2026-11-02", "Courses"), expense(5, 500_000, "2026-11-02", Store.reconciliationCategory)],
            budgets: [BudgetLine(categoryId: 2, categoryName: "Courses", budget: 40_000, spent: 50_000),
                      BudgetLine(categoryId: 3, categoryName: "Sorties", budget: 40_000, spent: 30_000),
                      BudgetLine(categoryId: 5, categoryName: "Loisirs", budget: nil, spent: 0)],
            snapshots: [("2026-10-31", 1_800_000), ("2026-11-30", 1_900_000), ("2026-12-01", 999)].enumerated().map {
                NetWorthSnapshot(id: $0.offset, date: $0.element.0, assets: 0, liabilities: 0, total: $0.element.1)
            })
    }

    private let categories: [CategoryTotal] = [.init(id: 1, name: "Logement", total: 120_000), .init(id: 2, name: "Courses", total: 50_000),
                                               .init(id: 3, name: "Sorties", total: 30_000)]

    func testFactsOfAMonth() {
        let recap = recap(categories)
        XCTAssertEqual(recap.kind, .saved)
        XCTAssertEqual(recap.savingsRate!, 1.0 / 3, accuracy: 0.0001)
        XCTAssertEqual(recap.spendChange, 0.25)
        XCTAssertEqual(recap.categories.map(\.change), [0, 20_000, nil])
        XCTAssertEqual(recap.categories.map(\.share), [0.6, 0.25, 0.15])
        XCTAssertEqual(recap.riser?.category.name, "Sorties", "a new category counts in full")
        XCTAssertEqual(recap.faller?.category.name, "Voyages", "a category that vanished counts as a fall")
        XCTAssertEqual(recap.faller?.change, -10_000)
        XCTAssertEqual(recap.biggest.map(\.id), [1, 4, 3], "corrections aren't purchases; ties go to the earliest")
        XCTAssertEqual(recap.budgetCount, 2)
        XCTAssertEqual(recap.overruns, [.init(name: "Courses", by: 10_000)])
        XCTAssertEqual(recap.netWorthChange, 100_000)
        XCTAssertEqual(recap.netWorthEnd, 1_900_000)
    }

    func testWithoutABaseThereAreNoMovers() {
        let recap = recap(categories, expenses: 400_000, previous: 0)
        XCTAssertEqual(recap.kind, .overspent)
        XCTAssertNil(recap.spendChange)
        XCTAssertNil(recap.riser)
        XCTAssertNil(recap.faller)
    }

    func testCategoryTotalsKeepUncategorizedAndLeaveCorrectionsOut() throws {
        let store = try Store()
        let food = try store.saveCategory(name: "Courses", color: nil)
        let fix = try store.saveCategory(name: Store.reconciliationCategory, color: nil)
        for (amount, category) in [(100, food), (200, food), (900, nil), (5000, fix)] as [(Int, Int?)] {
            try store.saveTransaction(.init(type: .expense, amount: amount, date: "2026-11-30", categoryId: category))
        }
        try store.saveTransaction(.init(type: .income, amount: 7000, date: "2026-11-30"))
        XCTAssertEqual(try store.categoryTotals(month: "2026-11").map(\.total), [900, 300])
        XCTAssertEqual(try store.recap(month: "2026-11").net, 5800)
        XCTAssertEqual(try store.recap(month: "2026-12").kind, .empty)
    }
}
