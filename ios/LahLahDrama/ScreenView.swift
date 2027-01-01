import SwiftUI
import UIKit

/// Draws one screen that shared/phone.ts describes: sections of rows, and a strip of episode cards.
struct ScreenView: View {
    @EnvironmentObject private var store: Store
    @EnvironmentObject private var router: Router
    var series: String
    var route: String

    @State private var editing: Row.Edit?
    @State private var asking: Row.Action?
    @State private var picture: Shown?

    struct Shown: Identifiable { var id: String; var title: String }

    var body: some View {
        let _ = store.revision
        Group {
            if let screen = store.screen(series, route) {
                List {
                    ForEach(Array(screen.sections.enumerated()), id: \.offset) { _, section in
                        Section {
                            if let cards = section.cards {
                                ScrollView(.horizontal, showsIndicators: false) {
                                    LazyHStack(alignment: .top, spacing: 12) {
                                        ForEach(Array(cards.enumerated()), id: \.offset) { index, card in
                                            Button { router.open(series, card.go) } label: { EpisodeCard(card: card, number: index + 1) }
                                                .buttonStyle(.plain)
                                                .accessibilityIdentifier("episode-\(index + 1)")
                                        }
                                    }
                                    .padding(.horizontal, 16).padding(.vertical, 4)
                                }
                                .listRowInsets(EdgeInsets())
                                .listRowBackground(Color.clear)
                            }
                            ForEach(Array(section.rows.enumerated()), id: \.offset) { _, row in
                                rowView(row)
                            }
                        } header: {
                            if let header = section.header { Text(header) }
                        } footer: {
                            if let footer = section.footer { Text(footer) }
                        }
                    }
                }
                .listStyle(.insetGrouped)
                .navigationTitle(screen.title)
                .navigationBarTitleDisplayMode(route == "series" ? .large : .inline)
                .toolbar {
                    if let subtitle = screen.subtitle, route != "series" {
                        ToolbarItem(placement: .principal) {
                            VStack(spacing: 0) {
                                Text(screen.title).font(.headline)
                                Text(subtitle).font(.caption2).foregroundStyle(.secondary).lineLimit(1)
                            }
                        }
                    }
                }
                .safeAreaInset(edge: .top, spacing: 0) {
                    if route == "series", let subtitle = screen.subtitle {
                        Text(subtitle).font(.footnote).foregroundStyle(.secondary)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(.horizontal, 20).padding(.bottom, 6)
                            .background(Color(.systemGroupedBackground))
                    }
                }
            } else {
                ContentUnavailableView("This is no longer here", systemImage: "questionmark.folder", description: Text("Go back and open it again."))
            }
        }
        .sheet(item: $editing) { edit in
            EditSheet(edit: edit) { value in
                store.set(series, edit.path, value)
            }
        }
        .sheet(item: $picture) { shown in PictureView(name: shown.id, title: shown.title) }
        .confirmationDialog(asking?.confirm ?? "", isPresented: Binding(get: { asking != nil }, set: { if !$0 { asking = nil } }), titleVisibility: .visible) {
            Button(asking?.danger == true ? "Remove" : "Continue", role: asking?.danger == true ? .destructive : nil) {
                if let asking { run(asking.id) }
                asking = nil
            }
        }
    }

    private func run(_ action: String) {
        guard let go = store.act(series, action) else { return }
        if go == "back" { router.back() } else { router.open(series, go) }
    }

