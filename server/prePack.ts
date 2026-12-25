// The Pre-Production Pack: one PDF with everything written and drawn before filming starts, for a
// learner to hand in and for a team to read. Story, script, shot list, both picture sets, every prompt.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { shapeOf } from "../shared/frame";
import { Unit, isDrama, kindOf } from "../shared/kinds";
import { HOW_WORDS, PART_WORDS, framingWord } from "../shared/plain";
import { type Attachment, filmShots, isPicture, pictureName, stillShots } from "../shared/prompt";
import { preProduction } from "../shared/readiness";
import { fmtTime, spokenWords } from "../shared/rules";
import { onScreenText } from "../shared/scenes";
import { referencePictures } from "../shared/studio";
import { freeFile, onDisk } from "./filmPack";
import { type Face, Pdf, type Picture, readPicture } from "./pdf";
import { ffmpegAvailable } from "./providers/media/mock";
import { run } from "./run";
import * as W from "./workspace";

const M = 48; // margin
const WIDE = Pdf.width - M * 2;
const BOTTOM = Pdf.height - 52;
const EMBER = "b4532a";
const GREY = "6d675c";
const LINES: Record<string, string> = { VO: "Voice-over", DIALOGUE: "Dialogue", SFX: "Sound", "END CARD": "End card" };

/** Phones and picture tools make very large files: with ffmpeg here, they go in at a size that prints well. */
async function loadPicture(file: string): Promise<Picture | null> {
  const data = fs.readFileSync(file);
  const direct = readPicture(data);
  if ((direct && data.length < 400_000) || !(await ffmpegAvailable())) return direct;
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), "lahlah-pdf-")), "p.jpg");
  // Colour type 4 and 6 can be see-through, which a JPEG would turn black.
  const seeThrough = data[0] === 0x89 && (data[25] === 4 || data[25] === 6);
  const small = seeThrough && direct ? null : await run(process.env.LAHLAH_FFMPEG || "ffmpeg", ["-y", "-hide_banner", "-loglevel", "error", "-i", file, "-frames:v", "1", "-vf", "scale='min(1500,iw)':-2", "-pix_fmt", "yuvj420p", "-q:v", "3", out], { timeoutMs: 60_000 });
  const made = small?.code === 0 && fs.existsSync(out) ? readPicture(fs.readFileSync(out)) : null;
  fs.rmSync(path.dirname(out), { recursive: true, force: true });
  return made ?? direct;
}

