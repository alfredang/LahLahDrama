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
  - `frame.ts` picture shapes. `scenes.ts` scenes, spoken lines, on-screen text. `clipName.ts` clip file names. `kinds.ts` what is being made (drama is the default and keeps every rule). `tools.ts` the three film tools. `readiness.ts` the Pre-Production check.
  - `types.ts` data model. `rules.ts` validation. `draft.ts` writer briefs and deterministic drafts. `prompt.ts` five-part prompts. `continuity.ts` story so far. `courseCsv.ts` course file formats.
- `server/` plain `node:http`, no framework.
  - `main.ts` entry (127.0.0.1 only, Host and Origin checks). `api.ts` routes. `workspace.ts` all disk I/O. `pipeline.ts` the steps and the cost gate. `exportPack.ts`. `filmPack.ts` the Muse and Higgsfield ZIPs in Downloads. `assetPack.ts` the whole-project ZIP, for ChatGPT. `prePack.ts` + `pdf.ts` the Pre-Production Pack. `sample.ts` seed data. `env.ts` `.env` loading and `redact()`. `run.ts` child processes without a shell.
  - `pack.ts` ZIP and PNG writers. `lahlahVideo.ts` the LahLah Video connector (reads its control.json; never log or return the key). `keys.ts` the video site keys, kept outside the workspace.
  - `sampleInterview.ts` The Last Cup, six full episodes; its pictures are in `public/samples/the-last-cup/` (Vite copies them to `dist/`, so the desktop app has them).
  - `providers/types.ts` the two interfaces. `providers/registry.ts` the list. One file per provider under `writing/` and `media/`.
  - `autopilot.ts` storyline to finished series, resumable, state in `<series>/autopilot.json`. `agent.ts` the Claude/Codex panel, with one-step undo. `studio.ts` bible, reference sets, storyboard, prompt polish.
- `src-tauri/` desktop shell: runs the bun-compiled server on a free port. Series live in `~/LahLah Drama`.
- `ios/` iPhone and iPad app (SwiftUI, XcodeGen, iOS 17+, bundle id `com.tertiaryinfotech.lahlahdrama`). `shared/phone.ts` is the whole app logic: `screen(project, route)` says what to draw, `act()` and `setField()` what a tap or edit changes. `scripts/phone-core.ts` bundles it into `ios/LahLahDrama/Story/core.js` (run in JavaScriptCore) with The Last Cup and its pictures; `xcodegen generate` runs it. Swift only draws rows and keeps one JSON file per series in Documents.
- `src/` React app. `App.tsx` shell, the three numbered stages (`STAGES`) and hash routing. `tool.ts` the chosen film tool. `AgentPanel.tsx`, `Autopilot.tsx`. `views/` Bible, Season, Sets (Character Set and Location Set), Episode (outline, script, shots, results, edit list), Storyboard, Prompts + PromptCard, Check, ExportFlow (`film` = Production, `post` = Post-Production), Settings. `ui.tsx` Grid, Checks, Field. `views/FlowView.tsx` the story map (default page), `views/PlatformsView.tsx` the video sites, `GenrePick.tsx`.
- `workspace/` the user's series. Git-ignored. Both sample series are re-created at start whenever they are missing.

## Rules to keep

