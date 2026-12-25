# CLAUDE.md

## What this is

**LahLah Drama**: a local-first app (Node 20+, TypeScript, React + Vite) for producing a long serialised vertical micro drama, 6 to 100 episodes of 45 to 180 seconds (vertical by default; 16:9, 1:1 and 4:5 are allowed), with the same characters and places throughout. Companion tool for the course *Create Micro Drama with AI* (TGS-2026066846). Sibling of LahLah Video (`../lahlahvideoapp`), whose `lahlah-edit/1` hand-off file this app writes.

Write the name as "LahLah Drama" exactly.

## Commands

```bash
npm install
npm start          # http://localhost:4747 (PORT to change). API + browser app in one process
npm test           # vitest: rules, prompts, continuity, CSV formats, mock pipeline end to end
npm run demo       # mock pipeline for Episode 1 of the sample, in the terminal
npm run typecheck
npm run build && npm run serve   # built app, no live reload
npm run desktop:build            # Mac app; needs cargo and bun on PATH
npm run icon                     # redraw the masks icon and every size of it
```

Tests use a throwaway folder (`LAHLAH_DRAMA_HOME`). They never call a paid provider.

## Layout

- `shared/plain.ts` turns course terms into the plain words on screen (rule texts, shot sizes, how a shot is made).
- `shared/` is pure and has no Node or DOM imports. Server, browser and tests all use it.
  - `frame.ts` picture shapes. `scenes.ts` scenes, spoken lines, on-screen text. `clipName.ts` clip file names.
  - `types.ts` data model. `rules.ts` validation. `draft.ts` writer briefs and deterministic drafts. `prompt.ts` five-part prompts. `continuity.ts` story so far. `courseCsv.ts` course file formats.
- `server/` plain `node:http`, no framework.
  - `main.ts` entry (127.0.0.1 only, Host and Origin checks). `api.ts` routes. `workspace.ts` all disk I/O. `pipeline.ts` the steps and the cost gate. `exportPack.ts`. `sample.ts` seed data. `env.ts` `.env` loading and `redact()`. `run.ts` child processes without a shell.
  - `musePack.ts` the Meta Muse ZIP in Downloads. `assetPack.ts` the "Download everything" ZIP. `pack.ts` ZIP and PNG writers. `lahlahVideo.ts` the LahLah Video connector (reads its control.json; never log or return the key).
  - `sampleInterview.ts` The Last Cup, six full episodes; its pictures are in `public/samples/the-last-cup/` (Vite copies them to `dist/`, so the desktop app has them).
  - `providers/types.ts` the two interfaces. `providers/registry.ts` the list. One file per provider under `writing/` and `media/`.
  - `autopilot.ts` storyline to finished series, resumable, state in `<series>/autopilot.json`. `agent.ts` the Claude/Codex panel, with one-step undo. `studio.ts` bible, reference sets, storyboard, prompt polish.
- `src-tauri/` desktop shell: runs the bun-compiled server on a free port. Series live in `~/LahLah Drama`.
- `src/` React app. `App.tsx` shell, six tabs and hash routing. `AgentPanel.tsx`, `Autopilot.tsx`. `views/` Bible, Season, Episode, Storyboard, CharacterSets, Settings, ExportFlow (the five steps from Muse to publishing). `ui.tsx` Grid, Checks, Field.
- `workspace/` the user's series. Git-ignored. Both sample series are re-created at start whenever they are missing.

## Rules to keep

