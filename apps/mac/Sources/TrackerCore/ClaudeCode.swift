import Foundation

/// Who writes the Gazette's articles.
public enum ArticleWriter: Equatable {
    case nobody
    /// Claude Code as installed and signed in on this Mac: counts against the user's Claude plan.
    case claudeCode
    /// The Claude API, billed to the key's owner.
    case api(key: String)

    var write: ((Move, [Headline]) async throws -> ArticleDraft)? {
        switch self {
        case .nobody: return nil
        case .claudeCode: return { try await ClaudeCode.write($0, headlines: $1) }
        case .api(let key): return { try await Writer.write($0, headlines: $1, key: key) }
        }
    }
}

/// Runs the official `claude` command (https://code.claude.com/docs/en/headless).
/// The app never sees nor handles the account: signing in happens in Claude Code.
public enum ClaudeCode {
    /// Apps opened from the Finder don't get the Terminal's PATH, so look where the installers put it.
    public static func find(home: URL = FileManager.default.homeDirectoryForCurrentUser) -> URL? {
        let places = [home.appendingPathComponent(".local/bin/claude"), home.appendingPathComponent(".claude/local/claude"),
                      URL(fileURLWithPath: "/opt/homebrew/bin/claude"), URL(fileURLWithPath: "/usr/local/bin/claude")]
        return places.first { FileManager.default.isExecutableFile(atPath: $0.path) }
    }

    static func write(_ move: Move, headlines: [Headline], executable: URL? = find()) async throws -> ArticleDraft {
        guard let executable else { throw GazetteError(message: "Claude Code est introuvable sur ce Mac.") }
        let output = try await run(executable, arguments: try arguments(), input: Gazette.prompt(move, headlines: headlines))
        return try parse(output, headlines: headlines)
    }

    /// One answer, with no tools, none of the user's own set-up, and nothing kept on disk.
    static func arguments() throws -> [String] {
        let schema = String(decoding: try JSONSerialization.data(withJSONObject: Writer.schema), as: UTF8.self)
        return ["-p", "--output-format", "json", "--json-schema", schema, "--system-prompt", Gazette.system, "--tools", "",
                "--safe-mode", "--strict-mcp-config", "--no-session-persistence", "--model", Gazette.model, "--effort", "medium"]
    }

    static func run(_ executable: URL, arguments: [String], input: String, timeout: Double = 300) async throws -> Data {
        // An empty folder of its own, so that no project is ever in reach.
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent("gazette-\(UUID().uuidString)")
        try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
        defer { try? FileManager.default.removeItem(at: folder) }
        let prompt = folder.appendingPathComponent("prompt.txt")
        try Data(input.utf8).write(to: prompt)

        let process = Process()
        process.executableURL = executable
        process.arguments = arguments
        process.currentDirectoryURL = folder
        // A key in the environment would be billed instead of the plan.
        var environment = ProcessInfo.processInfo.environment
        for name in ["ANTHROPIC_API_KEY", "ANTHROPIC_AUTH_TOKEN"] { environment[name] = nil }
        environment["PATH"] = [executable.deletingLastPathComponent().path, environment["PATH"] ?? "/usr/bin:/bin"].joined(separator: ":")
        process.environment = environment
        process.standardInput = try FileHandle(forReadingFrom: prompt)
        process.standardError = FileHandle.nullDevice
        let pipe = Pipe()
        process.standardOutput = pipe
        do { try process.run() } catch { throw GazetteError(message: "Claude Code n'a pas pu démarrer : \(error.localizedDescription)") }

        let stop = DispatchWorkItem { process.terminate() }
        DispatchQueue.global().asyncAfter(deadline: .now() + timeout, execute: stop)
        return await withCheckedContinuation { continuation in
            DispatchQueue.global().async {
                let output = pipe.fileHandleForReading.readDataToEndOfFile()
                process.waitUntilExit()
                stop.cancel()
                continuation.resume(returning: output)
            }
        }
    }

    private struct Reply: Decodable {
        var is_error: Bool?
        var result: String?
        var structured_output: Writer.Output?
    }

    static func parse(_ data: Data, headlines: [Headline]) throws -> ArticleDraft {
        guard let reply = try? JSONDecoder().decode(Reply.self, from: data) else {
            throw GazetteError(message: "Claude Code n'a pas répondu. Ouvrez-le une fois dans le Terminal pour vérifier qu'il est à jour et connecté.")
        }
        if reply.is_error == true { throw GazetteError(message: "Claude Code : \(reply.result ?? "erreur inconnue")") }
        guard let output = reply.structured_output else { throw GazetteError(message: "Claude Code n'a pas écrit d'article.") }
        return output.draft(headlines: headlines)
    }
}
