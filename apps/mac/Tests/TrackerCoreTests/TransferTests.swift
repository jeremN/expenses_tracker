import XCTest
@testable import TrackerCore

final class TransferTests: XCTestCase {
    private var store: Store!

    override func setUpWithError() throws { store = try Store() }

    private func values() throws -> [String: Int] {
        Dictionary(uniqueKeysWithValues: try store.accounts().map { ($0.name, $0.value) })
    }

    func testTransfersMoveBalancesAndCanBeUndone() throws {
        let bank = try store.saveAccount(.init(name: "Courant", kind: .asset, type: .checking, value: 1000))
        let loan = try store.saveAccount(.init(name: "Prêt", kind: .liability, type: .loan, value: 500))
        let before = try store.netWorth().total
        let id = try store.addTransfer(.init(date: "2027-01-02", amount: 300, fromId: bank, toId: loan, countsAsCashFlow: true))
        XCTAssertEqual(try values(), ["Courant": 700, "Prêt": 200], "paying a debt lowers it")
        XCTAssertEqual(try store.netWorth().total, before)
        XCTAssertEqual(try store.transactions().count, 0, "never cash flow between two accounts")
        XCTAssertEqual(try store.transfers().first?.toName, "Prêt")
        try store.deleteTransfer(id)
        XCTAssertEqual(try values(), ["Courant": 1000, "Prêt": 500])
    }

    func testExternalTransferCanBookCashFlow() throws {
        let bank = try store.saveAccount(.init(name: "Courant", kind: .asset, type: .checking, value: 1000))
        try store.addTransfer(.init(date: "2027-01-02", amount: 50, fromId: bank, toId: nil))
        let gift = try store.addTransfer(.init(date: "2027-01-02", amount: 200, fromId: nil, toId: bank, note: "Cadeau", countsAsCashFlow: true))
        XCTAssertEqual(try values(), ["Courant": 1150])
        let booked = try store.transactions()
        XCTAssertEqual(booked.map(\.signedAmount), [200])
        try store.splitTransaction(booked[0].id, into: [(nil, 150), (nil, 50)])
        try store.deleteTransfer(gift)
        XCTAssertEqual(try store.transactions().count, 0, "every part goes with the transfer")
        XCTAssertEqual(try values(), ["Courant": 950])
    }

    func testImpossibleTransfersChangeNothing() throws {
        let bank = try store.saveAccount(.init(name: "Courant", kind: .asset, type: .checking, value: 1000))
        let tracked = try store.saveAccount(.init(name: "Titres", kind: .asset, type: .brokerage, value: 10, isTracked: true))
        for (from, to) in [(nil, nil), (bank, bank), (bank, tracked), (bank, 99)] as [(Int?, Int?)] {
            XCTAssertThrowsError(try store.addTransfer(.init(date: "2027-01-02", amount: 1, fromId: from, toId: to)))
        }
        XCTAssertThrowsError(try store.addTransfer(.init(date: "2027-01-02", amount: 0, fromId: bank, toId: nil)))
        XCTAssertEqual(try values(), ["Courant": 1000, "Titres": 10])
        XCTAssertEqual(try store.transfers().count, 0)
    }

    func testSplitAndJoin() throws {
        let food = try store.saveCategory(name: "Courses", color: nil)
        let home = try store.saveCategory(name: "Maison", color: nil)
        try store.saveRecurringRule(.init(type: .expense, amount: 1000, description: "Ticket", categoryId: food, frequency: .monthly, startDate: "2027-01-01"))
        try store.generateRecurring(today: "2027-01-02")
        let id = try store.transactions()[0].id
        XCTAssertThrowsError(try store.splitTransaction(id, into: [(food, 600), (home, 300)]), "parts must add up")
        XCTAssertThrowsError(try store.splitTransaction(id, into: [(food, 1000)]))
        XCTAssertThrowsError(try store.splitTransaction(id, into: [(food, 1100), (home, -100)]))
        try store.splitTransaction(id, into: [(food, 600), (home, 400)])
        XCTAssertEqual(try store.generateRecurring(today: "2027-01-02"), 0, "a split occurrence is not booked again")
        let second = try store.transactions().first { $0.id != id }!
        try store.splitTransaction(second.id, into: [(home, 300), (nil, 100)])
        XCTAssertEqual(try store.categoryTotals(month: "2027-01").map(\.total), [600, 300, 100])
        XCTAssertEqual(Set(try store.transactions().map(\.splitGroup)), [id], "parts of a part stay in the same group")
        try store.joinSplit(id)
        let joined = try store.transactions()
        XCTAssertEqual(joined.map(\.amount), [1000])
        XCTAssertEqual(joined.map(\.categoryId), [food])
        XCTAssertEqual(joined.map(\.splitGroup), [nil])
    }

    func testInvestmentSnapshots() throws {
        try store.addInvestmentSnapshot(date: "2027-01-02", value: 200, note: "Versement")
        try store.addInvestmentSnapshot(date: "2026-12-01", value: 100, note: nil)
        XCTAssertEqual(try store.investmentSnapshots().map(\.value), [100, 200])
        try store.deleteInvestmentSnapshot(try store.investmentSnapshots()[0].id)
        XCTAssertEqual(try store.investmentSnapshots().map(\.note), ["Versement"])
    }
}
