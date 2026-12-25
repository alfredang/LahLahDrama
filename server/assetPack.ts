// Download everything: one ZIP in the Downloads folder with the whole series, at whatever stage it is.
// It holds every picture, clip and voice line, the series files, and one plain-text brief that ChatGPT
// or Meta Muse can read from top to bottom. The film pack (filmPack.ts) is the smaller sibling: only
// what is needed to film the chosen episodes.
import fs from "node:fs";
import path from "node:path";
import { scriptToText } from "../shared/courseCsv";
import { shapeOf } from "../shared/frame";
import { kindOf, Unit } from "../shared/kinds";
import { PICTURE_FOLDER, chatgptMessage, filmShots, isPicture, pictureName, promptsText, stillShots, stillsText } from "../shared/prompt";
import { fmtTime } from "../shared/rules";
import { onScreenText, scenesOf, spokenIn } from "../shared/scenes";
import { picturesText } from "../shared/studio";
import type { Episode, Series } from "../shared/types";
import { epDir } from "../shared/types";
import { disclosureText } from "./exportPack";
import { freeFile, onDisk, pictureSets } from "./filmPack";
import { type ZipEntry, zip } from "./pack";
import * as W from "./workspace";

/** The ZIP is built in memory, and its plain format stops at 4 GB. */
const MAX_BYTES = 2_000_000_000;
const MEDIA = /\.(png|jpe?g|webp|mp4|mov|webm|wav|mp3|m4a)$/i;
const isMock = (tool: string) => /mock/i.test(tool);

