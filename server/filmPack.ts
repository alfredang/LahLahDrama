// "Download everything for Muse" (or Higgsfield): one ZIP in the Downloads folder with the prompts in
// shot order, the character set and the location set, so each shot can be filmed there by hand and
// brought back here by its file name. It hands over files and never signs in to anything.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { beatsToCsv, scriptToText, shotsToCsv } from "../shared/courseCsv";
import { toCsv } from "../shared/csv";
import { clipName, readClipName } from "../shared/clipName";
import { shapeOf } from "../shared/frame";
import { kindOf, Unit } from "../shared/kinds";
import { MIN_CLIP_SEC, PICTURE_FOLDER, filmShots, isPicture, pictureName, promptsText, stillsText } from "../shared/prompt";
import { HOW_WORDS } from "../shared/plain";
import { fmtTime } from "../shared/rules";
import { isCard, onScreenText, scenesOf, spokenIn } from "../shared/scenes";
import { picturesText } from "../shared/studio";
import { type FilmTool, type FilmToolInfo, toolInfo } from "../shared/tools";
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
/** A name in Downloads that is still free: "the-last-cup-ep01-muse (2).zip". */
export function freeFile(name: string, ext: string): string {
  const dir = downloads();
  fs.mkdirSync(dir, { recursive: true });
  for (let i = 1; ; i++) {
    const file = path.join(dir, `${name}${i > 1 ? ` (${i})` : ""}.${ext}`);
    if (!fs.existsSync(file)) return file;
  }
}
export const onDisk = (id: string) => (rel: string) => fs.existsSync(W.inside(id, rel));

