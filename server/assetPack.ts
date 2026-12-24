// Download everything: one ZIP in the Downloads folder with the whole series, at whatever stage it is.
// It holds every picture, clip and voice line, the series files, and one plain-text brief that ChatGPT
// or Meta Muse can read from top to bottom. The Muse pack (musePack.ts) is the smaller sibling: only
// what is needed to film the chosen episodes.
import fs from "node:fs";
import path from "node:path";
import { scriptToText } from "../shared/courseCsv";
import { shapeOf } from "../shared/frame";
import { MIN_CLIP_SEC, videoMessage } from "../shared/prompt";
import { fmtTime } from "../shared/rules";
import { onScreenText, scenesOf, spokenIn } from "../shared/scenes";
import type { Episode, Series } from "../shared/types";
import { epDir } from "../shared/types";
import { disclosureText } from "./exportPack";
import { clipName, downloads } from "./musePack";
import { type ZipEntry, zip } from "./pack";
import * as W from "./workspace";

/** The ZIP is built in memory, and its plain format stops at 4 GB. */
const MAX_BYTES = 2_000_000_000;
const MEDIA = /\.(png|jpe?g|webp|mp4|mov|webm|wav|mp3|m4a)$/i;
const isPicture = (f: string) => /\.(png|jpe?g|webp)$/i.test(f);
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
  const { brief, clips } = briefText(series, eps, have);
  const entries: ZipEntry[] = [
    text("START-HERE.txt", startHere(series, clips)),
    text("BRIEF.md", brief),
    text("AI-DISCLOSURE.txt", eps.filter((e) => e.shots.length).map((e) => disclosureText(series, e.n, [...new Set(e.log.map((r) => r.tool).filter((t) => t && !isMock(t)))])).join("\n\n") || disclosureText(series, 1, [])),
    ...keep.map((f) => ({ name: f, data: fs.readFileSync(path.join(root, f)) })),
  ];

  const undrawn = [...series.characters.filter((c) => !have.has(c.reference_image)).map((c) => c.name), ...series.locations.filter((l) => !have.has(l.backplate)).map((l) => l.name)].filter(Boolean);
  if (undrawn.length) notes.push(`No picture yet for ${undrawn.join(", ")}. Draw them under Character Sets first, so faces and places stay the same.`);
  const unwritten = eps.filter((e) => !e.prompts.length).map((e) => e.n);
  if (unwritten.length) notes.push(`No prompts yet for episode ${unwritten.join(", ")}.`);

  const base = `${id}-everything`;
  const dir = downloads();
  fs.mkdirSync(dir, { recursive: true });
  let file = path.join(dir, `${base}.zip`);
  for (let i = 2; fs.existsSync(file); i++) file = path.join(dir, `${base} (${i}).zip`);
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
    `${series.genre || "Drama"}. ${shape.label}, ${series.format.resolution}. ${eps.length} episodes of about ${series.format.episode_length_sec} seconds.\n${series.fictional_note}`,
    `**Logline.** ${series.logline.text}\n\n**Series question.** ${series.series_question}`,
    `**Style.** ${series.style.look}\n\n**Avoid.** ${series.style.avoid}`,
    "## Characters",
    ...series.characters.map((c) => {
      const pictures = [c.reference_image, ...(c.reference_set ?? []).map((v) => v.image)].map(pic).filter(Boolean);
      return `### ${c.name} (${c.role})\n- Look: ${c.look}\n- Never changes: ${c.identity.join(", ")}\n- Wants: ${c.want}\n- In the way: ${c.obstacle}\n- Flaw: ${c.flaw}\n- Voice: ${c.voice.direction}\n- Pictures: ${pictures.join(", ") || "none drawn yet"}`;
    }),
    "## Places",
    ...series.locations.map((l) => `### ${l.name}\n${l.description}\n- Light: ${l.lighting}\n- Picture: ${pic(l.backplate) || "none drawn yet"}`),
  ];
  for (const ep of eps) {
    const a = ep.arc;
    out.push(`## Episode ${ep.n}: ${a?.title ?? ""}`, `- Hook: ${a?.hook ?? ""}\n- Turn: ${a?.turn ?? ""}\n- Cliffhanger: ${a?.cliffhanger ?? ""}\n- Open question: ${a?.open_question ?? ""}`);
    if (ep.script) out.push(`### Script\n\`\`\`\n${scriptToText(ep.script).trim()}\n\`\`\``);
    for (const sc of scenesOf(ep.shots, series.locations)) {
      out.push(`### Scene ${sc.scene}: ${sc.location?.name ?? "no place set"}`);
      for (const s of sc.shots) {
        const panel = ep.storyboard.find((p) => p.shot === s.shot);
        const prompt = s.coverage === "generate" ? ep.prompts.find((p) => p.shot === s.shot) : undefined;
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
        if (prompt) {
          clips++;
          const frame = pic(panel?.image);
          const sheet = pic(series.characters.find((c) => c.id === prompt.character)?.reference_image);
          const place = pic(series.locations.find((l) => l.id === prompt.location_id)?.backplate);
          lines.push(
            `- Save the clip as: ${clipName(ep.n, s.shot)}.mp4 (${Math.max(MIN_CLIP_SEC, prompt.duration_sec)} seconds, ${shape.id})`,
            `- Attach: ${[frame, sheet, place].filter(Boolean).join(", ") || "nothing drawn yet"}`,
            `\nPrompt:\n\`\`\`\n${videoMessage(series, prompt, s, ep.script, { frame: !!frame, sheet: !!sheet, place: !!place })}\n\`\`\``,
          );
        } else lines.push(`- No clip needed: ${s.coverage === "editor" ? "built in the edit" : "implied by the shots around it"}`);
        out.push(lines.filter(Boolean).join("\n"));
      }
    }
  }
  return { brief: `${out.join("\n\n")}\n`, clips };
}