- **Vocabulary and rules come from the course.** Source of truth: the course's `mock_data.py` checkers. A file this app writes must still pass them. If you change a rule in `shared/rules.ts`, check it against the course checker.
- **Course CSV headers are fixed.** `shot-list.csv` exported for the course has exactly the nine course columns; the working copy adds `character`. `prompt-log.csv` working copy adds `asset`.
- **Identity words are injected by code** (`buildPrompt`), never by a writing model. A refinement changes exactly one prompt part and must keep them (`refinePrompt`).
- **Readable text is coverage = editor**: `forceEditorForText` runs on every save and on every writer reply.
- **The mock providers stay the default** and must run the whole pipeline with no key.
- **Money**: no generation without `estimate()` then `generate()` with the matching token. Paid providers are not contacted while `allow_paid` is off. Do not weaken this.
- **Three stages** (owner, 25 Dec 2026): "1 Pre-Production", "2 Production", "3 Post-Production", word for word, in the left panel. The course's three topics use the same names.
- **One prompt text**: `promptText()` / `filmShots()` in `shared/prompt.ts` is what the card shows, Copy prompt copies, and every ZIP and the PDF carry. `tests/stages.test.ts` compares them. Pictures are numbered person first, then place; only pictures on disk are numbered. Never format a prompt anywhere else.
- **Every shot has a prompt under Prompts**: `generate` shots a stored video prompt; `imply` and `editor` shots a still from `stillPlan()` / `stillShots()`, worked out each time through the same `promptLines()`. Never store stills in `prompts.json`: the course counts one prompt per `generate` shot. An end card on its own has words and no picture. An editor insert is built without people.
- **Extra views**: `Character.reference_set` and `Location.reference_set` are optional and never affect readiness or the numbered pictures of a shot. `referencePictures()` in `shared/studio.ts` is the one list of set pictures and their prompts. Scope `sets` draws main pictures first, then views, because a view copies its main picture; it is cut to `max_jobs_per_run`, says how many are `later`, and every batch is confirmed. The place rules (its light, no people, no readable signs) are put back by code (`readPlaceSet`).
- **One way to add a picture**: `addPicture()` for the sets and their views, `addFrame()` for a storyboard frame, both through `keepPicture()`.
- **Workflow**: LahLah Drama -> Meta Muse, Higgsfield or ChatGPT (by hand, from the ZIP) -> LahLah Video -> YouTube, TikTok or Instagram. This app never publishes.
- **Shape**: read it from `shapeOf(series.format.aspect_ratio)`; never hard-code 9:16. The course asks for 9:16, so another shape is an advice line, not a fail. The character sheet is always 16:9.
- **Character sheet**: three panels on mid-grey: front full body cropped at the neck, back full body, large face close-up. The user set this format.
- **Hand-off**: every shot has a clip on the timeline (a still when it is not filmed). An end card inside a shot becomes its own black clip. Do not rename `lahlah-edit/1` fields. Never replace a project in LahLah Video without the `replaces` confirmation.
- **Secrets**: only from the environment or `.env`. Never write one to `workspace/`, a log or an API response. Pass error text through `redact()`.
- **Provider honesty**: each adapter's header comment and its `status` say what was verified. `verified` means it was run end to end. Do not mark a provider verified without running a real job.
- **UI copy**: plain, direct, second person. No stock phrases. **No jargon on screen** (user rule, 24 Dec 2026): learners see "Story and characters", "Outline", "Film with AI"; the README's Course words table maps them. Data keys, CSV headers, file names and rule names keep the course terms, because the checkers and tests read them.
- **No credits needed**: Film the shots offers Meta Muse (default), Higgsfield (`filmPack.ts`) and ChatGPT (`assetPack.ts` + `chatgptMessage`). Both picture sets can be made elsewhere and added by hand. "Made with" on added clips goes into the results and the AI label note; do not default a ChatGPT clip to Meta AI.
- **DramaClaw**: inspiration only (Elastic License 2.0). Do not copy its code, prompts or assets.

## State on 25 Dec 2026 (v0.2.1)

- Verified end to end: mock writer, mock media, export pack, course checkers on the exported files. 118 tests pass. The Last Cup passes every rule in `shared/rules.ts`.
- Run live: Claude Code writer (whole two-episode series), Codex writer (one beat sheet), Codex images (every picture in The Last Cup), both agents in the AI panel.
- Higgsfield MCP: four paid jobs on 24 Dec 2026 (4, 7, 8 and 10 s, 480p, 9:16; 87 credits as quoted). 720p and several shots in one run are untried. `promptText()` puts the shot's script lines inside AUDIO; without them the tool only got "DIALOGUE Darren".
- Built, not run on a live job: Claude API, OpenAI API, Higgsfield image, Higgsfield voice, Seedance 2.5 on Higgsfield. Flags and model ids were checked with `--help`, `higgsfield model get` and `higgsfield generate cost` only.
- Hand-off checked with LahLah Video's own importer code and a stand-in server, not in the live app. No ZIP has been run through a Muse, Higgsfield or ChatGPT account. The reworded prompts of v0.2.0 (REFERENCES line, numbered pictures) have not been filmed.
- New in v0.2.0 and checked in a browser at 1280x800 and 1440x900, not in the Tauri window: the stages, both picture sets with Add a picture, Prompts, the check, the PDF, project kinds. Kinds other than drama were checked with the practice writer only.
- New in v0.2.1: a still-picture prompt for every shot that is not filmed, location extra views, **Make every missing picture**, a picture added by hand for an extra view or a storyboard frame. Checked in a headless browser at 1280x800 with the practice tools, in one Muse ZIP and in one PDF; the course checkers pass on the exported files of both samples. Not tried: the Tauri window, a real writer or image tool on the new steps, and the still prompts in any image tool.
- Stub: none. `seedance-ark` is now a real adapter, unverified like the other ten.

## State on 1 Jan 2027 (v0.4.0)