/** Working files that mean nothing outside this app, and copies the export step makes of other files. */
const skip = (rel: string) => rel.split("/").some((p) => p.startsWith(".")) || rel === "autopilot.json" || (/\/export\//.test(rel) && !/\/export\/(rough-cut\.mp4|captions\.srt)$/.test(rel));

function walk(dir: string, rel = ""): string[] {
  return fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap((d) => {
    const next = rel ? `${rel}/${d.name}` : d.name;
    return d.isDirectory() ? walk(dir, next) : d.isFile() ? [next] : [];
  });
}

export function assetPack(id: string): { file: string; files: number; bytes: number; notes: string[] } {
  const series = W.loadSeries(id);
  const season = W.loadSeason(id);
  const root = W.seriesDir(id);
  const eps = season.episodes.map((e) => W.loadEpisode(id, e.n));
  const notes: string[] = [];

  // Placeholders would be copied as if they were the real look, so they stay out.
  const mocks = new Set(eps.flatMap((ep) => ep.log.filter((r) => r.asset && isMock(r.tool)).map((r) => `episodes/${epDir(ep.n)}/${r.asset}`)));
  const all = walk(root).filter((f) => !skip(f));
  const keep = all.filter((f) => !/\.svg$/i.test(f) && !mocks.has(f));
  if (keep.length < all.length) notes.push(`${all.length - keep.length} placeholder files were left out.`);
  const size = keep.reduce((n, f) => n + fs.statSync(path.join(root, f)).size, 0);
  if (size > MAX_BYTES) throw new Error(`This series is ${(size / 1e9).toFixed(1)} GB, too large for one ZIP. Its files are in ${root}.`);
  const have = new Set(keep);

  const text = (name: string, body: string): ZipEntry => ({ name, data: Buffer.from(body, "utf8") });
  const sets = pictureSets(series, false);
  const { brief, clips } = briefText(series, eps, have);
  const entries: ZipEntry[] = [
    text("START-HERE.txt", startHere(series, clips)),
    text("BRIEF.md", brief),
    text("AI-DISCLOSURE.txt", eps.filter((e) => e.shots.length).map((e) => disclosureText(series, e.n, [...new Set(e.log.map((r) => r.tool).filter((t) => t && !isMock(t)))])).join("\n\n") || disclosureText(series, 1, [])),
    ...eps.filter((e) => e.prompts.length).map((e) => text(`prompts-${epDir(e.n)}.txt`, promptsText(series, e, onDisk(id), true))),
    ...eps.map((e) => [e, stillsText(series, e, onDisk(id), true)] as const).filter(([, t]) => t).map(([e, t]) => text(`stills-${epDir(e.n)}.txt`, t)),
    text("picture-set-prompts.txt", picturesText(series, onDisk(id))),
    ...sets.entries,
    ...keep.map((f) => ({ name: f, data: fs.readFileSync(path.join(root, f)) })),
  ];

  if (sets.undrawn.length) notes.push(`No picture yet for ${sets.undrawn.join(", ")}. Add one under Character Set or Location Set first, so faces and places stay the same.`);
  const unwritten = eps.filter((e) => !e.prompts.length).map((e) => e.n);
  if (unwritten.length) notes.push(`No prompts yet for episode ${unwritten.join(", ")}.`);

  const base = `${id}-everything`;
  const file = freeFile(base, "zip");
  const data = zip(entries.map((e) => ({ ...e, name: `${base}/${e.name}` })));
  fs.writeFileSync(file, data);
  if (data.length > 512_000_000) notes.push(`The ZIP is ${Math.round(data.length / 1e6)} MB. ChatGPT takes files up to 512 MB: attach BRIEF.md and the pictures instead.`);
  return { file, files: entries.length, bytes: data.length, notes };
}

/** The whole series as one document, with every picture named by its path in the ZIP. */
function briefText(series: Series, eps: Episode[], have: Set<string>): { brief: string; clips: number } {
  const shape = shapeOf(series.format.aspect_ratio);
  const pic = (rel: string | undefined) => (rel && isPicture(rel) && have.has(rel) ? rel : "");
  let clips = 0;
  const out: string[] = [
    `# ${series.title}`,
    `${series.genre || kindOf(series).label}. ${shape.label}, ${series.format.resolution}. ${eps.length} ${kindOf(series).unit}${eps.length === 1 ? "" : "s"} of about ${series.format.episode_length_sec} seconds.\n${series.fictional_note}`,
    `**The story in one sentence.** ${series.logline.text}${series.series_question ? `\n\n**Series question.** ${series.series_question}` : ""}`,
    `**Style.** ${series.style.look}\n\n**Avoid.** ${series.style.avoid}`,
    "## Characters",
    ...series.characters.map((c) => {
      const sheet = pic(c.reference_image);
      const pictures = [sheet && `${PICTURE_FOLDER.person}/${pictureName("person", c.id, sheet)}`, ...(c.reference_set ?? []).map((v) => pic(v.image))].filter(Boolean);
      return `### ${c.name} (${c.role})\n- Look: ${c.look}\n- Never changes: ${c.identity.join(", ")}\n- Wants: ${c.want}\n- In the way: ${c.obstacle}\n- Weakness: ${c.flaw}\n- Voice: ${c.voice.direction}\n- Pictures: ${pictures.join(", ") || "none drawn yet"}`;
    }),
    "## Places",
    ...series.locations.map((l) => `### ${l.name}\n${l.description}\n- Light: ${l.lighting}\n- Picture: ${[pic(l.backplate) && `${PICTURE_FOLDER.place}/${pictureName("place", l.id, l.backplate)}`, ...(l.reference_set ?? []).map((v) => pic(v.image))].filter(Boolean).join(", ") || "none drawn yet"}`),
  ];
  for (const ep of eps) {
    const a = ep.arc;
    out.push(`## ${Unit(series)} ${ep.n}: ${a?.title ?? ""}`, `- First image: ${a?.hook ?? ""}\n- Surprise: ${a?.turn ?? ""}\n- Ending: ${a?.cliffhanger ?? ""}\n- Question left open: ${a?.open_question ?? ""}`);
    if (ep.script) out.push(`### Script\n\`\`\`\n${scriptToText(ep.script).trim()}\n\`\`\``);
    const films = filmShots(series, ep, (rel) => have.has(rel));
    const stills = stillShots(series, ep, (rel) => have.has(rel));
    for (const sc of scenesOf(ep.shots, series.locations)) {
      out.push(`### Scene ${sc.scene}: ${sc.location?.name ?? "no place set"}`);
      for (const s of sc.shots) {
        const panel = ep.storyboard.find((p) => p.shot === s.shot);
        const film = films.find((f) => f.shot === s && f.prompt);
        const rows = ep.log.filter((r) => r.shot === String(s.shot) && r.asset && r.accepted.toLowerCase() !== "no");
        const row = rows.find((r) => r.accepted.toLowerCase() === "yes") ?? rows[rows.length - 1];
        const clip = row ? `episodes/${epDir(ep.n)}/${row.asset}` : "";
        const said = spokenIn(ep.script, s).map((l) => `${l.speaker}: "${l.text}"`).join(" ");
        const words = onScreenText(ep.script, s);
        const lines = [
          `#### Shot ${s.shot}, ${fmtTime(s.start_sec)} to ${fmtTime(s.end_sec)}, ${s.framing}`,
          `${s.subject}. ${s.action}.`.replace(/\.\./g, "."),
          panel && `- Storyboard: ${[panel.composition, panel.camera, panel.mood].filter(Boolean).map((x) => x.trim().replace(/\.$/, "")).join(". ")}`,
          `- Sound: ${s.sound}`,
          said && `- Spoken: ${said}`,
          words && `- Words on screen, added in the edit: ${words}`,
          clip && have.has(clip) && MEDIA.test(clip) && `- Clip already made: ${clip}`,
        ];
        if (film) {
          clips++;
          const drawn = film.attach.filter((x) => x.image);
          lines.push(
            `- Save the clip as: ${film.file} (${film.seconds} seconds, ${shape.id})`,
            drawn.length ? `- Attach: ${drawn.map((x) => `${PICTURE_FOLDER[x.kind]}/${x.file}`).join(", ")}` : "- Attach: nothing drawn yet",
            `\nPrompt:\n\`\`\`\n${film.text}\n\`\`\``,
          );
        } else lines.push(`- No clip needed: ${s.coverage === "editor" ? "built in the edit" : s.coverage === "imply" ? "implied by the shots around it" : "its prompt is not written yet"}`);
        const still = stills.find((x) => x.shot === s);
        if (still) {
          const drawn = still.attach.filter((x) => x.image);
          lines.push(`- ${still.note}`, still.text && drawn.length > 0 && `- Attach: ${drawn.map((x) => `${PICTURE_FOLDER[x.kind]}/${x.file}`).join(", ")}`, still.text && `\nPrompt for a still picture:\n\`\`\`\n${still.text}\n\`\`\``);
        }
        out.push(lines.filter(Boolean).join("\n"));
      }
    }
  }
  return { brief: `${out.join("\n\n")}\n`, clips };
}

const startHere = (series: Series, clips: number) => `${series.title}: the whole project. ${clips} clips to film.

WHAT IS IN HERE
BRIEF.md          everything in one document: characters, places, scripts, scenes, shots, prompts
prompts-epNN.txt  the prompts of one episode, one block per shot, in shot order
stills-epNN.txt   the shots nobody films: a prompt for a still picture, and the words to type
picture-set-prompts.txt    the prompt behind each picture of a person or place, and which are still to make
character-set/    one picture per person: front, back, face
location-set/     one picture per place, with nobody in it
refs/             the same pictures under their working names, and any extra views
episodes/         every episode: its CSV files, script, storyboard pictures, and every clip and voice line made so far
series.json, season.json, continuity.json    the same information for a program to read
AI-DISCLOSURE.txt    read this before you publish

USE IT WITH CHATGPT (GPT-6.3 Astra)
1. Start a new chat and attach this ZIP. If ChatGPT will not open it, unzip it and attach BRIEF.md and the
   pictures in character-set/ and location-set/.
2. Paste:

${chatgptMessage(1, series).replace(/^/gm, "   ")}

   ChatGPT reads and directs well. Whether it can film depends on your plan and the video apps you have
   connected to it.

USE IT WITH META MUSE OR HIGGSFIELD
1. Unzip this file. They work from pictures and text, so attach those and not the ZIP.
2. For each shot in the prompts file: attach the pictures it names in that order, choose the shape and length,
   paste the prompt, make the clip.
   To save time, use 2 Production > Film the shots in LahLah Drama: that ZIP holds only what an episode needs.

BRING THE CLIPS BACK
Save each clip under the name in the brief, for example ep01-shot-02.mp4. In LahLah Drama open
2 Production > Film the shots and press Choose clips, or add one clip at a time under Prompts.

Try one clip first, before you spend a day's allowance on a whole episode.
`;
