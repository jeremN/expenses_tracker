import Foundation
import SQLite3

public enum SQLValue: Equatable {
    case null
    case integer(Int64)
    case real(Double)
    case text(String)
    case blob(Data)

    public init(_ value: Int?) { self = value.map { .integer(Int64($0)) } ?? .null }
    public init(_ value: Int64?) { self = value.map { .integer($0) } ?? .null }
    public init(_ value: Double?) { self = value.map { .real($0) } ?? .null }
    public init(_ value: String?) { self = value.map { .text($0) } ?? .null }
    public init(_ value: Bool) { self = .integer(value ? 1 : 0) }
}

public struct SQLiteError: LocalizedError {
    public let message: String
    public let code: Int32
    public var errorDescription: String? { message }
    public var isUniqueViolation: Bool { code == 2067 } // SQLITE_CONSTRAINT_UNIQUE
}

/// One result row, read by column name.
public struct Row {
    let values: [String: SQLValue]

    public subscript(_ column: String) -> SQLValue { values[column] ?? .null }

    public func int(_ column: String) -> Int? {
        switch self[column] {
        case .integer(let v): return Int(v)
        case .real(let v): return Int(exactly: v.rounded())
        default: return nil
        }
    }

    public func double(_ column: String) -> Double? {
        switch self[column] {
        case .integer(let v): return Double(v)
        case .real(let v): return v
        default: return nil
        }
    }

    public func string(_ column: String) -> String? {
        if case .text(let v) = self[column] { return v }
        return nil
    }

    public func bool(_ column: String) -> Bool { (int(column) ?? 0) != 0 }
}

/// A thin wrapper over the SQLite that ships with macOS. Use from one thread.
public final class SQLiteDatabase {
    private var handle: OpaquePointer?
    private static let transient = unsafeBitCast(-1, to: sqlite3_destructor_type.self)

    public init(path: String) throws {
        let code = sqlite3_open(path, &handle)
        guard code == SQLITE_OK else {
            let error = lastError()
            sqlite3_close_v2(handle)
            throw error
        }
        sqlite3_extended_result_codes(handle, 1)
        sqlite3_busy_timeout(handle, 2000)
    }

    deinit { sqlite3_close_v2(handle) }

    private func lastError() -> SQLiteError {
        guard let handle else { return SQLiteError(message: "SQLite: out of memory", code: SQLITE_NOMEM) }
        return SQLiteError(message: String(cString: sqlite3_errmsg(handle)), code: sqlite3_extended_errcode(handle))
    }

    /// Runs a script of any number of statements, without parameters.
    public func execute(script: String) throws {
        guard sqlite3_exec(handle, script, nil, nil, nil) == SQLITE_OK else { throw lastError() }
    }

    @discardableResult
    public func query(_ sql: String, _ params: [SQLValue] = []) throws -> [Row] {
        var statement: OpaquePointer?
        guard sqlite3_prepare_v2(handle, sql, -1, &statement, nil) == SQLITE_OK else { throw lastError() }
        defer { sqlite3_finalize(statement) }

        for (offset, value) in params.enumerated() {
            let index = Int32(offset + 1)
            let code: Int32
            switch value {
            case .null: code = sqlite3_bind_null(statement, index)
            case .integer(let v): code = sqlite3_bind_int64(statement, index, v)
            case .real(let v): code = sqlite3_bind_double(statement, index, v)
            case .text(let v): code = sqlite3_bind_text(statement, index, v, -1, Self.transient)
            case .blob(let v):
                code = v.withUnsafeBytes { sqlite3_bind_blob(statement, index, $0.baseAddress, Int32(v.count), Self.transient) }
            }
            guard code == SQLITE_OK else { throw lastError() }
        }

        let names = (0..<sqlite3_column_count(statement)).map { String(cString: sqlite3_column_name(statement, $0)) }
        var rows: [Row] = []
        while true {
            switch sqlite3_step(statement) {
            case SQLITE_ROW:
                var values: [String: SQLValue] = [:]
                for (i, name) in names.enumerated() { values[name] = column(statement, Int32(i)) }
                rows.append(Row(values: values))
            case SQLITE_DONE:
                return rows
            default:
                throw lastError()
            }
        }
    }

    private func column(_ statement: OpaquePointer?, _ index: Int32) -> SQLValue {
        switch sqlite3_column_type(statement, index) {
        case SQLITE_INTEGER: return .integer(sqlite3_column_int64(statement, index))
        case SQLITE_FLOAT: return .real(sqlite3_column_double(statement, index))
        case SQLITE_TEXT: return .text(String(cString: sqlite3_column_text(statement, index)))
        case SQLITE_BLOB:
            guard let bytes = sqlite3_column_blob(statement, index) else { return .blob(Data()) }
            return .blob(Data(bytes: bytes, count: Int(sqlite3_column_bytes(statement, index))))
        default: return .null
        }
    }

    /// Runs an INSERT and returns the new row's id.
    @discardableResult
    public func insert(_ sql: String, _ params: [SQLValue] = []) throws -> Int {
        try query(sql, params)
        return Int(sqlite3_last_insert_rowid(handle))
    }

    /// All or nothing. Calls may nest: an inner call joins the outer transaction.
    public func transaction<T>(_ body: () throws -> T) throws -> T {
        if sqlite3_get_autocommit(handle) == 0 { return try body() }
        try execute(script: "BEGIN IMMEDIATE")
        do {
            let result = try body()
            try execute(script: "COMMIT")
            return result
        } catch {
            try? execute(script: "ROLLBACK")
            throw error
        }
    }

    func tableExists(_ name: String) throws -> Bool {
        try !query("SELECT 1 AS found FROM sqlite_master WHERE type = 'table' AND name = ?", [.text(name)]).isEmpty
    }

    func columns(of table: String) throws -> [String] {
        try query("SELECT name FROM pragma_table_info(?) ORDER BY cid", [.text(table)]).compactMap { $0.string("name") }
    }
}
