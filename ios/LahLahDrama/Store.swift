import SwiftUI
import UIKit

/// Every series on this device: one JSON file each in Documents/series. Nothing leaves the device.
@MainActor
final class Store: ObservableObject {
    static let sampleID = "the-last-cup"

    @Published private(set) var items: [Summary] = []
    @Published private(set) var revision = 0
    @Published var toast: String?

    let folder: URL
    private var projects: [String: String] = [:]
    private var screens: [String: Screen] = [:]
    private let core = Core.shared

    init(folder: URL? = nil, seed: Bool? = nil) {
        let home = folder ?? FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("series")
        self.folder = home
        try? FileManager.default.createDirectory(at: home, withIntermediateDirectories: true)
        let first = seed ?? !UserDefaults.standard.bool(forKey: "seeded")
        if first {
            restoreSample(quiet: true)
            if seed == nil { UserDefaults.standard.set(true, forKey: "seeded") }
        }
        load()
    }

    private var sample: String? { try? String(contentsOf: Core.resources.appendingPathComponent("the-last-cup.json"), encoding: .utf8) }
    private func file(_ id: String) -> URL { folder.appendingPathComponent(id + ".json") }

    private func load() {
        projects = [:]
        let files = (try? FileManager.default.contentsOfDirectory(at: folder, includingPropertiesForKeys: nil)) ?? []
        var found: [Summary] = []
        for url in files where url.pathExtension == "json" {
            guard let text = try? String(contentsOf: url, encoding: .utf8), let summary: Summary = try? core.call("summary", [text]) else { continue }
            projects[summary.id] = text
            found.append(summary)
        }
        items = found.sorted { $0.title.localizedCaseInsensitiveCompare($1.title) == .orderedAscending }
        screens = [:]
        revision += 1
    }

    private func save(_ id: String, _ text: String) {
        projects[id] = text
        try? text.write(to: file(id), atomically: true, encoding: .utf8)
        if let summary: Summary = try? core.call("summary", [text]) {
            items = (items.filter { $0.id != id } + [summary]).sorted { $0.title.localizedCaseInsensitiveCompare($1.title) == .orderedAscending }
        }
        screens = [:]
        revision += 1
    }

    var hasSample: Bool { projects[Store.sampleID] != nil }
    var genres: [Genre] { (try? core.call("phoneGenres", [])) ?? [] }
    func json(_ id: String) -> String? { projects[id] }

    func restoreSample(quiet: Bool = false) {
        guard let sample else { return }
        save(Store.sampleID, sample)
        if !quiet { say("The Last Cup is back in your series.") }
    }

    func screen(_ id: String, _ route: String) -> Screen? {
        let key = id + "|" + route
        if let kept = screens[key] { return kept }
        guard let project = projects[id], let made: Screen = try? core.call("screen", [project, Core.quote(route)]) else { return nil }
        screens[key] = made
        return made
    }

    /// Runs a button. Returns where to go next, if anywhere.
    @discardableResult
    func act(_ id: String, _ action: String) -> String? { apply(id, "act", [Core.quote(action)]) }

    /// Saves one edited field.
    @discardableResult
    func set(_ id: String, _ path: String, _ value: String) -> String? { apply(id, "setField", [Core.quote(path), Core.quote(value)]) }

    private func apply(_ id: String, _ name: String, _ rest: [String]) -> String? {
        guard let project = projects[id] else { return nil }
        do {
            let result = try core.change(name, [project] + rest)
            if let changed = result.project, changed != project { save(id, changed) }
            if let message = result.message { say(message) }
            return result.go
        } catch {
            say("That did not work: \(error.localizedDescription)")
            return nil
        }
    }

    func create(title: String, genre: String, idea: String, episodes: Int, seconds: Int) -> String? {
        guard let base = sample, let object = try? JSONSerialization.jsonObject(with: Data(base.utf8)) as? [String: Any], let series = object["series"],
              let seriesJSON = String(data: (try? JSONSerialization.data(withJSONObject: series)) ?? Data(), encoding: .utf8) else { return nil }
        let taken = String(data: (try? JSONEncoder().encode(Array(projects.keys))) ?? Data("[]".utf8), encoding: .utf8) ?? "[]"
        let today = ISO8601DateFormatter.string(from: Date(), timeZone: .current, formatOptions: [.withFullDate])
        guard let made = try? core.raw("newProject", [seriesJSON, Core.quote(title), Core.quote(genre), Core.quote(idea), String(episodes), String(seconds), taken, Core.quote(today)]),
              let summary: Summary = try? core.call("summary", [made]) else { return nil }
        save(summary.id, made)
        return summary.id
    }

    func delete(_ id: String) {
        try? FileManager.default.removeItem(at: file(id))
        projects[id] = nil
        items.removeAll { $0.id == id }
        screens = [:]
        revision += 1
    }

    /// A copy of the series as a file, to move it to another iPhone or iPad.
    func export(_ id: String) -> URL? {
        guard let text = projects[id] else { return nil }
        let url = FileManager.default.temporaryDirectory.appendingPathComponent(id + ".lahlahdrama.json")
        do { try text.write(to: url, atomically: true, encoding: .utf8) } catch { return nil }
        return url
    }

    /// Opens a series file made by Share. A series with the same name is kept: the new one gets a number.
    func importFile(_ url: URL) {
        let scoped = url.startAccessingSecurityScopedResource()
        defer { if scoped { url.stopAccessingSecurityScopedResource() } }
        guard let text = try? String(contentsOf: url, encoding: .utf8),
              var object = try? JSONSerialization.jsonObject(with: Data(text.utf8)) as? [String: Any],
              object["schema"] as? String == "lahlah-drama-phone/1", var series = object["series"] as? [String: Any], let old = series["id"] as? String else {
            say("This is not a LahLah Drama series file.")
            return
        }
        var id = old.replacingOccurrences(of: "[^a-z0-9-]", with: "-", options: .regularExpression).prefix(60).description
        if id.isEmpty { id = "series" }
        let base = id
        var number = 2
        while projects[id] != nil { id = "\(base)-\(number)"; number += 1 }
        series["id"] = id
        object["series"] = series
        guard let data = try? JSONSerialization.data(withJSONObject: object), let fixed = String(data: data, encoding: .utf8), let summary: Summary = try? core.call("summary", [fixed]) else {
            say("This file could not be read.")
            return
        }
        save(summary.id, fixed)
        say("\(summary.title) was added.")
    }

    func say(_ text: String) { toast = text }

    /// A picture that ships with the sample series.
    static func picture(_ name: String?) -> UIImage? {
        guard let name, !name.isEmpty, !name.contains("/"), !name.contains("..") else { return nil }
        return UIImage(contentsOfFile: Core.resources.appendingPathComponent("pictures").appendingPathComponent(name).path)
    }
}