- **Vocabulary and rules come from the course.** Source of truth: the course's `mock_data.py` checkers. A file this app writes must still pass them. If you change a rule in `shared/rules.ts`, check it against the course checker.
- **Course CSV headers are fixed.** `shot-list.csv` exported for the course has exactly the nine course columns; the working copy adds `character`. `prompt-log.csv` working copy adds `asset`.
- **Identity words are injected by code** (`buildPrompt`), never by a writing model. A refinement changes exactly one prompt part and must keep them (`refinePrompt`).
- **Readable text is coverage = editor**: `forceEditorForText` runs on every save and on every writer reply.
- **The mock providers stay the default** and must run the whole pipeline with no key.
- **Money**: no generation without `estimate()` then `generate()` with the matching token. Paid providers are not contacted while `allow_paid` is off. Do not weaken this.
- **Workflow**: LahLah Drama -> Meta Muse or ChatGPT (by hand, from the ZIP) -> LahLah Video -> YouTube, TikTok or Instagram. This app never publishes.
- **Shape**: read it from `shapeOf(series.format.aspect_ratio)`; never hard-code 9:16. The course asks for 9:16, so another shape is an advice line, not a fail. The character sheet is always 16:9.
- **Character sheet**: three panels on mid-grey: front full body cropped at the neck, back full body, large face close-up. The user set this format.
- **Hand-off**: every shot has a clip on the timeline (a still when it is not filmed). An end card inside a shot becomes its own black clip. Do not rename `lahlah-edit/1` fields. Never replace a project in LahLah Video without the `replaces` confirmation.
- **Secrets**: only from the environment or `.env`. Never write one to `workspace/`, a log or an API response. Pass error text through `redact()`.
- **Provider honesty**: each adapter's header comment and its `status` say what was verified. `verified` means it was run end to end. Do not mark a provider verified without running a real job.
- **UI copy**: plain, direct, second person. No stock phrases. **No jargon on screen** (user rule, 24 Dec 2026): learners see "Story and characters", "Outline", "Film with AI"; the README's Course words table maps them. Data keys, CSV headers, file names and rule names keep the course terms, because the checkers and tests read them.
- **No credits needed**: Export step 2 offers Meta Muse (`musePack.ts`) or ChatGPT (`assetPack.ts` + `chatgptMessage`). "Made with" on added clips goes into the results and the AI label note; do not default a ChatGPT clip to Meta AI.
- **DramaClaw**: inspiration only (Elastic License 2.0). Do not copy its code, prompts or assets.

## State on 24 Dec 2026

- Verified end to end: mock writer, mock media, export pack, course checkers on the exported files. 89 tests pass. The Last Cup passes every rule in `shared/rules.ts`.
- Run live: Claude Code writer (whole two-episode series), Codex writer (one beat sheet), Codex images (every picture in The Last Cup), both agents in the AI panel.
- Higgsfield MCP: four paid jobs on 24 Dec 2026 (4, 7, 8 and 10 s, 480p, 9:16; 87 credits as quoted). 720p and several shots in one run are untried. `videoPrompt()` puts the shot's script lines inside AUDIO; without them the tool only got "DIALOGUE Darren".
- Built, not run on a live job: Claude API, OpenAI API, Higgsfield image, Higgsfield voice, Seedance 2.5 on Higgsfield. Flags and model ids were checked with `--help`, `higgsfield model get` and `higgsfield generate cost` only.
- Hand-off checked with LahLah Video's own importer code and a stand-in server, not in the live app. The Muse ZIP has not been run through a Muse account; whether Muse takes a ZIP directly is unknown.
- Stub: Seedance direct API (`seedance-ark`).

## Releases

Push a tag `vX.Y.Z` (the version in `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`). `.github/workflows/release.yml` builds two DMGs and a Windows installer, installs and starts each on a clean machine, then publishes them under fixed names that the README links to. Push to `release-test/<name>` to build and test without publishing. The `gh` token has no `workflow` scope: push workflow changes over SSH. The installers are not signed; LahLah Video's release workflow shows how to sign and notarise.

## Gotchas

- The name was "Lahlah Drama" until 24 Dec 2026. The Mac disk ignores capitals, so `~/LahLah Drama` is the same folder as before. An older Electron app of the same name and bundle ID kept its series in `~/Documents/LahLah Drama`; this app does not read that folder.
- Tests and trials: set `LAHLAH_DOWNLOADS` and `LAHLAH_VIDEO_CONTROL`, or they write to the real Downloads folder and the user's open LahLah Video project.
- Unsaved edits: every view with a Save button sets `editing.dirty` (`src/clipboard.ts`). `refresh()` in `App.tsx` leaves the open view alone while it is set, and `go()` asks before leaving. Until v0.1.1 the autopilot poll saw "no run" as a change and reloaded the view every 6 seconds, wiping what was typed.
- `series-bible.csv` has no ids: `bibleFromCsv` matches people by name first, because an id need not come from the full name (`rachel` is Rachel Seah).
- An effect must not return a value: `useEffect(() => el.scrollIntoView())` blanked the page.
- `window.confirm` does nothing in the desktop window; use the app's own dialog.

- Seedance 2.5 on Higgsfield takes a minimum of 4 seconds; a 3-second hook is generated at 4 and trimmed.
- Higgsfield references must be PNG, JPG or WebP. Mock character sheets are SVG and are skipped.
- `higgsfield generate create --wait --json` output shape is unknown; `mediaUrls()` searches the reply for a media link.
- The Playwright tool saves screenshots under the session's own folder, not here. Copy the README ones to the project root. `docs/` and video files are git-ignored.
- No ffmpeg: mock clips become SVG stills and there is no `rough-cut.mp4`. Local ffmpeg has no `drawtext`, so the mock clip draws its shot number with `drawbox`.
