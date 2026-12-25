// The export pack: everything an editor needs to finish the episode in CapCut or LahLah Video.
// Written to episodes/epNN/export/. Every pack carries the AI disclosure note.
import fs from "node:fs";
import path from "node:path";
import { edlToCsv, logToCsv, shotsToCsv, beatsToCsv, scriptToText } from "../shared/courseCsv";
import { shapeOf } from "../shared/frame";
import { isDrama, kindOf, Unit } from "../shared/kinds";
import { DISCLOSURE_ROW } from "../shared/prompt";
import { fmtTime } from "../shared/rules";
import { cardWithin, isCard, scenesOf, typedOver } from "../shared/scenes";
import type { Episode, PromptLogRow, Series } from "../shared/types";
import { epDir as epDirName, pad2 } from "../shared/types";
import { buildEdl } from "./pipeline";
import { plainPng } from "./pack";
import { colourFor, ffmpegAvailable } from "./providers/media/mock";
import { run } from "./run";
import * as W from "./workspace";

export const editTitle = (series: Series, ep: Episode) => isDrama(series) ? `${series.title} Ep${ep.n} - ${ep.arc?.title ?? ""}`.trim() : `${series.title}${ep.n > 1 ? ` ${ep.n}` : ""}`;

export function disclosureText(series: Series, n: number, tools: string[]): string {
  return `AI DISCLOSURE: ${series.title}, ${Unit(series)} ${n}
${series.fictional_note || "Every person, shop and brand in this series is fictional."}

${DISCLOSURE_ROW(n, series.format.platforms, isDrama(series))}
Tools logged for this ${kindOf(series).unit}: ${tools.length ? tools.join("; ") : "none yet"}.

BEFORE YOU PUBLISH
[ ] TikTok: switch on the AI-generated label (required for realistic AI images, audio or video).
[ ] YouTube: tick the altered or synthetic content box at upload.
[ ] Instagram Reels: add the AI label.
[ ] Say in the caption or the pinned comment that ${isDrama(series) ? "the series is AI-generated fiction" : "it was made with AI"}.
[ ] No real person, real brand or cloned voice appears in this ${kindOf(series).unit}.
[ ] The client has approved the ${kindOf(series).unit}.

Platform rules change. Read each platform's current help page before you publish. This note is not legal advice.
`;
}

