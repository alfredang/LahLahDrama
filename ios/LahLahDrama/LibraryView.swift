import SwiftUI
import UniformTypeIdentifiers

struct LibraryView: View {
    @EnvironmentObject private var store: Store
    @EnvironmentObject private var router: Router
    @State private var adding = false
    @State private var importing = false
    @State private var removing: Summary?

    private let columns = [GridItem(.adaptive(minimum: 158, maximum: 240), spacing: 14)]

    var body: some View {
        ScrollView {
            if store.items.isEmpty {
                ContentUnavailableView {
                    Label("No series yet", systemImage: "theatermasks")
                } description: {
                    Text("Start a series from a genre, or bring back the sample to see a finished one.")
                } actions: {
                    Button("Start a series") { adding = true }.buttonStyle(.borderedProminent)
                    Button("Bring back The Last Cup") { store.restoreSample() }
                }
                .padding(.top, 60)
            } else {
                LazyVGrid(columns: columns, spacing: 14) {
                    ForEach(store.items) { item in
                        Button { router.open(item.id, "series") } label: { SeriesTile(item: item) }
                            .buttonStyle(.plain)
                            .accessibilityIdentifier("series-\(item.id)")
                            .contextMenu {
                                if let url = store.export(item.id) {
                                    ShareLink(item: url) { Label("Share as a file", systemImage: "square.and.arrow.up") }
                                }
                                Button(role: .destructive) { removing = item } label: { Label("Delete", systemImage: "trash") }
                            }
                    }
                }
                .padding(16)
                Text("Press and hold a series to share it as a file or delete it.")
                    .font(.footnote).foregroundStyle(.secondary).padding(.bottom, 24)
            }
        }
        .background(Color("Paper"))
        .navigationTitle("LahLah Drama")
        .toolbar {
            ToolbarItem(placement: .topBarLeading) {
                Button { router.path.append(.about) } label: { Image(systemName: "info.circle") }
                    .accessibilityLabel("About").accessibilityIdentifier("about")
            }
            ToolbarItem(placement: .topBarTrailing) {
                Menu {
                    Button { adding = true } label: { Label("Start a series", systemImage: "plus") }
                    Button { importing = true } label: { Label("Open a series file", systemImage: "folder") }
                } label: { Image(systemName: "plus") }
                    .accessibilityLabel("Add").accessibilityIdentifier("add")
            }
        }
        .sheet(isPresented: $adding) {
            NewSeriesView { id in router.open(id, "series") }
        }
        .fileImporter(isPresented: $importing, allowedContentTypes: [.json]) { result in
            if case .success(let url) = result { store.importFile(url) }
        }
        .confirmationDialog(removing.map { "Delete \($0.title)?" } ?? "", isPresented: Binding(get: { removing != nil }, set: { if !$0 { removing = nil } }), titleVisibility: .visible) {
            Button("Delete", role: .destructive) { if let removing { store.delete(removing.id) }; removing = nil }
        } message: {
            Text("Everything written for it on this device is removed.")
        }
    }
}

struct SeriesTile: View {
    var item: Summary
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ZStack {
                if let picture = Store.picture(item.image) {
                    Image(uiImage: picture).resizable().scaledToFill()
                } else {
                    LinearGradient(colors: [Color("Ember").opacity(0.9), Color("Ember").opacity(0.5)], startPoint: .topLeading, endPoint: .bottomTrailing)
                    Image(systemName: "theatermasks.fill").font(.system(size: 34)).foregroundStyle(.white.opacity(0.9))
                }
            }
            .frame(height: 104).frame(maxWidth: .infinity).clipped()
            VStack(alignment: .leading, spacing: 4) {
                Text(item.title).font(.headline).lineLimit(2).multilineTextAlignment(.leading)
                if !item.genre.isEmpty { Text(item.genre).font(.caption).foregroundStyle(.secondary).lineLimit(1) }
                HStack(spacing: 6) {
                    ProgressView(value: Double(item.done), total: Double(max(item.episodes, 1))).tint(item.done == item.episodes ? .green : Color("Ember"))
                    Text("\(item.done) of \(item.episodes)").font(.caption2.monospacedDigit()).foregroundStyle(.secondary)
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("\(item.done) of \(item.episodes) episodes ready")
            }
            .padding(12)
        }
        .background(Color("Card"), in: RoundedRectangle(cornerRadius: 16))
        .clipShape(RoundedRectangle(cornerRadius: 16))
        .contentShape(RoundedRectangle(cornerRadius: 16))
    }
}

