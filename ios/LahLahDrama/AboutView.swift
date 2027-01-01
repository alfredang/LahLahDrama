import SwiftUI

struct AboutView: View {
    @EnvironmentObject private var store: Store
    @AppStorage("theme") private var theme = Theme.light

    private var version: String {
        let info = Bundle.main.infoDictionary
        return "\(info?["CFBundleShortVersionString"] as? String ?? "") (\(info?["CFBundleVersion"] as? String ?? ""))"
    }

    var body: some View {
        List { Group {
            Section("Theme") {
                Picker("Theme", selection: $theme) {
                    ForEach(Theme.allCases, id: \.self) { Text($0.name).tag($0) }
                }
                .pickerStyle(.segmented).labelsHidden()
            }
            Section {
                VStack(alignment: .leading, spacing: 6) {
                    Text("LahLah Drama").font(.title2.weight(.bold))
                    Text("Plan a vertical micro drama series, episode by episode, with the same people and places throughout.")
                        .foregroundStyle(.secondary)
                }
                .padding(.vertical, 4)
            }
            Section("On this iPhone or iPad") {
                Label("Start a series from 30 genres, each with ready storylines", systemImage: "square.grid.2x2")
                Label("Write the story, the people, the places and every episode", systemImage: "pencil.line")
                Label("Check your work against the course rules", systemImage: "checkmark.seal")
                Label("Copy each prompt into Meta AI, ChatGPT or another video tool", systemImage: "doc.on.doc")
            }
            Section {
                Label("Writing with an AI writer", systemImage: "sparkles")
                Label("Drawing the people, places and storyboard", systemImage: "photo.on.rectangle")
                Label("Filming clips through a video service", systemImage: "film")
                Label("Sending the episode to LahLah Video to edit", systemImage: "scissors")
                Link(destination: URL(string: "https://github.com/alfredang/LahLahDrama/releases/latest")!) {
                    Label("Get LahLah Drama for Mac or Windows", systemImage: "arrow.down.circle")
                }
            } header: { Text("In the desktop app") } footer: {
                Text("A draft made here is a practice draft: the right shape, with placeholder words that start with DRAFT for you to replace. A series made here stays on this device. To move it to the computer, share it as a file and use Import series in the desktop Studio: the words come across, not pictures.")
            }
            Section("Sample") {
                Button(store.hasSample ? "Put The Last Cup back as it was" : "Bring back The Last Cup") { store.restoreSample() }
                    .accessibilityIdentifier("restore")
            }
            Section {
                Link("Privacy", destination: URL(string: "https://www.tertiaryinfotech.com/privacy")!)
                Link("Terms", destination: URL(string: "https://www.tertiaryinfotech.com/terms")!)
                LabeledContent("Version", value: version)
            } footer: {
                Text("Your series are kept on this device only. The app has no account and collects nothing. The sample series is fictional. Companion to the course Create Micro Drama with AI, Tertiary Infotech Academy.")
            }
        }.listRowBackground(Color("Card")) }
        .scrollContentBackground(.hidden).background(Color("Paper"))
        .navigationTitle("About")
        .navigationBarTitleDisplayMode(.inline)
    }
}
