import XCTest

/// Store screenshots. Runs only when TEST_RUNNER_SHOTS_DIR names a folder on this Mac (simulator only).
final class StoreShotsUITests: XCTestCase {
    func testStoreShots() throws {
        guard let folder = ProcessInfo.processInfo.environment["SHOTS_DIR"], !folder.isEmpty else {
            throw XCTSkip("SHOTS_DIR is not set")
        }
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchArguments = ["-uitest"]
        app.launch()
        var count = 0
        func shot(_ name: String) throws {
            sleep(1)
            count += 1
            let file = URL(fileURLWithPath: folder).appendingPathComponent(String(format: "%02d-%@.png", count, name))
            try XCUIScreen.main.screenshot().pngRepresentation.write(to: file)
        }
        func open(_ label: String) {
            let row = app.staticTexts[label].firstMatch
            _ = row.waitForExistence(timeout: 3)
            for _ in 0..<6 where !(row.exists && row.isHittable) { app.swipeUp() }
            XCTAssertTrue(row.exists, label)
            row.tap()
            XCTAssertTrue(app.navigationBars[label].waitForExistence(timeout: 5), "\(label) did not open")
        }
        func back() { app.navigationBars.buttons.element(boundBy: 0).tap(); sleep(1) } // let it slide away: a tap during that is lost

        let sample = app.buttons["series-the-last-cup"]
        XCTAssertTrue(sample.waitForExistence(timeout: 10))
        sample.tap()
        XCTAssertTrue(app.buttons["episode-1"].waitForExistence(timeout: 5))
        try shot("series")
        app.buttons["episode-1"].tap()
        XCTAssertTrue(app.navigationBars.staticTexts["Episode 1"].waitForExistence(timeout: 5))
        try shot("episode")
        open("Prompts")
        XCTAssertTrue(app.buttons["copy"].firstMatch.waitForExistence(timeout: 5))
        try shot("prompts")
        back()
        open("Shot list")
        try shot("shots")
        back()
        open("Check before filming")
        try shot("check")
        back(); back()
        for _ in 0..<3 { app.swipeDown() }
        open("People")
        try shot("people")
        back()
        // Kept beside the store shots to look at, not uploaded.
        back()
        app.buttons["about"].tap()
        app.buttons["Dark"].tap()
        try shot("x-about-dark")
        back()
        sample.tap()
        try shot("x-series-dark")
        back()
        app.buttons["about"].tap()
        app.buttons["System"].tap()
        try shot("x-about-system")
    }
}
