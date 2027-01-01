import XCTest

final class FlowUITests: XCTestCase {
    private var app: XCUIApplication!

    override func setUp() {
        continueAfterFailure = false
        app = XCUIApplication()
        app.launchArguments = ["-uitest"]
        app.launch()
    }

    func testOpenTheSampleAndReachAPrompt() {
        let sample = app.buttons["series-the-last-cup"]
        XCTAssertTrue(sample.waitForExistence(timeout: 10))
        sample.tap()
        let first = app.buttons["episode-1"]
        XCTAssertTrue(first.waitForExistence(timeout: 5))
        first.tap()
        XCTAssertTrue(app.navigationBars.staticTexts["Episode 1"].waitForExistence(timeout: 5))
        let prompts = app.staticTexts["Prompts"]
        for _ in 0..<4 where !prompts.isHittable { app.swipeUp() }
        prompts.tap()
        XCTAssertTrue(app.buttons["copy"].firstMatch.waitForExistence(timeout: 5))
        app.buttons["copy"].firstMatch.tap()
        XCTAssertTrue(app.staticTexts["Copied."].waitForExistence(timeout: 3))
    }

    func testStartASeriesAndDraftAnEpisode() {
        XCTAssertTrue(app.buttons["add"].waitForExistence(timeout: 10))
        app.buttons["add"].tap()
        app.buttons["Start a series"].tap()
        let title = app.textFields["title"]
        XCTAssertTrue(title.waitForExistence(timeout: 5))
        title.tap()
        title.typeText("Night Shift")
        app.buttons["genre-hidden-identity"].tap()
        app.buttons.matching(identifier: "scenario").firstMatch.tap()
        app.buttons["create"].tap()
        XCTAssertTrue(app.navigationBars["Night Shift"].waitForExistence(timeout: 5))
        app.buttons["episode-1"].tap()
        let write = app.buttons["action-write:1"]
        for _ in 0..<5 where !(write.exists && write.isHittable) { app.swipeUp() }
        write.tap()
        XCTAssertTrue(app.staticTexts["This episode passes every rule"].waitForExistence(timeout: 5))
    }

    func testAboutHasPrivacyAndTerms() {
        XCTAssertTrue(app.buttons["about"].waitForExistence(timeout: 10))
        app.buttons["about"].tap()
        XCTAssertTrue(app.buttons["Light"].waitForExistence(timeout: 5))
        XCTAssertTrue(app.buttons["Light"].isSelected)
        for theme in ["Dark", "System", "Light"] {
            app.buttons[theme].tap()
            XCTAssertTrue(app.buttons[theme].isSelected)
        }
        let privacy = app.descendants(matching: .any)["Privacy"].firstMatch
        for _ in 0..<4 where !(privacy.exists && privacy.isHittable) { app.swipeUp() }
        XCTAssertTrue(app.buttons["Privacy"].exists || app.links["Privacy"].exists)
        XCTAssertTrue(app.buttons["Terms"].exists || app.links["Terms"].exists)
    }
}
