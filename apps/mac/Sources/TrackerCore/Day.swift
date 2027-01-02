import Foundation

/// Calendar days as `YYYY-MM-DD` strings, the way the database stores them.
/// Comparing two of them as strings compares the dates.
public enum Day {
    private static let utc: Calendar = {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = TimeZone(identifier: "UTC")!
        return calendar
    }()

    static func iso(_ y: Int, _ m: Int, _ d: Int) -> String { String(format: "%04d-%02d-%02d", y, m, d) }

    public static func parts(_ day: String) -> (year: Int, month: Int, day: Int)? {
        let p = day.split(separator: "-").compactMap { Int($0) }
        return p.count == 3 ? (p[0], p[1], p[2]) : nil
    }

    /// The calendar day `date` falls on for the user.
    public static func string(from date: Date, timeZone: TimeZone = .current) -> String {
        var calendar = utc
        calendar.timeZone = timeZone
        let c = calendar.dateComponents([.year, .month, .day], from: date)
        return iso(c.year!, c.month!, c.day!)
    }

    /// Local midday of `day`, safe to show in any date formatter.
    public static func date(from day: String, timeZone: TimeZone = .current) -> Date? {
        guard let p = parts(day) else { return nil }
        var calendar = utc
        calendar.timeZone = timeZone
        return calendar.date(from: DateComponents(year: p.year, month: p.month, day: p.day, hour: 12))
    }

    public static func daysInMonth(year: Int, month: Int) -> Int {
        let first = utc.date(from: DateComponents(year: year, month: month, day: 1))!
        return utc.range(of: .day, in: .month, for: first)!.count
    }

    public static func isValid(year: Int, month: Int, day: Int) -> Bool {
        (1...12).contains(month) && year > 0 && day >= 1 && day <= daysInMonth(year: year, month: month)
    }

    public static func adding(days: Int, to day: String) -> String {
        guard let p = parts(day),
              let date = utc.date(from: DateComponents(year: p.year, month: p.month, day: p.day + days)) else { return day }
        return string(from: date, timeZone: utc.timeZone)
    }

    public static func days(from: String, to: String) -> Int {
        guard let a = date(from: from, timeZone: utc.timeZone), let b = date(from: to, timeZone: utc.timeZone) else { return 0 }
        return Int((b.timeIntervalSince(a) / 86_400).rounded())
    }

    /// `2027-01` moved by a number of months.
    public static func adding(months: Int, toMonth month: String) -> String {
        let p = month.split(separator: "-").compactMap { Int($0) }
        guard p.count == 2 else { return month }
        let index = p[0] * 12 + p[1] - 1 + months
        return String(format: "%04d-%02d", index / 12, index % 12 + 1)
    }

    /// One period later, held to the month's last day (31 January → 28 February).
    public static func next(after day: String, every frequency: Frequency) -> String {
        guard let p = parts(day) else { return day }
        switch frequency {
        case .weekly:
            return adding(days: 7, to: day)
        case .monthly:
            let year = p.month == 12 ? p.year + 1 : p.year
            let month = p.month == 12 ? 1 : p.month + 1
            return iso(year, month, min(p.day, daysInMonth(year: year, month: month)))
        case .yearly:
            return iso(p.year + 1, p.month, min(p.day, daysInMonth(year: p.year + 1, month: p.month)))
        }
    }
}