const srtTime = (s: number) => {
  const ms = Math.round(s * 1000);
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${p(Math.floor(ms / 3600000))}:${p(Math.floor(ms / 60000) % 60)}:${p(Math.floor(ms / 1000) % 60)},${p(ms % 1000, 3)}`;
};

export function captionsFor(ep: Episode, lengthSec: number): { start: number; end: number; text: string }[] {
  const spoken = (ep.script?.lines ?? []).filter((l) => l.kind === "VO" || l.kind === "DIALOGUE");
  return spoken.map((l, i) => {
    const next = spoken[i + 1]?.time_sec ?? lengthSec;
    const need = Math.max(1.5, l.text.split(/\s+/).length / 2.5); // about 2.5 words a second
    return { start: l.time_sec, end: Math.max(l.time_sec + 1, Math.min(next, l.time_sec + need + 0.5)), text: l.text };
  });
}

const accepted = (log: PromptLogRow[], key: string) => log.find((r) => r.shot === key && r.accepted.toLowerCase() === "yes") ?? log.filter((r) => r.shot === key).pop();

export async function exportPack(id: string, n: number): Promise<{ dir: string; files: string[]; notes: string[] }> {
  const series = W.loadSeries(id);
  let ep = W.loadEpisode(id, n);
  if (!ep.shots.length) throw new Error("Write the shot list first.");
  if (!ep.edl.length) {
    buildEdl(id, n);
    ep = W.loadEpisode(id, n);
  }
  const epDir = W.episodeDir(id, n);
  const out = path.join(epDir, "export");
  fs.rmSync(out, { recursive: true, force: true });
  fs.mkdirSync(path.join(out, "clips"), { recursive: true });
  fs.mkdirSync(path.join(out, "audio"), { recursive: true });
  const notes: string[] = [];
  const L = series.format.episode_length_sec;
  const cuts = ep.edl.filter((r) => !r.shot.startsWith("META:"));
  const shape = shapeOf(series.format.aspect_ratio);
  const scenes = scenesOf(ep.shots, series.locations);
  const lineFor = (a: number, z: number) => (ep.script?.lines ?? []).filter((l) => (l.kind === "VO" || l.kind === "DIALOGUE") && l.time_sec >= a && l.time_sec < z).map((l) => l.text).join(" ");

  // Clips: the accepted version of every generate shot, renamed shot-01.mp4, shot-02.mp4 ...
  // Every other shot gets a still of the same length (its storyboard frame, or a plain card), so the
  // timeline keeps the episode's timing, the captions stay in step, and the gaps are easy to see.
  const clips: Record<string, unknown>[] = [];
  const still = (s: Episode["shots"][number], len: number) => {
    const frame = ep.storyboard.find((p) => p.shot === s.shot)?.image ?? "";
    const from = /\.(png|jpe?g|webp)$/i.test(frame) && !isCard(s) ? W.inside(id, frame) : "";
    const real = !!from && fs.existsSync(from);
    const name = `clips/still-${pad2(s.shot)}${real ? path.extname(from).toLowerCase() : ".png"}`;
    if (real) fs.copyFileSync(from, path.join(out, name));
    else fs.writeFileSync(path.join(out, name), plainPng(shape.width, shape.height, isCard(s) ? "000000" : colourFor("editor" + s.shot)));
    clips.push({ ...place(s), src: name, duration: len, transition_in: "cut", caption: typedOver(ep.script, s) || undefined, voiceover: lineFor(s.start_sec, s.end_sec) || undefined });
  };
  /** An end card that cuts in before the shot is over gets its own black card, so its words never sit on a face. */
  const closeWithCard = (s: Episode["shots"][number]) => {
    const card = cardWithin(ep.script, s);
    const shot = clips[clips.length - 1] as { duration: number; trim_out?: number };
    const keep = card ? card.at - s.start_sec : 0;
    if (!card || keep <= 0 || keep >= shot.duration) return;
    const name = `clips/card-${pad2(s.shot)}.png`;
    fs.writeFileSync(path.join(out, name), plainPng(shape.width, shape.height, "000000"));
    clips.push({ ...place(s), id: `${place(s).id}-CARD`, src: name, duration: shot.duration - keep, transition_in: "cut", caption: card.text });
    shot.duration = keep;
    if (shot.trim_out !== undefined) shot.trim_out = keep;
  };
  const place = (s: Episode["shots"][number]) => ({ id: `E${pad2(n)}-SH${pad2(s.shot)}`, scene: scenes.find((x) => x.shots.includes(s))?.scene ?? 1, shot: s.shot });
  const build: string[] = [];
  const unfilmed: number[] = [];
  const unjudged: number[] = [];
  const segments: { file: string | null; len: number; label: string }[] = [];
  for (const s of ep.shots) {
    const cut = cuts.find((r) => r.shot === String(s.shot));
    const len = cut ? Number(cut.out_sec) - Number(cut.in_sec) : s.end_sec - s.start_sec;
    const row = s.coverage === "generate" ? accepted(ep.log, String(s.shot)) : undefined;
    const src = row?.asset ? path.join(epDir, row.asset) : "";
    if (s.coverage !== "generate") {
      build.push(`Shot ${s.shot} (${fmtTime(s.start_sec)} to ${fmtTime(s.end_sec)}, ${s.coverage}): ${s.subject}. ${s.action}. Sound: ${s.sound}.`);
      still(s, len);
      closeWithCard(s);
      segments.push({ file: null, len, label: `shot ${s.shot}` });
      continue;
    }
    if (!src || !fs.existsSync(src)) {
      unfilmed.push(s.shot);
      still(s, len);
      closeWithCard(s);
      segments.push({ file: null, len, label: `shot ${s.shot}` });
      continue;
    }
    if (row && row.accepted.toLowerCase() !== "yes") unjudged.push(s.shot);
    const name = `clips/shot-${pad2(s.shot)}${path.extname(src)}`;
    fs.copyFileSync(src, path.join(out, name));
    segments.push({ file: /\.(mp4|mov|webm)$/i.test(src) ? src : null, len, label: `shot ${s.shot}` });
    clips.push({ ...place(s), src: name, duration: len, trim_in: 0, trim_out: len, transition_in: "cut", voiceover: lineFor(s.start_sec, s.end_sec) || undefined });
    closeWithCard(s);
  }

  const shotList = (n: number[]) => `Shot${n.length > 1 ? "s" : ""} ${n.join(", ")}`;
  if (unfilmed.length) notes.push(`${shotList(unfilmed)}: no clip yet, so a still holds the place.`);
  if (unjudged.length) notes.push(`${shotList(unjudged)}: nothing accepted in the Prompt Log yet, so the latest version was used.`);

  // Voice lines
  const audio: Record<string, unknown>[] = [];
  for (const key of [...new Set(ep.log.filter((r) => r.shot.startsWith("voice-")).map((r) => r.shot))]) {
    const row = accepted(ep.log, key);
    const src = row?.asset ? path.join(epDir, row.asset) : "";
    if (!src || !fs.existsSync(src)) continue;
    const name = `audio/${key}${path.extname(src)}`;
    fs.copyFileSync(src, path.join(out, name));
    const who = key.slice(6).replace(/-/g, " ");
    const first = (ep.script?.lines ?? []).find((l) => l.speaker.toLowerCase().startsWith(who));
    audio.push({ src: name, start: first?.time_sec ?? 0, volume: 1, type: "vo" });
  }

  const captions = captionsFor(ep, L);
  const tools = [...new Set(ep.log.map((r) => r.tool).filter(Boolean))];
  const w = (name: string, text: string) => fs.writeFileSync(path.join(out, name), text, "utf8");

  // The hand-off file LahLah Video opens (File > Open edit...). Schema: lahlah-edit/1.
  w("lahlah-edit.json", JSON.stringify({ schema: "lahlah-edit/1", title: editTitle(series, ep), platform: shape.id === "16:9" ? "youtube" : "tiktok", aspect: shape.id, fps: 30, clips, audio, captions }, null, 2) + "\n");
  w("edit-decision-list.csv", edlToCsv(ep.edl));
  w("shot-list.csv", shotsToCsv(ep.shots, false));
  if (ep.beats.length) w("beat-sheet.csv", beatsToCsv(ep.beats));
  if (ep.script) w("script.txt", scriptToText(ep.script));
  w("prompt-log.csv", logToCsv(ep.log, false));
  w("captions.srt", captions.map((c, i) => `${i + 1}\n${srtTime(c.start)} --> ${srtTime(c.end)}\n${c.text}\n`).join("\n"));
  w("AI-DISCLOSURE.txt", disclosureText(series, n, tools));
  w(
    "README.txt",
    `${series.title}, Episode ${n}${ep.arc ? `: ${ep.arc.title}` : ""}. Rough cut pack from LahLah Drama.

OPEN IT
- LahLah Video: File > Open edit..., then choose lahlah-edit.json in this folder. The clips land in order.
- CapCut: start a ${shape.id} project, import the clips folder, lay the clips out in the order of edit-decision-list.csv,
  import captions.srt as captions, then correct every name and local word by hand.

BUILD THESE IN THE EDITOR (${build.length})
${build.map((b) => `- ${b}`).join("\n") || "- nothing"}

SETTINGS (from the edit decision list)
${ep.edl.filter((r) => r.shot.startsWith("META:")).map((r) => `- ${r.shot.slice(5)}: ${r.reason_for_the_cut}`).join("\n")}
Safe zones for ${shape.width} x ${shape.height}: keep faces and captions clear of the top 10% (0 to ${shape.height * 0.1} px) and the bottom 20% (${shape.height * 0.8} to ${shape.height} px).

${notes.length ? `OPEN ITEMS\n${notes.map((x) => `- ${x}`).join("\n")}\n\n` : ""}Read AI-DISCLOSURE.txt before you publish.
`,
  );

  // A rough cut to watch, when ffmpeg is installed: clips in order, grey cards where the editor still has work.
  if (await ffmpegAvailable()) {
    const ok = await roughCut(segments, path.join(out, "rough-cut.mp4"), path.join(out, ".tmp"), shape.width / 2, shape.height / 2);
    if (!ok) notes.push("ffmpeg could not assemble rough-cut.mp4; the clips and the hand-off file are still complete.");
  } else notes.push("ffmpeg is not installed, so there is no rough-cut.mp4. The clips and the hand-off file are complete.");
  fs.rmSync(path.join(out, ".tmp"), { recursive: true, force: true });
  if (!unfilmed.length) W.setEpisodeStatus(id, n, "cut");
  const files = walk(out).map((f) => path.relative(out, f).split(path.sep).join("/"));
  return { dir: out, files, notes };
}

/** Several episodes on one timeline: each episode's hand-off, one after the other. Returns the file. */
export function joinPacks(id: string, episodes: number[]): { file: string; title: string } {
  const series = W.loadSeries(id);
  type Timed = { start: number; end?: number; src?: string };
  const all = { schema: "lahlah-edit/1", title: `${series.title} - all episodes`, platform: "tiktok", aspect: "9:16", fps: 30, clips: [] as { src: string; duration: number }[], audio: [] as Timed[], captions: [] as Timed[] };
  let at = 0;
  for (const n of episodes) {
    const dir = path.join(W.episodeDir(id, n), "export");
    const one = JSON.parse(W.readText(path.join(dir, "lahlah-edit.json"))) as typeof all;
    const from = `episodes/${epDirName(n)}/export/`;
    all.platform = one.platform;
    all.aspect = one.aspect;
    all.clips.push(...one.clips.map((c) => ({ ...c, src: from + c.src })));
    all.audio.push(...one.audio.map((a) => ({ ...a, src: from + a.src, start: a.start + at })));
    all.captions.push(...one.captions.map((c) => ({ ...c, start: c.start + at, end: (c.end ?? 0) + at })));
    at += one.clips.reduce((t, c) => t + c.duration, 0);
  }
  const file = path.join(W.seriesDir(id), "lahlah-edit.json");
  W.writeJson(file, all);
  return { file, title: all.title };
}

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)])).sort();
}

async function roughCut(segments: { file: string | null; len: number; label: string }[], outFile: string, tmp: string, w: number, h: number): Promise<boolean> {
  fs.mkdirSync(tmp, { recursive: true });
  const ff = process.env.LAHLAH_FFMPEG || "ffmpeg";
  const enc = ["-r", "24", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "veryfast", "-c:a", "aac", "-ar", "44100", "-ac", "2"];
  const parts: string[] = [];
  for (let i = 0; i < segments.length; i++) {
    const s = segments[i];
    const part = path.join(tmp, `part-${pad2(i + 1)}.mp4`);
    const len = String(Math.max(0.5, s.len));
    const args = s.file
      ? ["-y", "-hide_banner", "-loglevel", "error", "-i", s.file, "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-map", "0:v:0", "-map", "1:a:0", "-vf", `scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2,setsar=1`, "-t", len, ...enc, part]
      : ["-y", "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", `color=c=0x${colourFor("editor" + s.label)}:s=${w}x${h}:r=24:d=${len}`, "-f", "lavfi", "-i", "anullsrc=r=44100:cl=stereo", "-vf", `drawbox=x=40:y=${Math.round(h / 2) - 40}:w=${w - 80}:h=80:color=white@0.25:t=fill`, "-t", len, ...enc, part];
    const r = await run(ff, args, { timeoutMs: 120_000 });
    if (r.code !== 0 || !fs.existsSync(part)) return false;
    parts.push(part);
  }
  const listFile = path.join(tmp, "list.txt");
  fs.writeFileSync(listFile, parts.map((p) => `file '${p.replace(/\\/g, "/").replace(/'/g, "'\\''")}'`).join("\n"));
  const r = await run(ff, ["-y", "-hide_banner", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", listFile, "-c", "copy", "-movflags", "+faststart", outFile], { timeoutMs: 120_000 });
  return r.code === 0 && fs.existsSync(outFile);
}