const startHere = (series: Series, clips: number) => `${series.title}: the whole series. ${clips} clips to film.

WHAT IS IN HERE
BRIEF.md      the whole series in one document: characters, places, episodes, scripts, scenes, shots, prompts
refs/         character sheets, extra views and places
episodes/     every episode: its CSV files, script, prompts, storyboard pictures, and every clip and voice line made so far
series.json, season.json, continuity.json    the same information for a program to read
AI-DISCLOSURE.txt    read this before you publish

USE IT WITH CHATGPT (GPT-6.3 Astra)
1. Start a new chat and attach this ZIP. If ChatGPT will not open it, unzip it and attach BRIEF.md and the pictures in refs/.
2. Paste:

   Read BRIEF.md first, then look at the pictures it names. You are the director and editor of this
   vertical micro drama. Work on episode 1 only. Keep every face, hairstyle, outfit and place exactly as
   in the pictures, and use the script word for word.
   If you can make video clips here, make the shots that have a prompt, one at a time, and give each file
   the name in the brief. If you cannot, say so, then check the shots and prompts for continuity
   mistakes and give me the corrected prompts, one block per shot, ready to paste into a video tool.

   ChatGPT reads and directs well. Whether it can film depends on your plan and the video apps you have
   connected to it.

USE IT WITH META MUSE
1. Unzip this file. Muse works from pictures and text, so attach those and not the ZIP.
2. For each shot in BRIEF.md: attach the pictures it names, choose the shape, paste the prompt, make the clip.
   To save time, use Export > Make the video > Save the Muse ZIP in Lahlah Drama: it holds only what an episode needs.

BRING THE CLIPS BACK
Save each clip under the name in the brief, for example ep01-shot-02.mp4. In Lahlah Drama open the shot
under Prompts and press Add the finished clip, or add many at once with Export > Add the finished clips.

Try one clip first, before you spend a day's allowance on a whole episode.
`;