    @ViewBuilder
    private func rowView(_ row: Row) -> some View {
        if let edit = row.edit {
            Button { editing = edit } label: {
                VStack(alignment: .leading, spacing: 3) {
                    Text(row.title).font(.caption).foregroundStyle(.secondary)
                    Text(edit.value.isEmpty ? "Tap to write" : edit.value)
                        .foregroundStyle(edit.value.isEmpty ? .tertiary : (edit.value.hasPrefix("DRAFT") ? .secondary : .primary))
                        .multilineTextAlignment(.leading)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityHint("Opens the editor")
        } else if let action = row.action {
            Button(role: action.danger == true ? .destructive : nil) {
                if action.confirm != nil { asking = action } else { run(action.id) }
            } label: {
                Label(row.title, systemImage: action.danger == true ? "trash" : (action.id.hasPrefix("write") ? "wand.and.stars" : "plus.circle"))
            }
            .accessibilityIdentifier("action-\(action.id)")
        } else if let share = row.share {
            ShareLink(item: share.text, subject: Text(share.name), preview: SharePreview(share.name)) {
                Label(row.title, systemImage: "square.and.arrow.up")
            }
        } else if let copy = row.copy {
            VStack(alignment: .leading, spacing: 8) {
                Text(row.title).font(.callout).textSelection(.enabled)
                if let detail = row.detail { Text(detail).font(.caption).foregroundStyle(.secondary) }
                Button {
                    UIPasteboard.general.string = copy
                    store.say("Copied.")
                } label: { Label("Copy", systemImage: "doc.on.doc").font(.subheadline.weight(.medium)) }
                    .buttonStyle(.bordered)
                    .accessibilityIdentifier("copy")
            }
            .padding(.vertical, 2)
        } else if let go = row.go {
            NavigationLink(value: Place.route(series: series, route: go)) { content(row) }
        } else if row.image != nil {
            Button { picture = Shown(id: row.image ?? "", title: row.title) } label: { content(row).contentShape(Rectangle()) }
                .buttonStyle(.plain)
                .accessibilityHint("Shows the picture")
        } else {
            content(row)
        }
    }

    private func content(_ row: Row) -> some View {
        HStack(alignment: .center, spacing: 12) {
            if let image = Store.picture(row.image) {
                Image(uiImage: image).resizable().scaledToFill()
                    .frame(width: 58, height: 58).clipShape(RoundedRectangle(cornerRadius: 9))
                    .accessibilityHidden(true)
            }
            VStack(alignment: .leading, spacing: 3) {
                Text(row.title).foregroundStyle(.primary).multilineTextAlignment(.leading)
                if let detail = row.detail, !detail.isEmpty {
                    Text(detail).font(.footnote).foregroundStyle(.secondary).multilineTextAlignment(.leading).lineLimit(row.go == nil ? nil : 3)
                }
            }
            Spacer(minLength: 4)
            if let badge = row.badge { Badge(text: badge, tone: row.tone) }
        }
    }
}

extension Row.Edit: Identifiable { var id: String { path } }

/// One episode in the strip: its picture, title, first image, how much is at stake, and how far it is.
struct EpisodeCard: View {
    var card: Card
    var number: Int
    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            ZStack(alignment: .topLeading) {
                if let picture = Store.picture(card.image) {
                    Image(uiImage: picture).resizable().scaledToFill()
                } else {
                    LinearGradient(colors: [Color("AccentColor").opacity(0.30), Color("AccentColor").opacity(0.10)], startPoint: .top, endPoint: .bottom)
                    Text("\(number)").font(.system(size: 54, weight: .bold, design: .rounded)).foregroundStyle(Color("AccentColor").opacity(0.55))
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                }
            }
            .frame(width: 150, height: 170).clipped()
            VStack(alignment: .leading, spacing: 5) {
                Text(card.title).font(.subheadline.weight(.semibold)).lineLimit(2).multilineTextAlignment(.leading)
                Text(card.detail).font(.caption).foregroundStyle(.secondary).lineLimit(3).multilineTextAlignment(.leading)
                HStack(spacing: 3) {
                    ForEach(1...5, id: \.self) { step in
                        Capsule().fill(step <= card.level ? Color("AccentColor") : Color(.systemFill)).frame(height: 4)
                    }
                }
                .accessibilityElement(children: .ignore)
                .accessibilityLabel("At stake: \(card.level) of 5")
                Badge(text: card.badge, tone: card.tone)
            }
            .padding(10)
            .frame(width: 150, alignment: .leading)
        }
        .frame(width: 150, height: 318, alignment: .top)
        .background(Color(.secondarySystemGroupedBackground), in: RoundedRectangle(cornerRadius: 14))
        .clipShape(RoundedRectangle(cornerRadius: 14))
        .contentShape(RoundedRectangle(cornerRadius: 14))
    }
}

struct EditSheet: View {
    @Environment(\.dismiss) private var dismiss
    var edit: Row.Edit
    var save: (String) -> Void
    @State private var text = ""
    @FocusState private var focused: Bool

    var body: some View {
        NavigationStack {
            Form {
                if edit.long == true {
                    TextEditor(text: $text).frame(minHeight: 180).focused($focused).accessibilityIdentifier("editor")
                } else {
                    TextField(edit.label, text: $text).focused($focused)
                        .keyboardType(edit.number == true ? .numberPad : .default)
                        .accessibilityIdentifier("editor")
                }
                if edit.value.hasPrefix("DRAFT") {
                    Section { Button("Clear the placeholder") { text = "" } }
                }
            }
            .navigationTitle(edit.label)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") { save(text); dismiss() }.accessibilityIdentifier("save")
                }
            }
            .onAppear { text = edit.value; focused = true }
        }
        .presentationDetents(edit.long == true ? [.medium, .large] : [.height(230)])
    }
}

struct PictureView: View {
    @Environment(\.dismiss) private var dismiss
    var name: String
    var title: String
    var body: some View {
        NavigationStack {
            Group {
                if let image = Store.picture(name) {
                    ScrollView([.horizontal, .vertical]) {
                        Image(uiImage: image).resizable().scaledToFit().containerRelativeFrame([.horizontal, .vertical])
                    }
                    .toolbar {
                        ToolbarItem(placement: .bottomBar) {
                            ShareLink(item: Image(uiImage: image), preview: SharePreview(name, image: Image(uiImage: image))) {
                                Label("Share or save the picture", systemImage: "square.and.arrow.up")
                            }
                        }
                    }
                } else {
                    ContentUnavailableView("No picture", systemImage: "photo")
                }
            }
            .background(Color.black.opacity(0.92))
            .navigationTitle(title)
            .navigationBarTitleDisplayMode(.inline)
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
        }
    }
}
