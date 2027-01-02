import XCTest
@testable import TrackerCore

final class DayTests: XCTestCase {
    func testStepsClampToTheMonth() {
        XCTAssertEqual(Day.next(after: "2026-01-31", every: .monthly), "2026-02-28")
        XCTAssertEqual(Day.next(after: "2026-12-15", every: .monthly), "2027-01-15")
        XCTAssertEqual(Day.next(after: "2028-02-29", every: .yearly), "2029-02-28")
        XCTAssertEqual(Day.next(after: "2026-12-28", every: .weekly), "2027-01-04")
        XCTAssertEqual(Day.adding(months: -2, toMonth: "2027-01"), "2026-11")
        XCTAssertEqual(Day.days(from: "2026-12-31", to: "2027-01-02"), 2)
    }

    func testLocalDayRoundTripsInAnyTimeZone() {
        for id in ["Europe/Paris", "Pacific/Kiritimati", "Pacific/Pago_Pago"] {
            let zone = TimeZone(identifier: id)!
            XCTAssertEqual(Day.string(from: Day.date(from: "2026-03-29", timeZone: zone)!, timeZone: zone), "2026-03-29")
        }
    }
}

final class PlanningTests: XCTestCase {
    private func rule(_ id: Int, _ frequency: Frequency, start: String, end: String? = nil, active: Bool = true, category: Int? = nil) -> RecurringRule {
        RecurringRule(id: id, type: .expense, amount: 1000, categoryId: category, frequency: frequency, startDate: start, endDate: end, isActive: active)
    }

    func testUpcomingSkipsTodayPausedAndEnded() {
        let found = Planning.upcoming([
            rule(1, .weekly, start: "2026-12-26"), rule(2, .monthly, start: "2026-01-05"),
            rule(3, .monthly, start: "2026-01-04", active: false), rule(4, .weekly, start: "2026-12-03", end: "2027-01-07"),
        ], today: "2027-01-02", days: 7)
        XCTAssertEqual(found.map(\.id), ["2-2027-01-05", "4-2027-01-07", "1-2027-01-09"])
        XCTAssertEqual(found.first?.inDays, 3)
    }

    func testBudgetAlertExtrapolatesOnlyVariableSpend() {
        let line = { (id: Int, spent: Int) in BudgetLine(categoryId: id, categoryName: "", categoryColor: nil, budget: 10_000, spent: spent) }
        let spend = { (id: Int, amount: Int) in Transaction(id: 0, type: .expense, amount: amount, date: "2027-01-05", categoryId: id) }
        let lines = [line(1, 5000), line(2, 9000), line(3, 12_000)]
        // 1: small daily spend, heading to 15 000. 2: one lump, so it stays at 9 000. 3: already over.
        let expenses = [spend(1, 2500), spend(1, 2500), spend(2, 9000), spend(3, 12_000)]
        let alerts = Planning.budgetAlerts(lines, expenses: expenses, upcoming: [], day: 10, daysInMonth: 30)
        XCTAssertEqual(alerts.map(\.id), [1])
        XCTAssertEqual(alerts.first?.projected, 15_000)
        XCTAssertTrue(Planning.budgetAlerts(lines, expenses: expenses, upcoming: [], day: 5, daysInMonth: 30).isEmpty)
    }
}

final class BankCSVTests: XCTestCase {
    func testAmounts() {
        let cases: [(String, Int?)] = [
            ("1.234,56", 123_456), ("1,234.56", 123_456), ("1 234,56 €", 123_456), ("-12,5", -1250), ("\u{2212}12,50", -1250),
            ("(100.00)", -10_000), ("1,234", 123_400), ("12", 1200), ("+3.10", 310), ("1e10", nil), ("", nil), ("abc", nil),
        ]
        for (text, cents) in cases { XCTAssertEqual(BankCSV.cents(text), cents, text) }
    }

    func testDates() {
        let cases: [(String, String?)] = [
            ("03/04/2026", "2026-04-03"), ("01/15/26", "2026-01-15"), ("2026-02-30", nil), ("2026/2/3", "2026-02-03"),
            ("31.12.99", "1999-12-31"), ("2026-02-03 10:22", "2026-02-03"), ("hier", nil),
        ]
        for (text, day) in cases { XCTAssertEqual(BankCSV.date(text), day, text) }
    }

    func testFrenchStatementWithDebitAndCredit() {
        let csv = BankCSV("Date;Libellé;Débit;Crédit\r\n02/01/2026;\"CARTE; \"\"LE\nBON\"\"\";12,30;\r\n03/01/2026;SALAIRE;;2 000,00\r\n;vide;;\r\n")
        let rows = csv.rows(csv.detectMapping())
        XCTAssertEqual(rows.map(\.amount), [-1230, 200_000])
        XCTAssertEqual(rows.first?.description, "CARTE; \"LE\nBON\"")
    }

    func testSingleAmountColumn() {
        let csv = BankCSV("date,label,amount\n2026-01-02,Café,-3.50\n2026-01-03,?,n/a")
        XCTAssertEqual(csv.rows(csv.detectMapping()), [BankRow(id: 0, date: "2026-01-02", description: "Café", amount: -350)])
    }
}
