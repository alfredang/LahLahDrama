import SwiftUI

enum Place: Hashable {
    case route(series: String, route: String)
    case about
}

@MainActor
final class Router: ObservableObject {
    @Published var path: [Place] = []
    func open(_ series: String, _ route: String) { path.append(.route(series: series, route: route)) }
    func back() { if !path.isEmpty { path.removeLast() } }
}

@main
struct LahLahDramaApp: App {
    @StateObject private var store: Store
    @StateObject private var router = Router()

    init() {
        // UI tests start from a clean folder, so they never touch a real series.
        if ProcessInfo.processInfo.arguments.contains("-uitest") {
            let folder = FileManager.default.temporaryDirectory.appendingPathComponent("uitest-series")
            try? FileManager.default.removeItem(at: folder)
            _store = StateObject(wrappedValue: Store(folder: folder, seed: true))
        } else {
            _store = StateObject(wrappedValue: Store())
        }
    }

    var body: some Scene {
        WindowGroup {
            NavigationStack(path: $router.path) {
                LibraryView()
                    .navigationDestination(for: Place.self) { place in
                        switch place {
                        case .route(let series, let route): ScreenView(series: series, route: route)
                        case .about: AboutView()
                        }
                    }
            }
            .environmentObject(store)
            .environmentObject(router)
            .overlay(alignment: .bottom) { Toast(text: $store.toast) }
            .tint(Color("AccentColor"))
        }
    }
}

/// One line that tells the user what just happened, then goes away.
struct Toast: View {
    @Binding var text: String?
    var body: some View {
        Group {
            if let text {
                Text(text)
                    .font(.subheadline.weight(.medium))
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 16).padding(.vertical, 11)
                    .background(.regularMaterial, in: RoundedRectangle(cornerRadius: 14))
                    .overlay(RoundedRectangle(cornerRadius: 14).strokeBorder(.quaternary))
                    .padding(.horizontal, 20).padding(.bottom, 18)
                    .transition(.move(edge: .bottom).combined(with: .opacity))
                    .accessibilityIdentifier("toast")
                    .task(id: text) {
                        try? await Task.sleep(nanoseconds: 3_200_000_000)
                        if !Task.isCancelled { self.text = nil }
                    }
            }
        }
        .animation(.spring(duration: 0.35), value: text)
    }
}

extension Color {
    static func tone(_ name: String?) -> Color {
        switch name {
        case "ok": return .green
        case "bad": return .red
        case "warn": return .orange
        default: return .secondary
        }
    }
}

struct Badge: View {
    var text: String
    var tone: String?
    var body: some View {
        Text(text)
            .font(.caption2.weight(.semibold))
            .padding(.horizontal, 7).padding(.vertical, 3)
            .foregroundStyle(Color.tone(tone))
            .background(Color.tone(tone).opacity(0.14), in: Capsule())
            .fixedSize()
    }
}
