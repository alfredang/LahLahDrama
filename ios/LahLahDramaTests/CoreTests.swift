import XCTest
@testable import LahLah_Drama

@MainActor
final class CoreTests: XCTestCase {
    private func store() -> Store {
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent("tests-\(UUID().uuidString)")
        addTeardownBlock { try? FileManager.default.removeItem(at: folder) }
        return Store(folder: folder, seed: true)
    }

    func testSampleIsCompleteAndPassesTheRules() throws {
        let store = store()
        let sample = try XCTUnwrap(store.items.first { $0.id == Store.sampleID })
        XCTAssertEqual(sample.episodes, 6)
        XCTAssertEqual(sample.done, 6)
        XCTAssertNotNil(Store.picture(sample.image))
        let home = try XCTUnwrap(store.screen(Store.sampleID, "series"))
        XCTAssertEqual(home.sections.first?.cards?.count, 6)
        for card in home.sections.first?.cards ?? [] { XCTAssertNotNil(Store.picture(card.image), card.title) }
        for n in 1...6 {
            let checks = try XCTUnwrap(store.screen(Store.sampleID, "ep:\(n):checks"))
            XCTAssertEqual(checks.sections.first?.rows.first?.title, "Nothing to fix", "episode \(n)")
            let gate = try XCTUnwrap(store.screen(Store.sampleID, "ep:\(n):gate"))
            XCTAssertTrue(gate.sections[0].rows.allSatisfy { $0.badge == "Ready to film" }, "episode \(n)")
        }
    }

    func testPromptsCarryTheFixedLookWords() throws {
        let store = store()
        let prompts = try XCTUnwrap(store.screen(Store.sampleID, "ep:1:prompts"))
        let copies = prompts.sections.flatMap(\.rows).compactMap(\.copy)
        XCTAssertGreaterThan(copies.count, 3)
        XCTAssertTrue(copies.contains { $0.contains("SUBJECT") && $0.contains("Image 1") })
        XCTAssertTrue(prompts.sections[0].rows[0].share?.text.contains("SAVE AS: ep01-shot-") == true)
    }

    func testNewSeriesDraftsAndEdits() throws {
        let store = store()
        XCTAssertEqual(store.genres.count, 30)
        let id = try XCTUnwrap(store.create(title: "The Inspector", genre: "Hidden identity", idea: "A rider is tomorrow's inspector.", episodes: 8, seconds: 60))
        XCTAssertEqual(id, "the-inspector")
        XCTAssertEqual(store.items.first { $0.id == id }?.episodes, 8)
        XCTAssertNil(store.act(id, "write:1"))
        XCTAssertEqual(store.toast, "Episode 1: practice draft of the outline, script, shot list, prompts.")
        XCTAssertEqual(store.screen(id, "ep:1:checks")?.sections.first?.rows.first?.title, "Nothing to fix")
        store.set(id, "series.title", "The Inspector Calls")
        XCTAssertEqual(store.items.first { $0.id == id }?.title, "The Inspector Calls")
        XCTAssertEqual(store.act(id, "addEpisode"), "ep:9")

        // What was written is on disk, and a second store reads it back.
        let again = Store(folder: store.folder, seed: false)
        XCTAssertEqual(again.items.first { $0.id == id }?.episodes, 9)
        XCTAssertEqual(again.screen(id, "ep:1:beats")?.sections.count, 5)

        let file = try XCTUnwrap(store.export(id))
        store.importFile(file)
        XCTAssertNotNil(store.items.first { $0.id == "the-inspector-2" })
        store.delete(id)
        XCTAssertNil(store.items.first { $0.id == id })
        XCTAssertFalse(FileManager.default.fileExists(atPath: store.folder.appendingPathComponent(id + ".json").path))
    }

    func testAFileThatIsNotASeriesIsRefused() throws {
        let store = store()
        let url = FileManager.default.temporaryDirectory.appendingPathComponent("other-\(UUID().uuidString).json")
        try #"{"schema":"something-else","series":{"id":"x"}}"#.write(to: url, atomically: true, encoding: .utf8)
        let before = store.items.count
        store.importFile(url)
        XCTAssertEqual(store.items.count, before)
        XCTAssertEqual(store.toast, "This is not a LahLah Drama series file.")
    }
}
