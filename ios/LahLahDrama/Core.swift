import Foundation
import JavaScriptCore

// What the story code sends back. The shapes are defined in shared/phone.ts.
struct Screen: Decodable {
    var title: String
    var subtitle: String?
    var sections: [ScreenSection]
}
struct ScreenSection: Decodable {
    var header: String?
    var footer: String?
    var rows: [Row]
    var cards: [Card]?
}
struct Row: Decodable {
    struct Edit: Decodable { var path: String; var value: String; var label: String; var long: Bool?; var number: Bool? }
    struct Action: Decodable { var id: String; var confirm: String?; var danger: Bool? }
    struct Share: Decodable { var name: String; var text: String }
    var title: String
    var detail: String?
    var badge: String?
    var tone: String?
    var go: String?
    var copy: String?
    var image: String?
    var edit: Edit?
    var action: Action?
    var share: Share?
}
struct Card: Decodable {
    var title: String
    var detail: String
    var badge: String
    var tone: String
    var image: String?
    var go: String
    var level: Int
}
struct Summary: Decodable, Identifiable, Hashable {
    var id: String
    var title: String
    var genre: String
    var episodes: Int
    var done: Int
    var image: String
    var shape: String
}
struct Genre: Decodable, Identifiable, Hashable {
    var id: String
    var name: String
    var about: String
    var hue: Double
    var scenarios: [String]
}

enum CoreError: LocalizedError {
    case script(String)
    var errorDescription: String? { if case .script(let text) = self { return text }; return nil }
}

/// The story rules, drafts and prompts: the same TypeScript the desktop app runs, loaded from core.js.
final class Core {
    static let shared = Core()
    static let resources = Bundle.main.resourceURL!.appendingPathComponent("Story")

    private let context = JSContext()!
    private var failure: String?

    private init() {
        context.exceptionHandler = { [weak self] _, error in self?.failure = error?.toString() ?? "Unknown error" }
        let source = (try? String(contentsOf: Core.resources.appendingPathComponent("core.js"), encoding: .utf8)) ?? ""
        context.evaluateScript(source)
        context.evaluateScript("globalThis.__call = (name, args) => JSON.stringify(LahLah[name](...JSON.parse(args)));")
    }

    /// Text as a JSON string, for an argument list.
    static func quote(_ text: String) -> String {
        String(data: (try? JSONEncoder().encode(text)) ?? Data("\"\"".utf8), encoding: .utf8) ?? "\"\""
    }

    /// Calls one function of shared/phone.ts. Every argument is already JSON.
    func raw(_ name: String, _ arguments: [String]) throws -> String {
        failure = nil
        let value = context.objectForKeyedSubscript("__call")?.call(withArguments: [name, "[" + arguments.joined(separator: ",") + "]"])
        if let failure { throw CoreError.script(failure) }
        guard let text = value?.toString(), value?.isString == true else { throw CoreError.script("No answer from \(name).") }
        return text
    }

    func call<T: Decodable>(_ name: String, _ arguments: [String], as type: T.Type = T.self) throws -> T {
        try JSONDecoder().decode(T.self, from: Data(try raw(name, arguments).utf8))
    }

    /// A change to a project: the new project as JSON, with what to tell the user and where to go.
    func change(_ name: String, _ arguments: [String]) throws -> (project: String?, message: String?, go: String?) {
        let text = try raw(name, arguments)
        guard let object = try JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any] else { throw CoreError.script("No answer from \(name).") }
        var project: String?
        if let value = object["project"] { project = String(data: try JSONSerialization.data(withJSONObject: value), encoding: .utf8) }
        return (project, object["message"] as? String, object["go"] as? String)
    }
}
