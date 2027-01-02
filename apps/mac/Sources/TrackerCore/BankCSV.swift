import Foundation

public struct BankRow: Identifiable, Equatable {
    public let id: Int
    public var date: String
    public var description: String
    /// Signed cents: money in is positive.
    public var amount: Int
}

public struct ColumnMapping: Equatable {
    public var date: Int?
    public var description: Int?
    public var amount: Int?
    public var debit: Int?
    public var credit: Int?

    public init() {}

    public var isComplete: Bool { date != nil && (amount != nil || (debit != nil && credit != nil)) }
}

/// A bank statement: comma, semicolon or tab separated, European or US formats.
public struct BankCSV {
    public let headers: [String]
    public let records: [[String]]

    public init(_ text: String) {
        var content = text.replacingOccurrences(of: "\r\n", with: "\n").replacingOccurrences(of: "\r", with: "\n")
        if content.hasPrefix("\u{FEFF}") { content.removeFirst() }
        let delimiter = Self.delimiter(of: content)
        let all = Self.split(content, delimiter: delimiter).filter { $0.contains { !$0.isEmpty } }
        headers = all.first ?? []
        records = Array(all.dropFirst())
    }

    /// Banks still export in Windows-1252.
    public static func decode(_ data: Data) -> String? {
        String(data: data, encoding: .utf8) ?? String(data: data, encoding: .windowsCP1252)
    }

    private static func delimiter(of content: String) -> Character {
        var counts: [Character: Int] = [",": 0, ";": 0, "\t": 0]
        var quoted = false
        for ch in content {
            if ch == "\"" { quoted.toggle() } else if !quoted {
                if ch == "\n" { break }
                if counts[ch] != nil { counts[ch]! += 1 }
            }
        }
        if counts["\t"]! > max(counts[","]!, counts[";"]!) { return "\t" }
        return counts[";"]! > counts[","]! ? ";" : ","
    }

    private static func split(_ content: String, delimiter: Character) -> [[String]] {
        var records: [[String]] = []
        var record: [String] = []
        var field = ""
        var quoted = false
        let chars = Array(content)
        func endField() { record.append(field.trimmingCharacters(in: .whitespacesAndNewlines)); field = "" }
        var i = 0
        while i < chars.count {
            let ch = chars[i]
            if quoted {
                if ch == "\"" {
                    if i + 1 < chars.count, chars[i + 1] == "\"" { field.append("\""); i += 1 } else { quoted = false }
                } else { field.append(ch) }
            } else if ch == "\"" { quoted = true
            } else if ch == delimiter { endField()
            } else if ch == "\n" { endField(); records.append(record); record = []
            } else { field.append(ch) }
            i += 1
        }
        endField()
        records.append(record)
        return records
    }

    public func detectMapping() -> ColumnMapping {
        let names = headers.map { $0.lowercased() }
        let find = { (patterns: [String]) in names.firstIndex { name in patterns.contains { name.contains($0) } } }
        var mapping = ColumnMapping()
        mapping.date = find(["date", "datum", "fecha", "data"])
        mapping.description = find(["description", "libellé", "libelle", "label", "memo", "reference", "narrative", "details",
                                    "payee", "name", "text", "bezeichnung", "communication", "remarks"])
        let debit = find(["debit", "débit", "withdrawal", "sortie", "ausgabe"])
        let credit = find(["credit", "crédit", "deposit", "entrée", "entree", "eingabe"])
        if let debit, let credit, debit != credit {
            mapping.debit = debit
            mapping.credit = credit
        } else {
            mapping.amount = find(["amount", "montant", "betrag", "monto", "sum", "total", "debit", "débit", "credit", "crédit"])
        }
        return mapping
    }

    /// Rows without a readable date and amount are left out.
    public func rows(_ mapping: ColumnMapping) -> [BankRow] {
        guard mapping.isComplete else { return [] }
        return records.enumerated().compactMap { index, record in
            let cell = { (column: Int?) in column.flatMap { $0 < record.count ? record[$0] : nil } ?? "" }
            guard let date = Self.date(cell(mapping.date)) else { return nil }
            let amount: Int?
            if mapping.debit != nil, mapping.credit != nil {
                let credit = cell(mapping.credit), debit = cell(mapping.debit)
                let c = credit.isEmpty ? 0 : Self.cents(credit), d = debit.isEmpty ? 0 : Self.cents(debit)
                if let c, let d, c != 0 || d != 0 { amount = c != 0 ? c : -abs(d) } else { amount = nil }
            } else {
                amount = Self.cents(cell(mapping.amount))
            }
            return amount.map { BankRow(id: index, date: date, description: cell(mapping.description), amount: $0) }
        }
    }

    /// `1.234,56`, `1,234.56`, `(100.00)`, `-12 €` → signed cents.
    public static func cents(_ text: String) -> Int? {
        var s = text.trimmingCharacters(in: .whitespacesAndNewlines).replacingOccurrences(of: "\u{2212}", with: "-")
        if s.range(of: #"\d[eE][+-]?\d"#, options: .regularExpression) != nil { return nil }
        let parenthesised = s.hasPrefix("(") && s.hasSuffix(")")
        s = String(s.filter { ("0"..."9").contains($0) || ",.-+".contains($0) })
        let negative = parenthesised || s.hasPrefix("-")
        if s.hasPrefix("-") || s.hasPrefix("+") { s.removeFirst() }

        let comma = s.lastIndex(of: ","), dot = s.lastIndex(of: ".")
        switch (comma, dot) {
        case let (c?, d?) where c > d:
            s = s.replacingOccurrences(of: ".", with: "").replacingOccurrences(of: ",", with: ".")
        case (_?, _?):
            s = s.replacingOccurrences(of: ",", with: "")
        case let (c?, nil):
            // One comma with up to two digits after it is a decimal one.
            let decimal = s.distance(from: c, to: s.endIndex) <= 3
            s = s.replacingOccurrences(of: ",", with: decimal ? "." : "")
        default: break
        }
        guard let value = Double(s), value < 90_000_000_000 else { return nil }
        let cents = Int((value * 100).rounded())
        return negative ? -cents : cents
    }

    /// Ambiguous dates read as day first.
    public static func date(_ text: String) -> String? {
        // Drop a time of day, if any.
        let dateOnly = text.trimmingCharacters(in: .whitespaces).prefix { $0 != " " && $0 != "T" }
        let parts = dateOnly.split(whereSeparator: { "/-.".contains($0) }).map(String.init)
        guard parts.count == 3, let a = Int(parts[0]), let b = Int(parts[1]), let c = Int(parts[2]) else { return nil }
        let year: Int, month: Int, day: Int
        if parts[0].count == 4 {
            (year, month, day) = (a, b, c)
        } else {
            guard parts[2].count == 4 || parts[2].count == 2 else { return nil }
            year = parts[2].count == 4 ? c : (c >= 50 ? 1900 + c : 2000 + c)
            (day, month) = b > 12 && a <= 12 ? (b, a) : (a, b)
        }
        return Day.isValid(year: year, month: month, day: day) ? Day.iso(year, month, day) : nil
    }
}
