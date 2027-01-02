import Foundation
import Security

/// Service keys live in the Mac's keychain, never in the database or its backups.
enum Keychain {
    private static func item(_ name: String) -> [CFString: Any] {
        [kSecClass: kSecClassGenericPassword, kSecAttrService: "Expenses Tracker", kSecAttrAccount: name]
    }

    static func read(_ name: String) -> String? {
        var query = item(name)
        query[kSecReturnData] = true
        var result: CFTypeRef?
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess, let data = result as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    /// `nil` removes the key.
    static func write(_ name: String, _ value: String?) -> Bool {
        let removed = SecItemDelete(item(name) as CFDictionary)
        guard let value else { return removed == errSecSuccess || removed == errSecItemNotFound }
        var new = item(name)
        new[kSecValueData] = Data(value.utf8)
        return SecItemAdd(new as CFDictionary, nil) == errSecSuccess
    }
}