/** The character set and the location set under the names the prompts use. Placeholders are left out: a video tool would copy them. */
export function pictureSets(series: Series, extras = true): { entries: ZipEntry[]; undrawn: string[] } {
  const entries: ZipEntry[] = [];
  const undrawn: string[] = [];
  const add = (rel: string, name: string) => {
    const ok = isPicture(rel) && onDisk(series.id)(rel);
    if (ok && !entries.some((e) => e.name === name)) entries.push({ name, data: fs.readFileSync(W.inside(series.id, rel)) });
    return ok;
  };
  for (const c of series.characters) {
    if (!add(c.reference_image, `${PICTURE_FOLDER.person}/${pictureName("person", c.id, c.reference_image)}`)) undrawn.push(c.name);
    if (extras) (c.reference_set ?? []).forEach((v, i) => add(v.image, `${PICTURE_FOLDER.person}/extra/${pictureName("person", `${c.id}-extra-${i + 1}`, v.image)}`));
  }
  for (const l of series.locations) {
    if (!add(l.backplate, `${PICTURE_FOLDER.place}/${pictureName("place", l.id, l.backplate)}`)) undrawn.push(l.name);
    if (extras) (l.reference_set ?? []).forEach((v, i) => add(v.image, `${PICTURE_FOLDER.place}/extra/${pictureName("place", `${l.id}-extra-${i + 1}`, v.image)}`));
  }
  return { entries, undrawn: undrawn.filter(Boolean) };
}
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function filmPack(id: string, episodes: number[], by: FilmTool = "meta"): { file: string; files: number; clips: number; episodes: number[]; notes: string[] } {
  const series = W.loadSeries(id);
  const tool = toolInfo(by);
  const shape = shapeOf(series.format.aspect_ratio);
  const notes: string[] = [];
  const out: ZipEntry[] = [];
  const text = (name: string, body: string) => out.push({ name, data: Buffer.from(body, "utf8") });
  /** Add a storyboard frame. */
  const picture = (rel: string, name: string): string => {
    if (!isPicture(rel)) return "";
    const file = W.inside(id, rel);
    if (!fs.existsSync(file)) return "";
    const full = name + path.extname(rel).toLowerCase();
    if (!out.some((e) => e.name === full)) out.push({ name: full, data: fs.readFileSync(file) });
    return full;
  };

  const ready = episodes.map((n) => W.loadEpisode(id, n)).filter((ep) => {
    const missing = missingFor(ep);
    if (missing.length && episodes.length === 1) throw new Error(`${Unit(series)} ${ep.n} is not ready for ${tool.name} yet. Still to write: ${missing.join(", ")}.`);
    if (missing.length) notes.push(`${Unit(series)} ${ep.n} was left out: it still needs its ${missing.join(", ")}.`);
    return !missing.length;
  });
  if (!ready.length) throw new Error(`Nothing is ready for ${tool.name} yet. Draft an episode first.`);

  const sets = pictureSets(series);
  out.push(...sets.entries);
  if (sets.undrawn.length) notes.push(`No picture yet for ${sets.undrawn.join(", ")}. Add one under Character Set or Location Set so faces and places stay the same.`);

  let clips = 0;
  const jobs: Record<string, unknown>[] = [];
  for (const ep of ready) {
    const dir = epDir(ep.n);
    const frames = new Map(ep.storyboard.map((p) => [p.shot, picture(p.image, `${dir}/frames/shot-${pad2(p.shot)}`)]));
    const noFrame = ep.shots.filter((s) => !isCard(s) && !frames.get(s.shot)).map((s) => s.shot);
    if (noFrame.length) notes.push(`${Unit(series)} ${ep.n}: no storyboard frame drawn for shot ${noFrame.join(", ")}.`);
    const scenes = scenesOf(ep.shots, series.locations);
    for (const f of filmShots(series, ep, onDisk(id))) {
      clips++;
      jobs.push({ save_as: f.file, episode: ep.n, scene: scenes.find((x) => x.shots.includes(f.shot))?.scene, shot: f.shot.shot, seconds: f.seconds, use_seconds: f.shot.end_sec - f.shot.start_sec, aspect: shape.id, attach: f.attach.filter((x) => x.image).map((x) => `${PICTURE_FOLDER[x.kind]}/${x.file}`), prompt: f.text });
    }
    text(`prompts-${dir}.txt`, promptsText(series, ep, onDisk(id), true));
    const stills = stillsText(series, ep, onDisk(id), true);
    if (stills) text(`stills-${dir}.txt`, stills);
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
  text("picture-set-prompts.txt", picturesText(series, onDisk(id)));
  text("story-and-characters.txt", bibleText(series));
  text("AI-DISCLOSURE.txt", ready.map((ep) => disclosureText(series, ep.n, [...new Set([tool.name, ...ep.log.map((r) => r.tool).filter(Boolean)])])).join("\n\n"));
  const range = ready.length === 1 ? `${kindOf(series).unit} ${ready[0].n}` : `${kindOf(series).unit}s ${ready.map((e) => e.n).join(", ")}`;
  text("START-HERE.txt", startHere(series, tool, range, clips, jobs[0]?.save_as as string, shape.id));

  const base = ready.length === 1 ? `${id}-ep${pad2(ready[0].n)}-${tool.zip}` : `${id}-${tool.zip}`;
  const file = freeFile(base, "zip");
  fs.writeFileSync(file, zip(out.sort((a, b) => a.name.localeCompare(b.name)).map((e) => ({ ...e, name: `${base}/${e.name}` }))));
  return { file, files: out.length, clips, episodes: ready.map((e) => e.n), notes };
}

const ASK_MUSE = (aspect: string) => `   Or ask Muse to work through them. Attach the pictures and one prompts file, then paste:

      Make the video clips described in this prompts file, one at a time, in order. For each shot use only the
      pictures it names, in that order, with the length it gives and the shape ${aspect}. Keep every face,
      hairstyle, outfit and place exactly as in the pictures. Do not join the clips, add music or add captions.
      Show me each clip before you start the next one.
`;

const startHere = (series: Series, tool: FilmToolInfo, range: string, clips: number, first: string, aspect: string) => `${series.title}: ${range}. ${clips} clips to make in ${tool.name}.

THE THREE STAGES
1 Pre-Production    LahLah Drama    story, script, character set, location set, shots, prompts (done)
2 Production        ${tool.name.padEnd(15)} film the shots from the prompts (you are here)
3 Post-Production   LahLah Video    join, cut, sound, check, export

1. MAKE THE CLIPS IN ${tool.name.toUpperCase()}
   Unzip this file and open the prompts file of the first episode. It has one block per shot, in shot order.
   For each block: ${tool.how[0].toLowerCase()}${tool.how.slice(1)}
   The ATTACH line names the pictures. Choose the shape ${aspect} and the length in the block.
${tool.id === "meta" ? ASK_MUSE(aspect) : ""}
2. SAVE EACH CLIP UNDER THE NAME IN ITS BLOCK
   For example ${first}. The name tells LahLah Drama which shot it is.

3. BRING THE CLIPS BACK
   LahLah Drama > 2 Production > Film the shots > Add the finished clips. Choose them all at once.

4. EDIT AND PUBLISH
   LahLah Drama > 3 Post-Production > Edit and publish > Open in LahLah Video.
   Shots with typed words and the end card are already on the timeline.

GOOD TO KNOW
- ${tool.limit}
- Clip lengths of ${MIN_CLIP_SEC} seconds or more are asked for. Shorter shots are trimmed in the edit.
- Read AI-DISCLOSURE.txt before you publish. Switch on the AI label on every platform.

WHAT IS IN HERE
prompts-epNN.txt  the prompts, one block per shot, in shot order
stills-epNN.txt   the shots you do not film: a prompt for a still picture, and the words to type
character-set/    one picture per person: front, back, face. The folder extra/ has more views, if you made them
location-set/     one picture per place, with nobody in it. The folder extra/ has more views, if you made them
picture-set-prompts.txt    the prompt behind each of those pictures, and which are still to make
epNN/             storyboard.html (open it in a browser), storyboard.csv, frames, script, shot list, outline
story-and-characters.txt    who is who, the places and the look
clips.json        the same clip list for a program to read
`;

function bibleText(s: Series): string {
  return `${s.title}
Genre: ${s.genre || kindOf(s).noun}
Shape: ${shapeOf(s.format.aspect_ratio).label}, ${s.format.resolution}. ${s.format.episode_count} ${kindOf(s).unit}${s.format.episode_count === 1 ? "" : "s"} of ${s.format.episode_length_sec} seconds.
${s.fictional_note}

THE STORY IN ONE SENTENCE
${s.logline.text}
${s.series_question ? `Series question: ${s.series_question}` : ""}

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
  return `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(series.title)}, ${Unit(series)} ${ep.n}: storyboard</title>
<style>body{font:14px/1.45 system-ui,sans-serif;margin:32px;color:#1c1b19;background:#faf8f4}h1{margin:0}h2{margin:32px 0 10px;border-top:1px solid #d9d3c7;padding-top:14px}ul{list-style:none;padding:0;display:grid;gap:18px;grid-template-columns:repeat(auto-fill,minmax(${shape.width > shape.height ? 320 : 210}px,1fr))}li{background:#fff;border:1px solid #e4dfd4;border-radius:10px;padding:10px;break-inside:avoid}.f{aspect-ratio:${shape.width}/${shape.height};background:#17161a;color:#fff;border-radius:6px;overflow:hidden;display:grid;place-items:center;text-align:center}.f span{padding:16px;font-size:16px}.f img{width:100%;height:100%;object-fit:cover}h3{margin:10px 0 4px;font-size:14px}small,.m{color:#6d675c;font-weight:400}p{margin:4px 0}.said{border-left:3px solid #d97757;padding-left:8px}</style>
<h1>${esc(series.title)}</h1><p>${Unit(series)} ${ep.n}: ${esc(ep.arc?.title ?? "")} · ${esc(series.genre || kindOf(series).noun)} · ${shape.id}</p>
<p><b>First image</b> ${esc(ep.arc?.hook ?? "")}<br><b>Surprise</b> ${esc(ep.arc?.turn ?? "")}<br><b>Ending</b> ${esc(ep.arc?.cliffhanger ?? "")}</p>
${scenesOf(ep.shots, series.locations).map((sc) => `<h2>Scene ${sc.scene}: ${esc(sc.location?.name ?? "")} <small>${fmtTime(sc.start_sec)} to ${fmtTime(sc.end_sec)} · ${esc(sc.location?.lighting ?? "")}</small></h2><ul>${sc.shots.map(card).join("\n")}</ul>`).join("\n")}
</html>
`;
}

