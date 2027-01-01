// A whole series as one file, to move it to another computer or keep a copy: export writes
// "<title>.lahlahdrama.zip" into Downloads, import reads one back as a new series. Import also takes
// the series file the iPhone and iPad app shares (lahlah-drama-phone/1).
// No key or setting is in a series folder, so none is in the file. Import never overwrites a series.
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import type { Project } from "../shared/phone";
import type { Series } from "../shared/types";
import { slug } from "../shared/types";
import { freeFile } from "./filmPack";
import { type ZipEntry, crc32, zip } from "./pack";
import * as P from "./pipeline";
import * as W from "./workspace";

export const SERIES_FILE = "lahlah-drama-series/1";
const MANIFEST = "lahlah-drama-series.json";
const MAX_BYTES = 2_000_000_000;
const MAX_FILES = 20_000;
/** What a series folder holds. Anything else in a file is left out, so an import cannot plant a program. */
const ALLOWED = /\.(json|csv|txt|md|srt|png|jpe?g|webp|svg|mp4|mov|webm|wav|mp3|m4a)$/i;
/** Working files that mean nothing on another computer, and the export folders, which are built again. */
const skip = (rel: string) => rel.split("/").some((p) => p.startsWith(".")) || rel === "autopilot.json" || /(^|\/)export\//.test(rel) || /\.tmp$/.test(rel);

function walk(dir: string, rel = ""): string[] {
  return fs.readdirSync(path.join(dir, rel), { withFileTypes: true }).flatMap((d) => {
    const next = rel ? `${rel}/${d.name}` : d.name;
    return d.isDirectory() ? walk(dir, next) : d.isFile() ? [next] : [];
  });
}

export function exportSeries(id: string, version = ""): { file: string; files: number; bytes: number } {
  const series = W.loadSeries(id);
  const root = W.seriesDir(id);
  const keep = walk(root).filter((f) => !skip(f) && ALLOWED.test(f));
  const bytes = keep.reduce((n, f) => n + fs.statSync(path.join(root, f)).size, 0);
  if (bytes > MAX_BYTES) throw new Error(`This series is ${(bytes / 1e9).toFixed(1)} GB, too large for one file. Its folder is ${root}: copy that folder instead.`);
  const entries: ZipEntry[] = [
    { name: MANIFEST, data: Buffer.from(JSON.stringify({ schema: SERIES_FILE, id, title: series.title, episodes: W.loadSeason(id).episodes.length, app: version, made: new Date().toISOString() }, null, 2), "utf8") },
    ...keep.map((f) => ({ name: `series/${f}`, data: fs.readFileSync(path.join(root, f)) })),
  ];
  const file = freeFile(`${slug(series.title) || id}.lahlahdrama`, "zip");
  fs.writeFileSync(file, zip(entries));
  return { file, files: keep.length, bytes };
}

/** Reads a ZIP made by `zip()` or by an ordinary ZIP tool: stored or deflated files, no password, under 4 GB. */
export function unzip(data: Buffer): ZipEntry[] {
  const bad = () => new Error("This file is not a ZIP this app can read.");
  let end = -1;
  for (let i = data.length - 22; i >= Math.max(0, data.length - 22 - 65_535); i--) if (data.readUInt32LE(i) === 0x06054b50) { end = i; break; }
  if (end < 0) throw bad();
  const count = data.readUInt16LE(end + 10);
  let at = data.readUInt32LE(end + 16);
  if (count > MAX_FILES || at === 0xffffffff) throw new Error("This file holds too many files to open here.");
  const out: ZipEntry[] = [];
  let total = 0;
  for (let k = 0; k < count; k++) {
    if (at + 46 > data.length || data.readUInt32LE(at) !== 0x02014b50) throw bad();
    const flags = data.readUInt16LE(at + 8), method = data.readUInt16LE(at + 10), sum = data.readUInt32LE(at + 16);
    const packed = data.readUInt32LE(at + 20), size = data.readUInt32LE(at + 24);
    const nameLen = data.readUInt16LE(at + 28), extraLen = data.readUInt16LE(at + 30), noteLen = data.readUInt16LE(at + 32), local = data.readUInt32LE(at + 42);
    const name = data.subarray(at + 46, at + 46 + nameLen).toString("utf8");
    at += 46 + nameLen + extraLen + noteLen;
    if (name.endsWith("/")) continue; // a folder
    if (flags & 1) throw new Error("This file is locked with a password.");
    if (packed === 0xffffffff || size === 0xffffffff || local === 0xffffffff) throw new Error("This file is too large to open here.");
    if ((total += size) > MAX_BYTES) throw new Error("This file is too large to open here.");
    if (local + 30 > data.length || data.readUInt32LE(local) !== 0x04034b50) throw bad();
    const start = local + 30 + data.readUInt16LE(local + 26) + data.readUInt16LE(local + 28);
    if (start + packed > data.length) throw bad();
    const raw = data.subarray(start, start + packed);
    const body = method === 0 ? Buffer.from(raw) : method === 8 ? zlib.inflateRawSync(raw, { maxOutputLength: Math.max(size, 1) }) : null;
    if (!body || body.length !== size || crc32(body) !== sum) throw new Error(`The file is damaged at ${name}.`);
    out.push({ name, data: body });
  }
  return out;
}