- New: **Story flow** (`src/views/FlowView.tsx`, data from `shared/flow.ts` through `GET /api/series/:id/flow`), **Video platforms** (`src/views/PlatformsView.tsx`), 30 genres with scenarios (`shared/genres.ts`, `src/GenrePick.tsx`), 15 sites to film by hand (`shared/tools.ts`).
- Eleven key-connected video adapters: one engine (`server/providers/media/rest.ts`: create, poll, download, https and host allow-list) and one spec per site (`restSites.ts`). All are `unverified`: written from each site's API pages on 1 Jan 2027 and run only against a fake `fetch` in `tests/flow.test.ts`. Do not mark one verified without a real job.
- Their cost: no site publishes a price the app can read, so `estimate()` is seconds times the rate the learner types (`LAHLAH_RATE_<ID>`). No rate means no quote, and the cost gate refuses the batch.
- Keys typed in the app go to `server/keys.ts`: `~/.config/lahlah-drama/keys.env`, mode 0600, outside the workspace (`LAHLAH_DRAMA_KEYS` in tests). `GET /api/connections` says only whether a key is set.
- Akool and Pika stay by hand (their APIs need a public picture address). Sora was dropped (API closed Sep 2026).
- Checked in a headless browser at 1280x800, light and dark, with the practice tools. 129 tests pass. Not tried: the Tauri window, and any site with a real key.
- FlowView trap: `eps ?? []` made a new list on every render, which restarted the measuring effect until React stopped it (error 185). Keep the one shared empty list.

## State on 1 Jan 2027 (v0.5.0): the Studio

- `src/views/StudioView.tsx` replaced the read-only flow map as the opening page (tab id is still `flow`). Boxes are absolutely placed; positions live in `<series>/studio.json` (`cleanLayout`, `PUT /api/series/:id/flow`) and are only a look. Every other edit goes through the existing saves (`saveSeries`, `saveSeason`, `put shots`), so the course files stay valid.
- `ArcEpisode.cast` and `.places` are new and optional: who and where the learner planned on the canvas. `plannedLine()` adds them to the writer's context in `pipeline.ctx`. The season PUT keeps only ids that exist. Importing `series-bible.csv` rebuilds the rows and drops them.
- `shared/gate.ts` is the check before filming (`riskGate`, `failureMemory`), after DramaFlow (arXiv 2612.00084). Fixed rules only; do not describe it as AI judging. It must stay silent on The Last Cup (all 40 shots "go"), so a new rule needs a look at that sample.
- Reordering moves only episodes with no written step, and only the last unwritten episode can be removed: episode folders and file names carry the number. Shots cannot be reordered or removed once the episode has a storyboard picture or a log row.
- Fields in the side panel save on blur and set `editing.dirty` while typing.
- `.studio` is the app shell's own class. The page uses `.stpage` and `st-` names.
- Checked in a headless browser with real pointer drags (move, connect, disconnect, rename, add, reorder, remove, write steps with the practice writer, edit a shot). 132 tests pass. Not tried: the Tauri window, touch screens, a series of 100 episodes.

## State on 1 Jan 2027 (v0.6.0): the Studio does the whole job

- The side panel now builds the character set and location set (tiles, draw, plan views, add your own), shows the scene set (`scenesOf`) with one storyboard frame per shot, films an episode (platform pick, then the same `estimate()` and token as everywhere else: the Studio has its own `quote`/`make`, never a direct generate), and sends to LahLah Video (asks before replacing).
- A picture file dropped on a person or place box becomes its main picture; on a tile or frame, that view or shot. A `.zip` or `.json` dropped on the canvas is imported.
- `server/seriesFile.ts`: `exportSeries` writes `<title>.lahlahdrama.zip` (manifest `lahlah-drama-series/1`, then `series/<every file>`; no dot folders, no `autopilot.json`, no `export/`). `importSeries` always makes a new id, keeps only known file types, refuses paths that climb out, and removes the folder if the series cannot be read. It also reads the phone file (`lahlah-drama-phone/1`): pictures are cleared and prompts are built again. Routes: `POST /api/series/:id/export`, `POST /api/import` (raw body, 1 GB cap). `unzip()` there reads stored and deflated entries only.
- Checked in a headless browser on a throwaway folder: add a picture by click and by drop (person, place, frame), film 7 practice clips through the cost dialog, a paid platform with paid generation off leaves the confirm button disabled, export then import gave a second series with its pictures and clips, and the LahLah Video send against a stand-in server asked before replacing and posted one hand-off after the yes. 140 tests pass. Not tried: drawing with a real image model from the Studio, a real video platform, the real LahLah Video app, a series over 1 GB.

## State on 1 Jan 2027: the iPhone and iPad app (1.0, build 1)

