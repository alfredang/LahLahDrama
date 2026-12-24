# CLAUDE.md

## What this is

**Lahlah Drama**: a local-first app (Node 20+, TypeScript, React + Vite) for producing a long serialised vertical micro drama, 6 to 100 episodes of 45 to 180 seconds, with the same characters and places throughout. Companion tool for the course *Create Micro Drama with AI* (TGS-2026066846). Sibling of LahLah Video (`../mobile/iOS/lahlahvideo`), whose `lahlah-edit/1` hand-off file this app writes.

Write the name as "Lahlah Drama" exactly.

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

- `shared/` is pure and has no Node or DOM imports. Server, browser and tests all use it.
  - `types.ts` data model. `rules.ts` validation. `draft.ts` writer briefs and deterministic drafts. `prompt.ts` five-part prompts. `continuity.ts` story so far. `courseCsv.ts` course file formats.
- `server/` plain `node:http`, no framework.
  - `main.ts` entry (127.0.0.1 only, Host and Origin checks). `api.ts` routes. `workspace.ts` all disk I/O. `pipeline.ts` the steps and the cost gate. `exportPack.ts`. `sample.ts` seed data. `env.ts` `.env` loading and `redact()`. `run.ts` child processes without a shell.
  - `providers/types.ts` the two interfaces. `providers/registry.ts` the list. One file per provider under `writing/` and `media/`.
  - `autopilot.ts` storyline to finished series, resumable, state in `<series>/autopilot.json`. `agent.ts` the Claude/Codex panel, with one-step undo. `studio.ts` bible, reference sets, storyboard, prompt polish.
- `src-tauri/` desktop shell: runs the bun-compiled server on a free port. Series live in `~/Lahlah Drama`.
- `src/` React app. `App.tsx` shell, six tabs and hash routing. `AgentPanel.tsx`, `Autopilot.tsx`. `views/` Bible, Season, Episode, Storyboard, CharacterSets, Settings. `ui.tsx` Grid, Checks, Field.
- `workspace/` the user's series. Git-ignored. The sample series is re-created at start whenever it is missing.

## Rules to keep

- **Vocabulary and rules come from the course.** Source of truth: the course's `mock_data.py` checkers. A file this app writes must still pass them. If you change a rule in `shared/rules.ts`, check it against the course checker.
- **Course CSV headers are fixed.** `shot-list.csv` exported for the course has exactly the nine course columns; the working copy adds `character`. `prompt-log.csv` working copy adds `asset`.
- **Identity words are injected by code** (`buildPrompt`), never by a writing model. A refinement changes exactly one prompt part and must keep them (`refinePrompt`).
- **Readable text is coverage = editor**: `forceEditorForText` runs on every save and on every writer reply.
- **The mock providers stay the default** and must run the whole pipeline with no key.
- **Money**: no generation without `estimate()` then `generate()` with the matching token. Paid providers are not contacted while `allow_paid` is off. Do not weaken this.
- **Secrets**: only from the environment or `.env`. Never write one to `workspace/`, a log or an API response. Pass error text through `redact()`.
- **Provider honesty**: each adapter's header comment and its `status` say what was verified. `verified` means it was run end to end. Do not mark a provider verified without running a real job.
- **UI copy**: plain, direct, second person. No stock phrases.
- **DramaClaw**: inspiration only (Elastic License 2.0). Do not copy its code, prompts or assets.

## State on 24 Dec 2026

- Verified end to end: mock writer, mock media, export pack, course checkers on the exported files. 71 tests pass.
- Run live: Claude Code writer (whole two-episode series), Codex writer (one beat sheet), Codex images (one character sheet), both agents in the AI panel.
- Built, not run on a live job: Higgsfield MCP, Claude API, OpenAI API, Higgsfield image, Higgsfield voice, Seedance 2.5 on Higgsfield. Flags and model ids were checked with `--help`, `higgsfield model get` and `higgsfield generate cost` only.
- Stub: Seedance direct API (`seedance-ark`).
- Not published anywhere. No remote repository.

## Gotchas

- This Tauri app replaced an older Electron "LahLah Drama.app" on 24 Dec 2026 (same bundle ID). The old one kept its series in `~/Documents/LahLah Drama`; this one uses `~/Lahlah Drama`.
- An effect must not return a value: `useEffect(() => el.scrollIntoView())` blanked the page.
- `window.confirm` does nothing in the desktop window; use the app's own dialog.

- Seedance 2.5 on Higgsfield takes a minimum of 4 seconds; a 3-second hook is generated at 4 and trimmed.
- Higgsfield references must be PNG, JPG or WebP. Mock character sheets are SVG and are skipped.
- `higgsfield generate create --wait --json` output shape is unknown; `mediaUrls()` searches the reply for a media link.
- The Playwright tool saves screenshots under the session's own folder, not here. Copy the README ones to the project root. `docs/` and video files are git-ignored.
- No ffmpeg: mock clips become SVG stills and there is no `rough-cut.mp4`. Local ffmpeg has no `drawtext`, so the mock clip draws its shot number with `drawbox`.