function freeId(title: string): string {
  const base = (slug(title) || "series").slice(0, 56);
  let id = base;
  for (let i = 2; W.seriesExists(id) || fs.existsSync(W.seriesDir(id)); i++) id = `${base}-${i}`;
  return id;
}
const safeRel = (rel: string) => !!rel && !rel.includes("\\") && !rel.startsWith("/") && !/^[a-z]:/i.test(rel) && rel.split("/").every((p) => p && p !== "." && p !== ".." && !p.startsWith("."));
function asSeries(raw: unknown): Series {
  const s = raw as Partial<Series> | null;
  if (!s || s.schema !== "lahlah-drama/1" || typeof s.title !== "string" || !s.title.trim() || !Array.isArray(s.characters) || !Array.isArray(s.locations) || !s.format || !s.logline) throw new Error("The series inside this file could not be read.");
  return s as Series;
}

export interface Imported { id: string; title: string; episodes: number; files: number; left_out: number; from: "computer" | "phone" }

/** A file from Export series, or a series file shared from the iPhone and iPad app. Always a new series. */
export function importSeries(data: Buffer): Imported {
  if (data.subarray(0, 2).toString("latin1") === "PK") return importZip(data);
  let json: unknown;
  try { json = JSON.parse(data.toString("utf8")); } catch { throw new Error("This is not a LahLah Drama series file."); }
  return importPhone(json);
}

function importZip(data: Buffer): Imported {
  const entries = unzip(data);
  const manifest = entries.find((e) => e.name === MANIFEST);
  let schema = "";
  try { schema = String((JSON.parse(manifest?.data.toString("utf8") ?? "{}") as { schema?: unknown }).schema ?? ""); } catch { /* not ours */ }
  if (schema !== SERIES_FILE) throw new Error("This ZIP is not a series exported from LahLah Drama. Use Export series to make one.");
  const files = entries.filter((e) => e.name.startsWith("series/")).map((e) => ({ rel: e.name.slice(7), data: e.data }));
  const main = files.find((f) => f.rel === "series.json");
  if (!main) throw new Error("The series inside this file could not be read.");
  let parsed: unknown;
  try { parsed = JSON.parse(main.data.toString("utf8")); } catch { parsed = null; }
  const series = asSeries(parsed);
  const keep = files.filter((f) => safeRel(f.rel) && ALLOWED.test(f.rel) && !skip(f.rel));
  const id = freeId(series.title);
  const root = W.seriesDir(id);
  try {
    for (const f of keep) {
      const full = W.inside(id, f.rel);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, f.data);
    }
    W.saveSeries({ ...series, id });
    const episodes = W.loadSeason(id).episodes.length;
    for (const e of W.loadSeason(id).episodes) W.loadEpisode(id, e.n); // a file that cannot be read fails here, not later
    return { id, title: series.title, episodes, files: keep.length, left_out: files.length - keep.length, from: "computer" };
  } catch (err) {
    fs.rmSync(root, { recursive: true, force: true });
    throw new Error(`The series could not be opened: ${(err as Error).message}`);
  }
}

function importPhone(json: unknown): Imported {
  const p = json as Partial<Project> | null;
  if (!p || p.schema !== "lahlah-drama-phone/1" || !Array.isArray(p.arc) || !Array.isArray(p.episodes)) throw new Error("This is not a LahLah Drama series file.");
  const from = asSeries(p.series);
  const id = freeId(from.title);
  // The phone's pictures are not in its file, so nothing here points at a picture that is not on this computer.
  const series: Series = {
    ...from, id,
    characters: from.characters.map((c) => ({ ...c, reference_image: "", reference_set: undefined })),
    locations: from.locations.map((l) => ({ ...l, backplate: "", reference_set: undefined })),
  };
  try {
    W.saveSeries(series);
    W.saveSeason(id, { episodes: p.arc });
    if (p.continuity) W.saveContinuity(id, p.continuity);
    for (const e of p.episodes) {
      if (e.beats?.length) W.saveBeats(id, e.n, e.beats);
      if (e.script) W.saveScript(id, e.n, e.script);
      if (e.shots?.length) W.saveShots(id, e.n, e.shots);
      if (e.storyboard?.length) W.saveStoryboard(id, e.n, e.storyboard.map((b) => ({ ...b, image: "" })));
      if (e.shots?.length && e.prompts?.length) P.buildPrompts(id, e.n);
    }
    W.saveSeries(W.loadSeries(id)); // the course files, now that the outline is there
    return { id, title: series.title, episodes: p.arc.length, files: 0, left_out: 0, from: "phone" };
  } catch (err) {
    fs.rmSync(W.seriesDir(id), { recursive: true, force: true });
    throw new Error(`The series could not be opened: ${(err as Error).message}`);
  }
}
