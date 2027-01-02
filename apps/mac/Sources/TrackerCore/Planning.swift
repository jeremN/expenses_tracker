import Foundation

public struct Occurrence: Identifiable, Equatable {
    public var id: String { "\(rule.id)-\(date)" }
    public var rule: RecurringRule
    public var date: String
    public var inDays: Int
}

public struct BudgetAlert: Identifiable, Equatable {
    public var id: Int { line.categoryId }
    public var line: BudgetLine
    /// Where the month is heading, in cents.
    public var projected: Int
}

public enum Planning {
    /// What active rules will book after today and within `days` days, soonest first.
    public static func upcoming(_ rules: [RecurringRule], today: String, days: Int) -> [Occurrence] {
        let limit = Day.adding(days: days, to: today)
        var found: [Occurrence] = []
        for rule in rules where rule.isActive {
            var date = rule.startDate
            while date <= limit, rule.endDate.map({ date <= $0 }) ?? true {
                if date > today { found.append(Occurrence(rule: rule, date: date, inDays: Day.days(from: today, to: date))) }
                let next = Day.next(after: date, every: rule.frequency)
                guard next > date else { break }
                date = next
            }
        }
        return found.sorted { ($0.date, $0.rule.id) < ($1.date, $1.rule.id) }
    }

    /// Running total of spend: index i is the total through day i + 1.
    public static func cumulative(_ transactions: [Transaction], days: Int) -> [Int] {
        var perDay = [Int](repeating: 0, count: days)
        for t in transactions {
            if let day = Day.parts(t.date)?.day, day <= days { perDay[day - 1] += t.amount }
        }
        var sum = 0
        return perDay.map { sum += $0; return sum }
    }

    /// Budgets heading over by month end, worst first. Recurring bills and single
    /// expenses worth half the budget count as fixed; only the rest is extrapolated,
    /// so rent paid on the 3rd doesn't look like a tenfold overrun. Budgets already
    /// over are left out, and so is the first week: too few days to call a trend.
    public static func budgetAlerts(_ lines: [BudgetLine], expenses: [Transaction], upcoming: [Occurrence],
                                    day: Int, daysInMonth: Int) -> [BudgetAlert] {
        guard day >= 7, day < daysInMonth else { return [] }
        var alerts: [BudgetAlert] = []
        for line in lines {
            guard let budget = line.budget, budget > 0, line.spent <= budget else { continue }
            let fixed = expenses
                .filter { $0.categoryId == line.categoryId && ($0.recurringId != nil || $0.amount * 2 >= budget) }
                .reduce(0) { $0 + $1.amount }
            let due = upcoming
                .filter { $0.rule.type == .expense && $0.rule.categoryId == line.categoryId }
                .reduce(0) { $0 + $1.rule.amount }
            let variable = Double(max(0, line.spent - fixed))
            let projected = Int((Double(line.spent) + variable * Double(daysInMonth - day) / Double(day)).rounded()) + due
            if Double(projected) > Double(budget) * 1.05 { alerts.append(BudgetAlert(line: line, projected: projected)) }
        }
        return alerts.sorted { Double($0.projected) / Double($0.line.budget!) > Double($1.projected) / Double($1.line.budget!) }
    }
}
