import Foundation

public enum FlowType: String, CaseIterable, Identifiable {
    case expense, income
    public var id: Self { self }
}

public enum Frequency: String, CaseIterable, Identifiable {
    case weekly, monthly, yearly
    public var id: Self { self }
}

public enum AccountKind: String, CaseIterable, Identifiable {
    case asset, liability
    public var id: Self { self }
}

public enum AccountType: String, CaseIterable, Identifiable {
    case cash, checking, savings, brokerage, retirement
    case realEstate = "real_estate"
    case crypto, vehicle, loan
    case creditCard = "credit_card"
    case other
    public var id: Self { self }

    /// Reconciling these books the gap as income or expense. Anything else is a
    /// revaluation. Loans are left out on purpose: paying one down moves cash,
    /// it does not earn any.
    public var isCashFlow: Bool { [.cash, .checking, .savings, .creditCard].contains(self) }
}

/// Amounts are always positive cents; `type` carries the sign.
public struct Transaction: Identifiable, Hashable {
    public var id: Int
    public var type: FlowType
    public var amount: Int
    public var description: String?
    public var date: String
    public var categoryId: Int?
    public var categoryName: String?
    public var categoryColor: String?
    public var recurringId: Int?
    public var splitGroup: Int?

    public var signedAmount: Int { type == .income ? amount : -amount }
}

public struct TransactionDraft {
    public var type: FlowType
    public var amount: Int
    public var description: String?
    public var date: String
    public var categoryId: Int?

    public init(type: FlowType, amount: Int, description: String? = nil, date: String, categoryId: Int? = nil) {
        self.type = type
        self.amount = amount
        self.description = description
        self.date = date
        self.categoryId = categoryId
    }
}

public struct TransactionFilter: Equatable {
    public var month: String?
    public var type: FlowType?
    public var categoryId: Int?
    public var search = ""

    public init(month: String? = nil, type: FlowType? = nil, categoryId: Int? = nil, search: String = "") {
        self.month = month
        self.type = type
        self.categoryId = categoryId
        self.search = search
    }
}

public struct Category: Identifiable, Hashable {
    public var id: Int
    public var name: String
    public var color: String?
}

public struct RecurringRule: Identifiable, Hashable {
    public var id: Int
    public var type: FlowType
    public var amount: Int
    public var description: String?
    public var categoryId: Int?
    public var categoryName: String?
    public var categoryColor: String?
    public var frequency: Frequency
    public var startDate: String
    public var endDate: String?
    public var isActive: Bool
}

public struct RecurringDraft {
    public var type: FlowType
    public var amount: Int
    public var description: String?
    public var categoryId: Int?
    public var frequency: Frequency
    public var startDate: String
    public var endDate: String?

    public init(type: FlowType, amount: Int, description: String? = nil, categoryId: Int? = nil,
                frequency: Frequency, startDate: String, endDate: String? = nil) {
        self.type = type
        self.amount = amount
        self.description = description
        self.categoryId = categoryId
        self.frequency = frequency
        self.startDate = startDate
        self.endDate = endDate
    }
}

public struct BudgetLine: Identifiable, Hashable {
    public var id: Int { categoryId }
    public var categoryId: Int
    public var categoryName: String
    public var categoryColor: String?
    public var budget: Int?
    public var spent: Int
}

public struct MonthSummary: Identifiable, Equatable {
    public var id: String { month }
    public var month: String
    public var income: Int
    public var expenses: Int
    public var balance: Int { income - expenses }
}

public struct Account: Identifiable, Hashable {
    public var id: Int
    public var name: String
    public var kind: AccountKind
    public var type: AccountType
    /// Tracked accounts are worth the sum of their holdings.
    public var isTracked: Bool
    /// Positive cents, also for debts.
    public var value: Int
    public var institution: String?
    public var isActive: Bool
}

public struct AccountDraft {
    public var name: String
    public var kind: AccountKind
    public var type: AccountType
    public var value: Int
    public var institution: String?
    public var isActive: Bool
    public var isTracked: Bool

    public init(name: String, kind: AccountKind, type: AccountType, value: Int, institution: String? = nil, isActive: Bool = true,
                isTracked: Bool = false) {
        self.name = name
        self.kind = kind
        self.type = type
        self.value = value
        self.institution = institution
        self.isActive = isActive
        self.isTracked = isTracked
    }
}

public struct NetWorth: Equatable {
    public var assets: Int
    public var liabilities: Int
    public var total: Int { assets - liabilities }

    public init(assets: Int, liabilities: Int) {
        self.assets = assets
        self.liabilities = liabilities
    }
}

public struct NetWorthSnapshot: Identifiable, Hashable {
    public var id: Int
    public var date: String
    public var assets: Int
    public var liabilities: Int
    public var total: Int
}
