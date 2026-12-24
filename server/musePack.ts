// The Meta Muse pack: one ZIP in the Downloads folder with the storyboard, the prompts and every
// picture, so each shot can be filmed in Muse and brought back here by its file name.
// Muse has no public way in for another app, so this hands over files and never signs in to anything.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beatsToCsv, scriptToText, shotsToCsv } from "../shared/courseCsv";
import { toCsv } from "../shared/csv";
import { clipName, readClipName } from "../shared/clipName";
import { shapeOf } from "../shared/frame";
import { MIN_CLIP_SEC, videoMessage } from "../shared/prompt";
import { HOW_WORDS } from "../shared/plain";
import { fmtTime } from "../shared/rules";
import { isCard, onScreenText, scenesOf, spokenIn } from "../shared/scenes";
import type { Episode, Series } from "../shared/types";
import { epDir, pad2 } from "../shared/types";
import { disclosureText } from "./exportPack";
import { type ZipEntry, zip } from "./pack";
import * as W from "./workspace";

/** What an episode still needs before it can be filmed. An empty list means it is ready. */
export function missingFor(ep: Episode): string[] {
  const filmed = ep.shots.filter((s) => s.coverage === "generate");
  return [
    !ep.beats.length && "outline",
    !ep.script && "script",
    !ep.shots.length && "shot list",
    !ep.storyboard.length && "storyboard",
    (!ep.prompts.length || filmed.some((s) => !ep.prompts.some((p) => p.shot === s.shot))) && "prompts",
  ].filter((x): x is string => !!x);
}

export { clipName, readClipName };

