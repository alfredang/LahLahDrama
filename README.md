# LahLah Drama

**Plan 100 episodes. Keep one face. Ship them one at a time.**

LahLah Drama is a small app that runs on your own computer and takes a video project, first of all a vertical micro drama, from a one-sentence idea to clips ready to edit, episode after episode, without the lead changing her shirt in episode 37.

It is the companion tool for the two-day course **Create Micro Drama with AI** (TGS-2026066846, Tertiary Infotech Academy). It checks your work against the course's rules, in plain words. See [Course words](#course-words) for the term behind each label.

![The three stages on the left, and one prompt card per shot with the pictures to attach](screenshot.png)

It opens with two sample series:

- **The Kueh Heiress** for Ondeh Days (a fictional kueh shop in Joo Chiat): the plan for six episodes, and the Episode 1 outline, script and shot list from the course.
- **The Last Cup**, a workplace drama about a job interview for a Sales Director. All six episodes are finished on paper: scenes, script, shots, storyboard and prompts, with the character sheets, places and storyboard frames already drawn. Take it straight to Production.

## Download

[![Latest version](https://img.shields.io/github/v/release/alfredang/LahLahDrama?label=latest%20version&color=e8743b)](https://github.com/alfredang/LahLahDrama/releases/latest)

[![Download for Mac (Apple silicon)](https://img.shields.io/badge/Download_for_Mac-Apple_silicon-111111?style=for-the-badge&logo=apple&logoColor=white)](https://github.com/alfredang/LahLahDrama/releases/latest/download/LahLahDrama_aarch64.dmg)
[![Download for Mac (Intel)](https://img.shields.io/badge/Download_for_Mac-Intel-555555?style=for-the-badge&logo=apple&logoColor=white)](https://github.com/alfredang/LahLahDrama/releases/latest/download/LahLahDrama_x64.dmg)
[![Download for Windows](https://img.shields.io/badge/Download_for_Windows-10_%2F_11-0078D4?style=for-the-badge)](https://github.com/alfredang/LahLahDrama/releases/latest/download/LahLahDrama_x64-setup.exe)

| Your computer | Download | Then |
|---|---|---|
| **Mac**, M1 or newer | [LahLahDrama_aarch64.dmg](https://github.com/alfredang/LahLahDrama/releases/latest/download/LahLahDrama_aarch64.dmg) | Open it and drag LahLah Drama into Applications |
| **Mac**, Intel | [LahLahDrama_x64.dmg](https://github.com/alfredang/LahLahDrama/releases/latest/download/LahLahDrama_x64.dmg) | Open it and drag LahLah Drama into Applications |
| **Windows** 10 or 11 | [LahLahDrama_x64-setup.exe](https://github.com/alfredang/LahLahDrama/releases/latest/download/LahLahDrama_x64-setup.exe) | Run it |

**Updates:** from version 0.3.0, LahLah Drama updates itself. A new version is put in place when you quit, or straight away with **Restart to update**. Your version is at the bottom left of the window and in **Settings**. **Settings** also has the theme: Light (the start), Dark or System. Older versions do not have this, so install the newest one once from the links above.

**iPhone and iPad:** a companion app is in `ios/` (build it with Xcode; version 1.0 is not on the App Store yet). On it you plan and write a series, check it against the course rules, and copy each prompt into a video tool. It has no AI writer, draws no pictures and films nothing: those stay in the Mac and Windows app. To move a series to the computer, share it as a file from the phone and use **Import series** in the Studio; the words come across, not pictures. There is no Android version.

The installers are not signed yet, so your computer asks once:

- **Mac** (macOS 13 or newer): open the app, close the warning, then go to **System Settings > Privacy & Security** and press **Open Anyway**.
- **Windows**: if *"Windows protected your PC"* appears, press **More info**, then **Run anyway**.

Your series are kept in a folder called `LahLah Drama` in your home folder. The app works on its own with practice drafts and placeholder clips. For real writing and pictures, install [Claude Code](https://claude.com/claude-code) or [Codex](https://openai.com/codex/) and sign in.

## Three stages

**LahLah Drama → a video site (Meta Muse, Higgsfield, Kling, ChatGPT and others) → LahLah Video → YouTube, TikTok or Instagram.** The left panel follows the same order, and **Studio** above it shows the whole series as one canvas you can edit.

![Studio: the story, the people and the places as boxes, one card per episode, then the check before filming, filming, the clip check and LahLah Video](screenshot-studio.png)

### Studio: build the series on a canvas

Every part of the series is a box: the story, each person, each place, each episode, then the stages that follow. The series is saved as you work.

| You want to | Do this |
|---|---|
| Move a box | Drag it. **Tidy up** puts every box back in order. Your layout is kept with the series |
| Edit a box | Click it. Its details open on the right and save when you leave a field |
| Put a person or a place in an episode | Drag from the dot on the person or place and drop on the episode. A dashed line means you planned it; a solid line means it is already in the shots |
| Take them out again | Click the dashed line, then **Remove** |
| Add an episode, a person or a place | The buttons above the canvas |
| Reorder episodes | Drag from the dot on an episode and drop on the episode it should follow. Only episodes that are still just planned can move |
| Write a step | Click an episode, then **Write** beside Outline, Script, Shots, Storyboard or Prompts, or **Write every missing step** |
| Edit a shot | Click an episode and open the shot in the list: how close, who, where, what happens, seconds |
| Zoom | −, + and **Fit**, or hold Ctrl (⌘ on a Mac) and scroll |
| Build a character set | Click a person. **Draw the sheet**, **Plan extra views**, or click a tile to use your own picture. You can also drop a picture on the person's box |
| Build a location set | The same on a place: **Draw the place**, **Plan other sides**, or drop a picture on its box |
| See the scene set and storyboard | Click an episode. Its shots are grouped into scenes by place, one frame per shot. **Draw the missing frames**, or drop your own picture on a frame |
| Film an episode | Click **Film the shots** on the canvas. Pick the episode and the video platform, then **Film**. You see what the run makes and costs before anything is made. Or download the film pack and film by hand |
| Edit in LahLah Video | Click **LahLah Video** on the canvas, then **Send**. If it already has a project open, you are asked before it is replaced |
| Keep a copy, or move the series to another computer | **Export series** saves one file, `<title>.lahlahdrama.zip`, in Downloads: words, pictures, clips and your layout |
| Open a series file | **Import series**, or drop the file on the canvas. It always becomes a new series, so nothing you have is overwritten. A series file from the iPhone and iPad app opens too, words only |

The writer is told who and where you planned for each episode.

#### The check before filming

The canvas follows the idea in *DramaFlow* ([arXiv 2612.00084](https://arxiv.org/abs/2612.00084)): write the state of the production down, and stop a risky shot before it is generated, not after. The **Check before filming** box looks at every shot you are about to film and sorts it into **Ready to film**, **Fix first** or **Make another way**. It checks for:

- a person or a place with no picture yet, or a prompt that lost a person's fixed words;
- a change of look earlier in the series that the prompt does not mention;
- two people in one shot, or more than one action in one shot;
- a shot too long for one clip, or more spoken words than fit;
- two shots in a row of the same person at the same size;
- words on screen, which video tools cannot spell;
- a clip you turned down last time, with the reason you gave.

**Check each clip** counts the clips you kept and turned down, and lists what went wrong before. These are fixed rules worked out from your files. No AI model judges the shots or the clips, and the paper's own system (trained models, automatic repair, choosing a generator for you) is not part of this app.

| Stage | Pages | What you leave with |
|---|---|---|
| **Studio** | The canvas | The whole series, planned and edited in one place |
| **1 Pre-Production** | Episodes, Character Set, Location Set, Scripts, Shots, Storyboard, Prompts, Pre-Production check | A prompt for every shot, and the pictures that go with it |
| **2 Production** | Film the shots, Video platforms | One clip per shot, back in the app |
| **3 Post-Production** | Edit and publish | The edit, open in LahLah Video |

### 1 Pre-Production

1. **Episodes** holds the story and characters, and the episode plan.
2. **Character Set** has one picture per person (front, back and face). **Location Set** has one per place, with its lighting. Each shows its full prompt. No image tool? Press **Copy prompt**, make the picture anywhere, then press **Add a picture**. Extra views are optional: the same person or the same empty place from other sides, each with its own prompt. **Make every missing picture** writes the prompts that are missing, then draws the main pictures first and the extra views after them. You see the cost and confirm before each batch.

   ![Location Set: one empty place, its lighting, and the prompt behind the picture](screenshot-location.png)

3. **Scripts**, **Shots** and **Storyboard** cover each episode.
4. **Prompts** has one card per shot, in shot order: the whole prompt, the pictures to attach as Image 1 and Image 2, the length and the name to save the clip under. **Copy prompt** copies exactly what you see. A shot you do not film gets a prompt for a still picture and the exact words to type over it. An end card needs no picture, only its words. The ZIPs and the PDF carry the same words.

   ![Prompts: a shot you do not film has a prompt for a still picture, and the words to type over it](screenshot-still.png)

5. **Pre-Production check** shows on one screen what is ready and what is missing, with a link to fix each part. **Download the Pre-Production Pack (PDF)** puts the story, script, shot list, both picture sets and every prompt in one file.

![Pre-Production check: six parts, each marked Pass or Not yet](screenshot-check.png)

### 2 Production

1. Open **Film the shots** and choose a site: Meta Muse, Higgsfield, ChatGPT, Kling, OpenArt, Akool, HeyGen, Runway, Luma, Pika, Hailuo, Google Flow, PixVerse, Vidu or Dreamina. You need only one. Every site gets the same prompts and pictures.
2. Press **Download everything for Muse** (the button names your tool). The ZIP goes to your Downloads folder with the prompts, the character set, the location set and the storyboard. `stills-epNN.txt` has the shots you do not film, and `picture-set-prompts.txt` the prompt behind each picture. Unzip it and open `START-HERE.txt`.
3. For each shot, attach the pictures in order, Image 1 first, then paste the prompt.
4. Save each clip under the name beside its prompt (`ep01-shot-02.mp4`), then add them all at once with **Choose clips**. A clip with another name asks you which shot it is.

![Film the shots: choose the tool, download everything, add the finished clips](screenshot-film.png)

**ChatGPT** gets the whole project in one ZIP, and a message to paste with it. It can make clips only if your account has a video app connected. If not, it checks the story and improves the prompts, and you film them in Muse or Higgsfield.

Filming by hand works on every site, because this app cannot sign in to them for you. The ZIPs were checked as files; they have not been run through an account on any of these sites. Each site limits or charges for clips, so try one first.

#### Film from this app, with your own key

**Video platforms** lists the sites that can be reached with an API key: Kling, HeyGen, OpenArt, Runway, Luma, Hailuo (MiniMax), Google Gemini, fal.ai, Vidu, PixVerse and Seedance on BytePlus. Paste your key, type what one second of video costs on your plan, and press **Use for this series**. The app then sends each prompt with its character picture and brings the clip back.

- **None of these eleven has been run with a real key.** Each was written from the site's own API pages on 1 Jan 2027 and tested against a stand-in server. Film **one** shot first.
- The app cannot read a site's prices, so it works out the cost from the figure you type. With no figure, nothing is sent.
- Keys are kept in `~/.config/lahlah-drama/keys.env` (on Windows `%APPDATA%\lahlah-drama\keys.env`), readable only by you, outside every series folder. The app never shows a saved key again.
- **Akool** and **Pika** are by hand only: their APIs take pictures from a public web address, and this app keeps your pictures on your computer. **Sora** is not listed: OpenAI closed its video API in September 2026.

### 3 Post-Production

1. Open **Edit and publish** and press **Open episode 1 in LahLah Video**, or choose **Whole series** for one timeline. Captions and typed cards are in place. A shot with no clip yet shows its storyboard frame. If LahLah Video holds unsaved work, you are asked before it is replaced.
2. Does it not open? In LahLah Video, switch on **Settings > API > Allow API control**. Or press **Build editor folder**, then choose **File > Open edit…** in LahLah Video and pick `lahlah-edit.json`.
3. Cut, add sound, check and export in LahLah Video, then **publish** from its share menu with each platform's AI label on.

## What you can do

- **Start from a genre.** Thirty genres, each with three ready scenarios, in **Generate series** and **New project**: hidden identity, revenge, contract marriage, time loop, legal, medical, horror, martial arts, sports and more.
- **Generate a series from one idea.** Press **Generate series**, type a rough storyline and choose how many episodes. The app writes the characters, episodes, scenes, scripts, shots, storyboard and prompts, then makes the video. You can stop and resume it.
- **Make other videos too.** Press **New project** and answer **What are you making?** Micro drama series (the default), Advert, Explainer or training video, Short film, or Social video. The other four start with their own length and shape, and drop the rules that only fit a series.
- **Ask Claude Code or Codex** in the left panel to change anything in the series. Undo takes the last change back.
- **Choose the shape.** Vertical 9:16 is the default. Landscape 16:9, square 1:1 and portrait 4:5 are there when you make a series, and under **Story and characters** later. Prompts, frames, clips and the edit all follow it.
- **Keep one face per person.** Each character has one sheet: front, back and face, side by side on plain grey, next to the name and the look.
- **Film from inside the app** if you have Higgsfield credits: by its CLI or its MCP server, with the cost shown first.

![Generate a series: a rough storyline, the number of episodes, the writer, the shape and the video tool](screenshot-generate.png)

## Build the Mac app yourself

You need [Rust](https://rustup.rs) and [Bun](https://bun.sh) as well as Node.js.

```bash
npm install
npm run desktop:build
```

The app is written to `src-tauri/target/release/bundle/macos/LahLah Drama.app`. Drag it to Applications. It keeps your series in `~/LahLah Drama`, and it picks Claude Code or Codex as the writer when it finds them. It is not notarised, so it is for the Mac it was built on.

## Build the iPhone and iPad app yourself

You need Xcode, [XcodeGen](https://github.com/yonaskolb/XcodeGen), Node and Bun.

```bash
npm install
cd ios && xcodegen generate     # also builds the story rules and the sample into ios/LahLahDrama/Story
open LahLahDrama.xcodeproj      # pick your iPhone or iPad and press Run
```

The app runs the same rules, drafts and prompts as the desktop app: `shared/phone.ts` is bundled into one script and run on the device.

## Run it in the browser

You need [Node.js 20 or newer](https://nodejs.org). Nothing else is required. On Windows, use the installer above: running from source is untested there.

```bash
git clone https://github.com/alfredang/LahLahDrama.git
cd LahLahDrama
npm install
npm start
```

Open <http://localhost:4747>. The series live in `workspace/` beside `package.json` (set `LAHLAH_DRAMA_HOME` to keep them elsewhere).

| Command | What it does |
|---|---|
| `npm start` | Runs the app on `http://localhost:4747` (set `PORT` to change it). |
| `npm test` | 118 tests: the validation rules, prompts, still-picture prompts, both picture sets, continuity, CSV formats, the mock pipeline, project kinds, added pictures, the ZIP packs, the PDF and the LahLah Video hand-off. |
| `npm run demo` | Runs the whole mock pipeline for Episode 1 of the sample in the terminal. `npm run demo 2` does Episode 2. |
| `npm run build` then `npm run serve` | Builds the browser app once and serves it without the live-reload layer. |
| `npm run typecheck` | TypeScript check. |

Optional: [ffmpeg](https://ffmpeg.org) on your PATH. With it, mock clips and `rough-cut.mp4` are real MP4 files. Without it, mock clips are still images and there is no rough cut; everything else works.

## The pipeline

One series, many episodes. Every step is checked against the course rules as you type.

| Step | What you get | The rules it checks |
|---|---|---|
| **Story and characters** | The story in one sentence, characters (what they want, what stops them, their weakness, their look), places with a background picture, episode settings | 35 words at most for the story, three characters, one of four shapes with the matching resolution, 45 to 180 seconds, 5 to 100 episodes |
| **Episode plan** | One row per episode: title, first image, surprise, ending, tension 1 to 5, question left open | Tension never drops. No repeated ending. No fake-out (dream, prank, joke). Every episode ends on a question. The last episode answers the series question |
| **Outline** | The episode in five timed parts | First striking image by second 3, no gaps, the surprise in the first half |
| **Script** | Timed lines: voice-over, dialogue, sound effects, end card | 90 spoken words per 60 seconds, 12 words a line |
| **Shots** | The shot list, and how each shot is made: film with AI, suggest it, or make it in the editor | One character and one action per shot, 10 seconds at most, words on screen always made in the editor |
| **Prompts** | A five-part prompt for each shot filmed with AI: SHOT TYPE / SUBJECT / ACTION / LIGHTING / STYLE, plus REFERENCES, AUDIO and AVOID. A shot you do not film gets a still-picture prompt, worked out from the shot list each time and not kept in `prompts.json` | The character's fixed look words go in word for word, and the character and place pictures are attached, every time |
| **Check the clips** | Character and place pictures, clips, voice lines, and a list of results | You see the cost and confirm first. Every result is checked against the script. One change per version. One accepted version per shot. An AI label note |
| **Edit list** | The order of the shots and a folder for your video editor | Every cut has a reason, one matching fix noted (hair, clothes, props), captions kept in the clear area, an MP4 in the shape of the series |

### Course words

The app uses plain labels. The course, and the files the course checks, use the film industry's words:

| In the app | In the course |
|---|---|
| Story and characters | Series bible (`series-bible.csv`) |
| The story in one sentence | Logline |
| Episode plan | Season arc |
| First image, surprise, ending | Hook, turn, cliffhanger |
| Tension | Stakes |
| Outline | Beat sheet (`beat-sheet.csv`) |
| Film with AI, suggest it, make in the editor | Coverage = generate, imply, editor |
| Fixed look words | Identity words |
| Background picture | Backplate |
| Results | Prompt Log (`prompt-log.csv`) |
| Edit list | Edit decision list (`edit-decision-list.csv`) |

### Keeping a long series consistent

Episode 37 must not contradict episode 3. The Episode plan keeps notes in `continuity.json`:

- **What happened**: one or two lines per episode.
- **Facts**: "The shophouse is sold in 30 days", with the episode that establishes it and the episode that ends it.
- **Open questions**: each episode's question, and where it is answered.
- **Where each character stands**: what they know, what they hold, how they feel about the others, after which episode.

Every writing step for episode N is sent this "story so far" for episodes 1 to N-1 (recent episodes in full, older ones squeezed), together with each character's fixed look words. Open **Story so far** on any episode to read exactly what the writer receives.

### The editor folder

`workspace/<series>/episodes/epNN/export/` holds:

- `clips/shot-01.mp4 ...` the accepted version of every generated shot; `still-*` and `card-*` hold the place of shots you make in the editor
- `audio/voice-*.wav` the voice lines
- `lahlah-edit.json` the hand-off file LahLah Video opens (**File > Open edit...**, schema `lahlah-edit/1`)
- `edit-decision-list.csv`, `shot-list.csv`, `beat-sheet.csv`, `script.txt`, `prompt-log.csv` in the course's formats
- `captions.srt` to import into CapCut
- `rough-cut.mp4` clips in order, with grey cards where the editor still has work (needs ffmpeg)
- `README.txt` what to build in the editor, and the caption, sound and export settings
- `AI-DISCLOSURE.txt` in **every** pack: what was AI-generated, and the labels to switch on per platform

## Your files

Plain JSON, CSV and text. Open them in any editor or spreadsheet.

```
workspace/
  settings.json                 paid-generation switch and caps (no keys)
  the-kueh-heiress/
    series.json                 the story, characters and places
    season.json                 the episode plan, one row per episode
    continuity.json             story so far, facts, open questions, character states
    series-bible.csv            the same in the course's CSV layout (rewritten on every save)
    format-sheet.csv
    refs/                       character and place pictures
    episodes/ep01/
      beat-sheet.csv  script.txt  shot-list.csv  prompts.json
      prompt-log.csv  edit-decision-list.csv
      assets/                   every generated version: shot-01-v1.mp4, shot-01-v2.mp4, voice-*.wav
      export/                   the editor folder
```

**Course CSVs go both ways.** Import a learner's `series-bible.csv`, `beat-sheet.csv`, `shot-list.csv` or `script.txt` with the Import buttons; export any of them with the Export buttons. The files this app writes pass the course's own lab checkers (`format_check.py`, `arc_check.py`, `shot_check.py`, `prompt_log_check.py`, `edit_check.py`); that was run on 20 Nov 2026 against Episode 1 of the sample.

## AI tools

Choose the tool for each step in **AI tools and spending limits**. Nothing is required: the practice tools are the default and run every step with no key and no credits.

| Step | Tool | How it connects | State on 24 Dec 2026 |
|---|---|---|---|
| Writing | **Practice writer** | Sample drafts built from your story. No AI | **Tested end to end** |
| Writing | **Claude Code** | `claude -p --output-format json --tools "" --strict-mcp-config --setting-sources "" --no-session-persistence --system-prompt ...`, brief on stdin | **Run live**: wrote a two-episode series in 2 minutes |
| Writing | **OpenAI Codex CLI** | `codex exec --skip-git-repo-check --ephemeral --sandbox read-only -o <file> -`, brief on stdin | **Run live** on one step: an outline |
| Writing | **Claude API** | Official `@anthropic-ai/sdk`, model `claude-opus-5-5`, needs `ANTHROPIC_API_KEY` | Written to the current SDK reference. **No live call made** |
| Writing | **OpenAI API** | `POST /v1/responses`, needs `OPENAI_API_KEY` and `OPENAI_MODEL` | **Unverified**: no model id checked, no live call made |
| Image, video, voice | **Practice pictures and clips** | SVG stills, ffmpeg clips with the shot number and safe-zone bands, WAV tones | **Tested end to end** |
| Image | **Codex** | The image tool built into `codex exec`. About a minute a picture, on your ChatGPT plan | **Run live**: every picture in The Last Cup |
| Video | **Higgsfield MCP** | Claude Code calls `https://mcp.higgsfield.ai/mcp`. Connect it once in **AI tools and spending limits**. Quotes come from the Higgsfield CLI | **Run live** on the four filmed shots of The Kueh Heiress, Episode 1: 4 to 10 seconds at 480p, about 90 seconds each to make, 87 credits as quoted |
| Video | **Kling, HeyGen, OpenArt, Runway, Luma, Hailuo, Gemini, fal.ai, Vidu, PixVerse, Seedance on BytePlus** | Each site's own API, with your key from **Video platforms** | **Unverified**: written from the API pages read on 1 Jan 2027 and tested with a stand-in server. No real job run |
| Video | **Any of fifteen sites, by hand** | The ZIP, or **Copy prompt** on a card, then add the finished clips | The app cannot see their cost or limits |
| Video | **Seedance 2.5 on Higgsfield** | Higgsfield CLI: `higgsfield generate create seedance_2_5 --prompt ... --aspect_ratio 9:16 --duration N --resolution 720p --mode omni_reference --image-references <sheet> <backplate> --wait --json` | Model id, params and cost quotes **checked** with read-only commands. **No job run**: see below |
| Image | **Higgsfield image** | Higgsfield CLI, `gpt_image_2_6` by default | Model id and cost quote checked. **No job run** |
| Voice | **Higgsfield voice** | Higgsfield CLI, `text2speech_v2`; needs a voice id per character from `higgsfield voices list` | **Unverified**: not run |

### What "checked" means for Higgsfield and Seedance 2.5

These were run with Higgsfield CLI 1.2.2, and none of them creates a job or spends a credit:

- `higgsfield model list --video` lists `seedance_2_5` (Seedance 2.5); `--image` lists `gpt_image_2_6`; `--audio` lists `text2speech_v2`.
- `higgsfield model get seedance_2_5` gives the params used here: `aspect_ratio` (9:16 allowed), `duration` (whole seconds), `resolution` (480p, 720p, 1080p, 4k), `mode` (`t2v` takes no references; `omni_reference` needs at least one), `image_references`.
- `higgsfield generate cost seedance_2_5 --prompt ... --duration 5 --aspect_ratio 9:16 --resolution 720p --json` answered `{"credits": 35}`. 4 s quoted 28, 10 s quoted 70, 480p at 5 s quoted 15. A duration of 3 is refused: the minimum is 4 seconds, so a 3-second hook is generated at 4 and trimmed in the edit.

**Not verified:** `generate create` in the CLI. The paid shots went through the Higgsfield MCP instead, so the shape of its `--wait --json` reply is unknown. The adapter looks for any media link in whatever JSON comes back, and tells you to download the clip by hand if it finds none. Treat the first real batch as a test: generate **one** shot.

Higgsfield needs PNG, JPG or WebP references. The mock character sheets are SVG and are skipped by Higgsfield, so make real sheets with Higgsfield image before you generate video with it.

### Setting up a real tool

- **Claude Code or Codex**: install it and sign in as usual. LahLah Drama finds it on your PATH and holds no key.
- **Higgsfield and Seedance 2.5**: install the Higgsfield CLI, run `higgsfield auth login`, then switch on **Allow paid tools** in the app.
- **Video site keys**: paste them under **Video platforms**. They can also go in `.env`.
- **Other API keys**: copy `.env.example` to `.env` and fill in only what you use. `.env` is git-ignored.

This is the same route LahLah Video uses: Higgsfield is reached with the learner's own sign-in, never a key held by the app, and clips move between the tools through the `lahlah-edit/1` hand-off file.

## Safeguards

- **Keys** are read from your environment, the git-ignored `.env`, or the keys file that **Video platforms** writes outside your series folder. They are never written into a series folder, never sent to the browser, and scrubbed from log lines.
- **Paid tools are off by default.** While they are off, a paid image, video or voice tool is not contacted at all, not even for a quote.
- **You see the cost before every batch**, job by job, and confirm it. If the batch changes after you looked, it will not run.
- **Caps per run**: 12 jobs and 100 credits by default. Change them in the app, or with `LAHLAH_MAX_JOBS_PER_RUN` and `LAHLAH_MAX_CREDITS_PER_RUN`.
- **A paid batch with no quote does not run.**
- **AI disclosure** goes into every ZIP, every editor folder and every list of results.
- **Fictional people and brands only**: the reminder sits on the character form. No real person, brand, logo or cloned voice.
- **Local only**: the server listens on `127.0.0.1` and refuses requests from other sites.

## What does not work yet

- The Pre-Production Pack's font has Latin letters and Chinese. Other scripts show as a question mark, and the app says so.
- A prompt can take two pictures: the person, then the place. A prop has no picture of its own; describe it in the shot, or show it in the place picture.
- Only four paid shots have been made, one at a time through the Higgsfield MCP at 480p. 720p and a whole batch in one run are untried. The two APIs and the Higgsfield CLI adapters are built but untested on a live job.
- The eleven key-connected video sites have never been run with a real key. Expect the first shot on each to need a fix.
- The practice writer writes sample text, not a story. Its episode rows are marked `DRAFT:` and are there to be rewritten.
- There is no in-app video editor. The rough cut is a preview; finish in LahLah Video or CapCut.
- A clip that is shorter than its shot leaves the captions after it early. Each prompt asks for its length; check the clip you get.
- Voice lines are one file per speaker per episode, not one per line.
- Windows: each release is installed and started on a clean Windows machine before it is published. Writing with Claude Code or Codex, and the hand-off to LahLah Video, have not been tried on Windows.

## Layout

```
shared/     pure logic used by the server, the browser and the tests
  types.ts        the data model
  rules.ts        the course's checker rules, for any series length
  draft.ts        briefs for the writing agents, and the deterministic drafts
  prompt.ts       the five-part prompt builder and the one-change rule
  continuity.ts   story so far, facts, open questions, character states
  frame.ts        the four picture shapes
  kinds.ts        micro drama, advert, explainer, short film, social video
  tools.ts        Meta Muse, Higgsfield and ChatGPT: names and what to do in each
  readiness.ts    the Pre-Production check
  scenes.ts       scenes, spoken lines and on-screen text, read from the shot list
  clipName.ts     ep01-shot-02.mp4, both ways
  courseCsv.ts    the course's CSV and script formats, both ways
server/     the local server (Node, no framework)
  autopilot.ts  agent.ts  studio.ts   the series generator, the AI panel, storyboard, character sets and location sets
  main.ts  api.ts  workspace.ts  pipeline.ts  exportPack.ts  env.ts  run.ts  cli.ts
  sample.ts  sampleInterview.ts       the two sample series (pictures in public/samples/)
  filmPack.ts  assetPack.ts  pack.ts  the Muse and Higgsfield ZIPs, the everything ZIP, and the ZIP writer
  prePack.ts  pdf.ts                  the Pre-Production Pack, and the small PDF writer behind it
  lahlahVideo.ts                      opens an edit in LahLah Video on this computer
  providers/      one interface, one file per provider
src/        the browser app (React + Vite)
src-tauri/  the desktop shell (Tauri): starts the server and shows it in a window
tests/      vitest
```

To add a provider, write one file in `server/providers/` that implements `WritingProvider` or `MediaProvider`, and add it to `registry.ts`.

## Credit and licence

**Inspired by [DramaClaw](https://github.com/dramaclaw/dramaclaw)**, a self-hostable production line for AI drama (Python and FastAPI back end, React canvas front end, Docker). LahLah Drama borrows its workflow ideas: a series pipeline in separate, resumable stages (ingest, plan, produce, deliver), an asset library that gives characters and places one stable identity across episodes, and providers you can swap.

DramaClaw is published under the **Elastic License 2.0** (`LICENSES/Elastic-2.0.txt` in its repository, read on 20 Nov 2026 at commit `f0d0b66`). That licence allows use and modification with conditions, and its README asks for a "Powered by DramaClaw" mark on products built from its code. **No DramaClaw code, prompt, schema or asset is used here.** LahLah Drama is original code, written from the course material, and none of DramaClaw's code was run. DramaClaw and its marks belong to their owners; this project is not affiliated with it.

LahLah Drama is MIT licensed (see `LICENSE`). Built by Dr Alfred Ang and Tertiary Infotech Academy. Higgsfield, Seedance, Claude, Codex, CapCut, TikTok and YouTube are trademarks of their owners.