- Plans, writes, checks and hands out prompts. No AI writer, no pictures drawn, no filming, no LahLah Video hand-off, no keys: the drafts are the practice writer's.
- Tested: `tests/phone.test.ts`; XCTest unit tests and three UI tests on an iPhone and an iPad simulator; opened on a real iPhone and iPad.
- Store shots: `TEST_RUNNER_SHOTS_DIR=<folder> xcodebuild test …` runs `StoreShotsUITests` (skipped without it). Simulators: "LahLah Drama iPhone" and "LahLah Drama iPad 13". Tap only after the last screen has slid away.
- App Store Connect app id 6855029621, signing in `ios/ExportOptions.plist`, `ios/.env` git-ignored. Not sold in mainland China (two Apple forms needed). No Android app. The desktop app imports a phone series file (`lahlah-drama-phone/1`), words only; the phone cannot open a desktop export.
- A folder named `Resources` at the top of an iOS app bundle breaks code signing ("code object is not signed at all"); the folder is `Story`.
- A UI test must not read `UIPasteboard`: iOS shows an "allow paste" prompt and the run hangs.

## Look

- **LahLah Ember** (user rule, 1 Jan 2027; skill `lahlah-branding`): ember on warm paper. Desktop colours only in `src/tokens.css`; phone colours in `ios/LahLahDrama/Assets.xcassets` (`Paper`, `Card`, `Ember` for fills, `AccentColor` for text). Text on ember is `--on-ember`, never white.
- **Theme**: Light, Dark or System, starting on Light. Desktop: `src/theme.ts`, saved in `settings.json`, because the desktop app opens on a new port each time and its browser storage starts empty. Phone: About.

## Releases

Push a tag `vX.Y.Z` (the version in `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`). `.github/workflows/release.yml` builds two DMGs and a Windows installer, installs and starts each on a clean machine, lets an older copy update itself to the new files, then publishes them under fixed names that the README links to. Push to `release-test/<name>` to build and test without publishing. The `gh` token has no `workflow` scope: push workflow changes over SSH. The installers are not signed; LahLah Video's release workflow shows how to sign and notarise.

**Updates** (`src-tauri/src/updates.rs`, the same file as in LahLah Video; `src/updates.tsx`): the app reads `releases/latest/download/latest.json`, keeps the signed package in its cache folder and installs it on quit or with Restart to update. So every release marked latest must carry all files, which the release job does in one step. `scripts/test-update.mjs` proves an update for real (its first lines say how); `LAHLAH_UPDATE_NOW=1` acts like pressing the button. The signing key is a GitHub secret (`TAURI_SIGNING_PRIVATE_KEY`) and is kept outside this repository, in `~/.config/tertiary/updates/` on the release Mac (one key for the Mac apps, one for LahLah Video and LahLah Drama). Never commit or print them. Without the key, installed apps refuse every later update, so keep a backup. Checked for 0.3.0: button, quit and a changed package, on a Mac and on Windows.

## Gotchas

- The name was "Lahlah Drama" until 24 Dec 2026. The Mac disk ignores capitals, so `~/LahLah Drama` is the same folder as before. An older Electron app of the same name and bundle ID kept its series in `~/Documents/LahLah Drama`; this app does not read that folder.
- Tests and trials: set `LAHLAH_DOWNLOADS` and `LAHLAH_VIDEO_CONTROL`, or they write to the real Downloads folder and the user's open LahLah Video project.
- Unsaved edits: every view with a Save button sets `editing.dirty` (`src/clipboard.ts`). `refresh()` in `App.tsx` leaves the open view alone while it is set, and `go()` asks before leaving. Until v0.1.1 the autopilot poll saw "no run" as a change and reloaded the view every 6 seconds, wiping what was typed.
- `series-bible.csv` has no ids: `bibleFromCsv` matches people by name first, because an id need not come from the full name (`rachel` is Rachel Seah).
- Links from before v0.2.0 (`t=episodes&v=export`) open Film the shots: see `readHash()`.
- An effect must not return a value: `useEffect(() => el.scrollIntoView())` blanked the page.
- `window.confirm` does nothing in the desktop window; use the app's own dialog.

- Seedance 2.5 on Higgsfield takes a minimum of 4 seconds; a 3-second hook is generated at 4 and trimmed.
- Higgsfield references must be PNG, JPG or WebP. Mock character sheets are SVG and are skipped.
- `higgsfield generate create --wait --json` output shape is unknown; `mediaUrls()` searches the reply for a media link.
- The Playwright tool saves screenshots under the session's own folder, not here. Copy the README ones to the project root. `docs/` and video files are git-ignored.
- No ffmpeg: mock clips become SVG stills and there is no `rough-cut.mp4`. Local ffmpeg has no `drawtext`, so the mock clip draws its shot number with `drawbox`.