struct NewSeriesView: View {
    @EnvironmentObject private var store: Store
    @Environment(\.dismiss) private var dismiss
    var opened: (String) -> Void

    @State private var title = ""
    @State private var genre: Genre?
    @State private var idea = ""
    @State private var episodes = 6
    @State private var seconds = 60
    @State private var genres: [Genre] = []

    var body: some View {
        NavigationStack {
            Form { Group {
                Section("Title") {
                    TextField("The name of your series", text: $title).accessibilityIdentifier("title")
                }
                Section {
                    ScrollView(.horizontal, showsIndicators: false) {
                        LazyHGrid(rows: [GridItem(.fixed(38)), GridItem(.fixed(38)), GridItem(.fixed(38))], spacing: 8) {
                            ForEach(genres) { item in
                                let on = genre == item
                                Button {
                                    genre = on ? nil : item
                                    if !on, !item.scenarios.contains(idea), genres.contains(where: { $0.scenarios.contains(idea) }) { idea = "" }
                                } label: {
                                    Text(item.name).font(.subheadline.weight(.medium))
                                        .padding(.horizontal, 12).frame(height: 34)
                                        .foregroundStyle(on ? .white : .primary)
                                        .background(Color(hue: item.hue / 360, saturation: on ? 0.72 : 0.28, brightness: on ? 0.72 : 0.95).opacity(on ? 1 : 0.55), in: Capsule())
                                }
                                .buttonStyle(.plain)
                                .accessibilityIdentifier("genre-\(item.id)")
                                .accessibilityAddTraits(on ? .isSelected : [])
                            }
                        }
                        .padding(.vertical, 4)
                    }
                    .listRowInsets(EdgeInsets(top: 6, leading: 14, bottom: 6, trailing: 0))
                    if let genre { Text(genre.about).font(.footnote).foregroundStyle(.secondary) }
                } header: { Text("Genre") } footer: { Text("Swipe sideways for more. You can skip this.") }
                if let genre {
                    Section("Pick a storyline, or write your own below") {
                        ForEach(genre.scenarios, id: \.self) { text in
                            Button { idea = text } label: {
                                HStack(alignment: .top) {
                                    Text(text).foregroundStyle(.primary).multilineTextAlignment(.leading)
                                    Spacer()
                                    Image(systemName: idea == text ? "checkmark.circle.fill" : "circle").foregroundStyle(idea == text ? Color("AccentColor") : .secondary)
                                }
                            }
                            .accessibilityIdentifier("scenario")
                        }
                    }
                }
                Section("Storyline") {
                    TextField("What happens, in a sentence or two", text: $idea, axis: .vertical).lineLimit(3...8)
                }
                Section {
                    Stepper("\(episodes) episodes", value: $episodes, in: 6...100)
                    Stepper("\(seconds) seconds each", value: $seconds, in: 45...180, step: 15)
                } footer: {
                    Text("Vertical, 9:16. The app drafts an outline for every episode, which you then rewrite in your own words.")
                }
            }.listRowBackground(Color("Card")) }
            .scrollContentBackground(.hidden).background(Color("Paper"))
            .navigationTitle("Start a series")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Create") {
                        if let id = store.create(title: title, genre: genre?.name ?? "", idea: idea, episodes: episodes, seconds: seconds) {
                            dismiss()
                            opened(id)
                        } else {
                            store.say("The series could not be created.")
                        }
                    }
                    .disabled(title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty)
                    .accessibilityIdentifier("create")
                }
            }
            .onAppear { if genres.isEmpty { genres = store.genres } }
        }
    }
}