export const downloads = () => process.env.LAHLAH_DOWNLOADS || path.join(os.homedir(), "Downloads");
function freeName(dir: string, name: string): string {
  for (let i = 1; ; i++) {
    const file = path.join(dir, `${name}${i > 1 ? ` (${i})` : ""}.zip`);
    if (!fs.existsSync(file)) return file;
  }
}
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function musePack(id: string, episodes: number[]): { file: string; files: number; clips: number; episodes: number[]; notes: string[] } {
  const series = W.loadSeries(id);
  const shape = shapeOf(series.format.aspect_ratio);
  const notes: string[] = [];
  const out: ZipEntry[] = [];
  const text = (name: string, body: string) => out.push({ name, data: Buffer.from(body, "utf8") });
  /** Add a real picture once. Placeholder cards are left out: a video tool would copy them. */
  const picture = (rel: string, name: string): string => {
    if (!rel || !/\.(png|jpe?g|webp)$/i.test(rel)) return "";
    const file = W.inside(id, rel);
    if (!fs.existsSync(file)) return "";
    const full = name + path.extname(rel).toLowerCase();
    if (!out.some((e) => e.name === full)) out.push({ name: full, data: fs.readFileSync(file) });
    return full;
  };

  const ready = episodes.map((n) => W.loadEpisode(id, n)).filter((ep) => {
    const missing = missingFor(ep);
    if (missing.length && episodes.length === 1) throw new Error(`Episode ${ep.n} is not ready for Muse yet. Still to write: ${missing.join(", ")}.`);
    if (missing.length) notes.push(`Episode ${ep.n} was left out: it still needs its ${missing.join(", ")}.`);
    return !missing.length;
  });
  if (!ready.length) throw new Error("No episode is ready for Muse yet. Draft an episode first.");

  const sheets = new Map(series.characters.map((c) => [c.id, picture(c.reference_image, `characters/${c.id}`)]));
  for (const c of series.characters) (c.reference_set ?? []).forEach((v, i) => picture(v.image, `characters/${c.id}-extra-${i + 1}`));
  const places = new Map(series.locations.map((l) => [l.id, picture(l.backplate, `locations/${l.id}`)]));
  const undrawn = [...series.characters.filter((c) => !sheets.get(c.id)).map((c) => c.name), ...series.locations.filter((l) => !places.get(l.id)).map((l) => l.name)];
  if (undrawn.length) notes.push(`No picture yet for ${undrawn.join(", ")}. Draw them under Character Sets so the faces and places stay the same.`);

  let clips = 0;
  const jobs: Record<string, unknown>[] = [];
  for (const ep of ready) {
    const dir = epDir(ep.n);
    const frames = new Map(ep.storyboard.map((p) => [p.shot, picture(p.image, `${dir}/frames/shot-${pad2(p.shot)}`)]));
    const noFrame = ep.shots.filter((s) => !isCard(s) && !frames.get(s.shot)).map((s) => s.shot);
    if (noFrame.length) notes.push(`Episode ${ep.n}: no storyboard frame drawn for shot ${noFrame.join(", ")}.`);
    const scenes = scenesOf(ep.shots, series.locations);
    const blocks: string[] = [];
    for (const p of ep.prompts) {
      const shot = ep.shots.find((s) => s.shot === p.shot);
      if (!shot || shot.coverage !== "generate") continue;
      const attach = [frames.get(p.shot) ?? "", sheets.get(p.character) ?? "", places.get(p.location_id) ?? ""];
      const name = `${clipName(ep.n, p.shot)}.mp4`;
      const prompt = videoMessage(series, p, shot, ep.script, { frame: !!attach[0], sheet: !!attach[1], place: !!attach[2] });
      const seconds = Math.max(MIN_CLIP_SEC, p.duration_sec);
      clips++;
      jobs.push({ save_as: name, episode: ep.n, scene: scenes.find((s) => s.shots.includes(shot))?.scene, shot: p.shot, seconds, use_seconds: shot.end_sec - shot.start_sec, aspect: shape.id, attach: attach.filter(Boolean), prompt });
      blocks.push(`SAVE AS: ${name}\nLENGTH: ${seconds} seconds (${shot.end_sec - shot.start_sec} used in the edit)   SHAPE: ${shape.id}\nATTACH: ${attach.filter(Boolean).join(", ") || "nothing drawn yet"}\n\n${prompt}`);
    }
    text(`${dir}/prompts.txt`, `${series.title}, Episode ${ep.n}: ${ep.arc?.title ?? ""}\nOne block per clip. Attach the pictures, paste the prompt, save the result under the name given.\n\n${blocks.join(`\n\n${"-".repeat(72)}\n\n`)}\n`);
    text(`${dir}/storyboard.html`, storyboardPage(series, ep, frames));
    text(
      `${dir}/storyboard.csv`,
      toCsv([
        ["scene", "shot", "start_sec", "end_sec", "framing", "subject", "action", "location", "composition", "camera", "mood", "sound", "spoken", "on_screen_text", "coverage", "frame"],
        ...scenes.flatMap((sc) =>
          sc.shots.map((s) => {
            const p = ep.storyboard.find((x) => x.shot === s.shot);
            return [sc.scene, s.shot, s.start_sec, s.end_sec, s.framing, s.subject, s.action, s.location, p?.composition ?? "", p?.camera ?? "", p?.mood ?? "", s.sound, spokenIn(ep.script, s).map((l) => `${l.speaker}: ${l.text}`).join(" / "), onScreenText(ep.script, s), s.coverage, frames.get(s.shot) ?? ""];
          }),
        ),
      ]),
    );
    text(`${dir}/beat-sheet.csv`, beatsToCsv(ep.beats));
    if (ep.script) text(`${dir}/script.txt`, scriptToText(ep.script));
    text(`${dir}/shot-list.csv`, shotsToCsv(ep.shots, false));
  }

  text("clips.json", JSON.stringify({ series: series.title, aspect: shape.id, clips: jobs }, null, 2) + "\n");
  text("story-and-characters.txt", bibleText(series));
  text("AI-DISCLOSURE.txt", ready.map((ep) => disclosureText(series, ep.n, [...new Set(["Meta Muse", ...ep.log.map((r) => r.tool).filter(Boolean)])])).join("\n\n"));
  const range = ready.length === 1 ? `episode ${ready[0].n}` : `episodes ${ready.map((e) => e.n).join(", ")}`;
  text("START-HERE.txt", startHere(series, range, clips, jobs[0]?.save_as as string, shape.id));

  const base = ready.length === 1 ? `${id}-ep${pad2(ready[0].n)}-muse` : `${id}-muse`;
  fs.mkdirSync(downloads(), { recursive: true });
  const file = freeName(downloads(), base);
  fs.writeFileSync(file, zip(out.sort((a, b) => a.name.localeCompare(b.name)).map((e) => ({ ...e, name: `${base}/${e.name}` }))));
  return { file, files: out.length, clips, episodes: ready.map((e) => e.n), notes };
}

const startHere = (series: Series, range: string, clips: number, first: string, aspect: string) => `${series.title}: ${range}. ${clips} clips to make in Meta Muse.

THE WORKFLOW
LahLah Drama (done) -> Meta Muse -> LahLah Drama -> LahLah Video -> YouTube, TikTok or Instagram

1. MAKE THE CLIPS IN MUSE
   Unzip this file. Then either:
   a) Clip by clip (most control). Open epNN/prompts.txt. For each block, attach the pictures it names,
      choose ${aspect}, paste the prompt.
   b) Ask Muse to work through them. Attach the pictures and prompts.txt of one episode, then paste:

      Make the video clips described in prompts.txt, one at a time, in order. For each block use only the
      pictures it names, the length it gives and the shape ${aspect}. Keep every face, hairstyle and outfit
      exactly as in the character sheets. Do not join the clips, add music or add captions.
      Show me each clip before you start the next one.

2. SAVE EACH CLIP UNDER THE NAME IN ITS BLOCK
   For example ${first}. The name tells LahLah Drama which shot it is.

3. BRING THE CLIPS BACK
   LahLah Drama > Export > Add the finished clips. Choose them all at once.

4. EDIT AND PUBLISH
   Press Open in LahLah Video. Shots with typed words and the end card are already on the timeline.
   Finish the edit there, then share to YouTube, TikTok or Instagram from LahLah Video.

GOOD TO KNOW
- Muse limits what an account can make, and video may not have reached every account. Try one clip first.
- Clip lengths of ${MIN_CLIP_SEC} seconds or more are asked for. Shorter shots are trimmed in the edit.
- Read AI-DISCLOSURE.txt before you publish. Switch on the AI label on every platform.

WHAT IS IN HERE
characters/   one sheet per person: front, back, face
locations/    one picture per place, with nobody in it
epNN/         storyboard.html (open it in a browser), storyboard.csv, frames, prompts, script, shot list, outline
story-and-characters.txt    who is who, the places and the look
clips.json    the same clip list for a program to read
`;