export async function prePack(id: string, n: number): Promise<{ file: string; pages: number; bytes: number; notes: string[] }> {
  const series = W.loadSeries(id);
  const ep = W.loadEpisode(id, n);
  const has = onDisk(id);
  const kind = kindOf(series);
  const unit = Unit(series);
  const shape = shapeOf(series.format.aspect_ratio);
  const films = filmShots(series, ep, has);
  const stills = stillShots(series, ep, has);
  const views = referencePictures(series, has).filter((r) => !r.main);
  const ready = preProduction(series, ep, has);
  const notes: string[] = [];
  const pics = new Map<string, Picture | null>();
  for (const rel of [...series.characters.map((c) => c.reference_image), ...series.locations.map((l) => l.backplate), ...views.map((v) => v.rel)])
    if (isPicture(rel) && has(rel) && !pics.has(rel)) pics.set(rel, await loadPicture(W.inside(id, rel)));
  const unread = [...pics].filter(([, p]) => !p).map(([rel]) => path.basename(rel));
  if (unread.length) notes.push(`${unread.join(", ")} could not be put in the PDF. Save ${unread.length > 1 ? "them" : "it"} as JPEG and add ${unread.length > 1 ? "them" : "it"} again.`);

  const d = new Pdf();
  let y = 0;
  const page = () => {
    d.addPage();
    y = M + 8;
  };
  const need = (h: number) => {
    if (y + h > BOTTOM) page();
  };
  const para = (text: string, o: { size?: number; face?: Face; colour?: string; x?: number; w?: number; gap?: number } = {}) => {
    const { size = 10, face = "R", colour, x = M, w = WIDE - (x - M), gap = 5 } = o;
    for (const l of d.wrap(text, w, size, face)) {
      need(size * 1.35);
      y += size * 1.35;
      d.text(x, y - size * 0.3, l, size, face, colour);
    }
    y += gap;
  };
  /** A bold word or two, then text beside it. */
  const pair = (label: string, text: string, o: { left?: number; size?: number; gap?: number; x?: number; w?: number } = {}) => {
    const { left = 104, size = 10, gap = 3, x = M, w = WIDE } = o;
    if (!text.trim()) return;
    const rows = d.wrap(text, w - left, size);
    need(size * 1.35 * Math.min(rows.length, 3));
    rows.forEach((l, i) => {
      need(size * 1.35);
      y += size * 1.35;
      if (!i) d.text(x, y - size * 0.3, label, size, "B", GREY);
      d.text(x + left, y - size * 0.3, l, size);
    });
    y += gap;
  };
  const h1 = (num: number, text: string, room = 90) => {
    y += 10;
    need(room);
    d.line(M, y, M + WIDE, y);
    y += 24;
    d.text(M, y, `${num}`, 15, "B", EMBER);
    d.text(M + 18, y, text, 15, "B");
    y += 10;
  };
  const h2 = (text: string, room = 50) => {
    need(room);
    para(text, { size: 11.5, face: "B", gap: 3 });
  };
  const table = (heads: string[], cols: number[], rows: string[][], size = 8.5) => {
    const lh = size * 1.32;
    const at = cols.map((_, i) => M + cols.slice(0, i).reduce((a, b) => a + b, 0));
    const head = () => {
      d.box(M, y, WIDE, lh + 7, "f1ece2");
      heads.forEach((t, i) => d.text(at[i] + 4, y + lh, t, size, "B", GREY));
      y += lh + 7;
    };
    need(lh * 4);
    head();
    for (const r of rows) {
      const cells = r.map((t, i) => d.wrap(t, cols[i] - 8, size));
      const h = Math.max(...cells.map((c) => c.length)) * lh + 7;
      if (y + h > BOTTOM) {
        page();
        head();
      }
      cells.forEach((c, i) => c.forEach((l, k) => d.text(at[i] + 4, y + 3 + lh * (k + 1) - size * 0.3, l, size)));
      y += h;
      d.line(M, y, M + WIDE, y);
    }
    y += 6;
  };
  const drawIn = (p: Picture, x: number, top: number, w: number, h: number) => {
    const k = Math.min(w / p.width, h / p.height);
    d.picture(p, x, top, p.width * k, p.height * k);
    return p.height * k;
  };

  // ---------------------------------------------------------------- first page
  page();
  para("PRE-PRODUCTION PACK", { size: 10, face: "B", colour: EMBER, gap: 6 });
  para(series.title, { size: 27, face: "B", gap: 4 });
  para(`${unit} ${n}${ep.arc?.title ? `: ${ep.arc.title}` : ""}`, { size: 14, gap: 6 });
  para(`${kind.label}. ${shape.label}. ${series.format.episode_length_sec} seconds.${series.genre ? ` ${series.genre[0].toUpperCase()}${series.genre.slice(1)}.` : ""}`, { colour: GREY, gap: 14 });
  para(series.logline.text || "The story in one sentence is not written yet.", { size: 13, gap: 14 });
  table(["Pre-Production check", "", ""], [120, 150, WIDE - 270], ready.map((r) => [`${r.ok ? "Pass" : "Not yet"}: ${r.label}`, r.count, r.detail]), 9);

  // ---------------------------------------------------------------- 1 story
  h1(1, "Story and arc");
  pair("When", series.logline.event);
  pair("Who", series.logline.lead);
  pair(isDrama(series) ? "Must" : "Message", series.logline.goal);
  pair("Or lose", series.logline.loss);
  pair(isDrama(series) ? "Series question" : "Question", series.series_question);
  y += 5;
  if (ep.arc) {
    h2(`${unit} ${n}`);
    pair("First image", ep.arc.hook);
    pair(isDrama(series) ? "Surprise" : "Main idea", ep.arc.turn);
    pair(isDrama(series) ? "Ending" : "Closing message", ep.arc.cliffhanger);
    pair("Question left", ep.arc.open_question);
  }
  if (ep.beats.length) {
    y += 6;
    h2("Outline", 80);
    table(["Part", "Time", "What we see"], [130, 70, WIDE - 200], ep.beats.map((b) => [PART_WORDS[b.beat] ?? b.beat, `${fmtTime(b.start_sec)} to ${fmtTime(b.end_sec)}`, b.what_happens]));
  }
  const plan = W.loadSeason(id).episodes.filter((e) => e.hook.trim());
  if (plan.length > 1) {
    h2(`The whole series, ${plan.length} episodes`, 80);
    table(["Ep", "Title", "First image", "Surprise", "Ending"], [24, 78, 132, 132, WIDE - 366], plan.map((e) => [String(e.n), e.title, e.hook, e.turn, e.cliffhanger]), 8);
  }

  // ---------------------------------------------------------------- 2 characters
  h1(2, "Characters");
  for (const c of series.characters.filter((x) => x.name.trim())) {
    h2(`${c.name} (${c.role})`, 80);
    pair("Wants", c.want);
    pair("In the way", c.obstacle);
    pair("Weakness", c.flaw);
    pair("Look", c.look);
    pair("Never changes", c.identity.filter(Boolean).join(", "));
    pair("Voice", c.voice.direction, { gap: 8 });
  }
  if (!series.characters.some((x) => x.name.trim())) para("Nobody is on screen.", { colour: GREY });

  // ---------------------------------------------------------------- 3 script
  h1(3, "Script");
  if (ep.script) {
    para(`${spokenWords(ep.script)} spoken words.`, { colour: GREY });
    table(["Time", "Kind", "Speaker", "Line"], [44, 74, 110, WIDE - 228], ep.script.lines.map((l) => [fmtTime(l.time_sec), LINES[l.kind] ?? l.kind, l.speaker, l.text]), 9);
  } else para("Not written yet.", { colour: GREY });

  // ---------------------------------------------------------------- 4 shot list
  h1(4, "Shot list");
  if (ep.shots.length)
    table(
      ["Shot", "Seconds", "How close", "Who or what, and the one action", "Place", "Sound", "Made by"],
      [30, 46, 62, 158, 68, 74, WIDE - 438],
      ep.shots.map((s) => [String(s.shot), String(s.end_sec - s.start_sec), framingWord(s.framing), `${s.subject}: ${s.action}`, s.location, s.sound, HOW_WORDS[s.coverage] ?? s.coverage]),
      8,
    );
  else para("Not written yet.", { colour: GREY });

  // ---------------------------------------------------------------- 5 and 6 picture sets
  /** The extra views of one person or place, four in a row. The ones without a picture are named. */
  const extraViews = (kindOfPicture: "person" | "place", id: string) => {
    const mine = views.filter((v) => v.kind === kindOfPicture && v.id === id);
    const drawn = mine.filter((v) => pics.get(v.rel));
    const [w, h] = [(WIDE - 30) / 4, 118];
    if (drawn.length) {
      need(h + 40); // the line stays with its pictures, and names whose they are when they start a page
      para(`Extra views: ${mine[0].name}`, { size: 9, colour: GREY });
    }
    for (let i = 0; i < drawn.length; i += 4) {
      need(h + 24);
      drawn.slice(i, i + 4).forEach((v, k) => {
        const x = M + k * (w + 10);
        drawIn(pics.get(v.rel)!, x, y + 4, w, h);
        d.text(x, y + h + 15, v.view, 8, "R", GREY);
      });
      y += h + 24;
    }
    const none = mine.filter((v) => !drawn.includes(v)).map((v) => v.view.toLowerCase());
    if (none.length) para(`Extra views with no picture yet (optional): ${none.join(", ")}. Their prompts are on the ${kindOfPicture === "person" ? "Character Set" : "Location Set"} page.`, { size: 9, colour: GREY });
  };
  const set = (num: number, title: string, kindOfPicture: "person" | "place", rows: { id: string; name: string; rel: string; text: [string, string][] }[]) => {
    const p = (rel: string) => (isPicture(rel) ? pics.get(rel) : null);
    const height = (rel: string) => { const x = p(rel); return x ? Math.min(kindOfPicture === "person" ? 270 : 250, (x.height / x.width) * WIDE) : 0; };
    h1(num, title, 80 + (rows[0] ? height(rows[0].rel) : 0));
    for (const r of rows) {
      const pic = p(r.rel);
      const wide = !pic || pic.width >= pic.height;
      need(height(r.rel) + 60);
      h2(r.name || "No name yet");
      const top = y;
      if (pic) {
        const shown = drawIn(pic, M, y + 2, WIDE, height(r.rel));
        if (wide) y += shown + 8;
      } else para("No picture yet.", { colour: "a33a2a" });
      const x = wide ? M : M + (pic.width / pic.height) * height(r.rel) + 14;
      const w = WIDE - (x - M);
      if (pic) pair("File", pictureName(kindOfPicture, r.id, r.rel), { x, w, left: 70 });
      for (const [k, v] of r.text) pair(k, v, { x, w, left: 70 });
      if (!wide) y = Math.max(y, top + height(r.rel) + 6);
      extraViews(kindOfPicture, r.id);
      y += 8;
    }
    if (!rows.length) para("None.", { colour: GREY });
  };
  set(5, "Character set", "person", series.characters.filter((c) => c.name.trim() || c.reference_image).map((c) => ({ id: c.id, name: c.name, rel: c.reference_image, text: [["Look words", c.identity.filter(Boolean).join(", ")]] })));
  set(6, "Location set", "place", series.locations.map((l) => ({ id: l.id, name: l.name, rel: l.backplate, text: [["Place", l.description], ["Light", l.lighting]] })));

  // ---------------------------------------------------------------- 7 prompts
  h1(7, "Prompts, one per shot");
  para("Each prompt goes into the video tool with the pictures named above it, in that order.", { colour: GREY });
  /** Keep a prompt on one page: a learner reads and copies it whole. */
  const split = (text: string) => text.split("\n").map((l) => /^([A-Z][A-Z ]+): (.*)$/.exec(l) ?? [l, "", l]);
  const roomFor = (text: string, attach: Attachment[]) => attach.length * 12.5 + split(text).reduce((t, m) => t + d.wrap(m[2], WIDE - (m[1] ? 82 : 0), 9).length * 12.15 + 1.5, 0);
  const promptBlock = (text: string, attach: Attachment[]) => {
    for (const x of attach) para(x.image ? `Image ${x.image}: ${x.file} (${x.name})` : `No picture yet for ${x.name}`, { size: 9, colour: x.image ? GREY : "a33a2a", gap: 0 });
    y += 4;
    for (const [, label, line] of split(text)) {
      if (label) pair(label, line, { left: 82, size: 9, gap: 1.5 });
      else para(line, { size: 9, gap: 1.5 });
    }
    y += 12;
  };
  for (const s of ep.shots) {
    const f = films.find((x) => x.shot === s);
    if (!f) {
      const still = stills.find((x) => x.shot === s);
      need(34 + (still?.text ? 40 + roomFor(still.text, still.attach) : 0));
      para(`Shot ${s.shot}. No video prompt: made in LahLah Video`, { face: "B", gap: 1 });
      para(`${s.subject}: ${s.action}.${onScreenText(ep.script, s) ? ` Words on screen: ${onScreenText(ep.script, s)}` : ""}`, { size: 9, colour: GREY, gap: still?.text ? 4 : 10 });
      if (still?.text) {
        para(`Prompt for a still picture. ${still.file}`, { size: 10, face: "B", gap: 1 });
        para(still.note, { size: 9, gap: 2 });
        promptBlock(still.text, still.attach);
      }
      continue;
    }
    if (!f.prompt) {
      para(`Shot ${s.shot}. No prompt yet.`, { face: "B", colour: "a33a2a", gap: 10 });
      continue;
    }
    need(30 + roomFor(f.text, f.attach));
    para(`Shot ${s.shot}. ${f.seconds} seconds. ${f.file}`, { size: 11, face: "B", gap: 2 });
    promptBlock(f.text, f.attach);
  }
  if (!ep.shots.length) para("Not written yet.", { colour: GREY });
  para(`${series.fictional_note} Pictures and video in this project are made with AI tools and are labelled as AI when published.`, { size: 9, colour: GREY });

  for (let i = 0; i < d.count; i++) {
    d.goTo(i);
    const right = `Page ${i + 1} of ${d.count}`;
    d.line(M, Pdf.height - 40, M + WIDE, Pdf.height - 40);
    d.text(M, Pdf.height - 27, `${series.title}, ${kind.unit} ${n}. Pre-Production Pack, made with LahLah Drama`, 8, "R", GREY);
    d.text(M + WIDE - d.measure(right, 8), Pdf.height - 27, right, 8, "R", GREY);
  }
  if (d.lost) notes.push("Some letters are not in the PDF's font and show as a question mark.");
  const data = d.save(`${series.title}, ${unit} ${n}: Pre-Production Pack`);
  const file = freeFile(`${id}-ep${n}-pre-production-pack`, "pdf");
  fs.writeFileSync(file, data);
  return { file, pages: d.count, bytes: data.length, notes };
}