function bibleText(s: Series): string {
  return `${s.title}
Genre: ${s.genre || "drama"}
Shape: ${shapeOf(s.format.aspect_ratio).label}, ${s.format.resolution}. ${s.format.episode_count} episodes of ${s.format.episode_length_sec} seconds.
${s.fictional_note}

THE STORY IN ONE SENTENCE
${s.logline.text}
Series question: ${s.series_question}

CHARACTERS
${s.characters.map((c) => `${c.name} (${c.role})\n  Look: ${c.look}\n  Always: ${c.identity.join(", ")}\n  Wants: ${c.want}\n  In the way: ${c.obstacle}\n  Weakness: ${c.flaw}\n  Voice: ${c.voice.direction}`).join("\n\n")}

PLACES
${s.locations.map((l) => `${l.name}\n  ${l.description}\n  Light: ${l.lighting}`).join("\n\n")}

STYLE
${s.style.look}
Avoid: ${s.style.avoid}
`;
}

function storyboardPage(series: Series, ep: Episode, frames: Map<number, string>): string {
  const shape = shapeOf(series.format.aspect_ratio);
  const card = (s: Episode["shots"][number]) => {
    const p = ep.storyboard.find((x) => x.shot === s.shot);
    const src = frames.get(s.shot)?.split("/").slice(1).join("/");
    const words = onScreenText(ep.script, s);
    const said = spokenIn(ep.script, s).map((l) => `<p class="said"><b>${esc(l.speaker)}</b> ${esc(l.text)}</p>`).join("");
    return `<li><div class="f">${src ? `<img src="${esc(src)}" alt="Shot ${s.shot}">` : `<span>${esc(words || s.subject)}</span>`}</div>
<h3>Shot ${s.shot} <small>${s.framing} · ${fmtTime(s.start_sec)} to ${fmtTime(s.end_sec)} · ${HOW_WORDS[s.coverage] ?? s.coverage}</small></h3>
<p>${esc(p?.composition || `${s.subject}: ${s.action}`)}</p><p class="m">${esc([p?.camera, p?.mood].filter(Boolean).join(" · "))}</p>${said}<p class="m">${esc(s.sound)}${words ? ` · On screen: ${esc(words)}` : ""}</p></li>`;
  };
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(series.title)}, Episode ${ep.n}: storyboard</title>
<style>body{font:14px/1.45 system-ui,sans-serif;margin:32px;color:#1c1b19;background:#faf8f4}h1{margin:0}h2{margin:32px 0 10px;border-top:1px solid #d9d3c7;padding-top:14px}ul{list-style:none;padding:0;display:grid;gap:18px;grid-template-columns:repeat(auto-fill,minmax(${shape.width > shape.height ? 320 : 210}px,1fr))}li{background:#fff;border:1px solid #e4dfd4;border-radius:10px;padding:10px;break-inside:avoid}.f{aspect-ratio:${shape.width}/${shape.height};background:#17161a;color:#fff;border-radius:6px;overflow:hidden;display:grid;place-items:center;text-align:center}.f span{padding:16px;font-size:16px}.f img{width:100%;height:100%;object-fit:cover}h3{margin:10px 0 4px;font-size:14px}small,.m{color:#6d675c;font-weight:400}p{margin:4px 0}.said{border-left:3px solid #d97757;padding-left:8px}</style>
<h1>${esc(series.title)}</h1><p>Episode ${ep.n}: ${esc(ep.arc?.title ?? "")} · ${esc(series.genre || "drama")} · ${shape.id}</p>
<p><b>First image</b> ${esc(ep.arc?.hook ?? "")}<br><b>Surprise</b> ${esc(ep.arc?.turn ?? "")}<br><b>Ending</b> ${esc(ep.arc?.cliffhanger ?? "")}</p>
${scenesOf(ep.shots, series.locations).map((sc) => `<h2>Scene ${sc.scene}: ${esc(sc.location?.name ?? "")} <small>${fmtTime(sc.start_sec)} to ${fmtTime(sc.end_sec)} · ${esc(sc.location?.lighting ?? "")}</small></h2><ul>${sc.shots.map(card).join("\n")}</ul>`).join("\n")}
</html>
`;
}

