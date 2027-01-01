// The series workspace on disk. One folder per series; plain JSON, CSV and text a learner can open.
//
//   <home>/<series-id>/
//     series.json            the bible: logline, characters, locations, format sheet, style, providers
//     season.json            the arc: one row per episode
//     continuity.json        story so far, facts, open questions, character states
//     series-bible.csv       the same bible in the course's CSV layout (rewritten on every save)
//     format-sheet.csv
//     refs/                  character sheets and backplates
//     episodes/ep01/         beat-sheet.csv, script.txt, shot-list.csv, prompts.json, prompt-log.csv,
//                            edit-decision-list.csv, assets/, export/
import fs from "node:fs";
import path from "node:path";
import { ROOT } from "./env";
import { emptyContinuity, syncContinuity } from "../shared/continuity";
import { beatsFromCsv, beatsToCsv, bibleToCsv, edlFromCsv, edlToCsv, formatToCsv, logFromCsv, logToCsv, scriptFromText, scriptToText, shotsFromCsv, shotsToCsv } from "../shared/courseCsv";
import type { Beat, Continuity, EdlRow, Episode, PromptLogRow, Script, Season, Series, Settings, Shot, ShotPrompt, StoryboardPanel } from "../shared/types";
import { epDir } from "../shared/types";

export const home = () => path.resolve(process.env.LAHLAH_DRAMA_HOME || path.join(ROOT, "workspace"));
const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;

export function seriesDir(id: string): string {
  if (!ID_RE.test(id)) throw new Error("That series name is not valid.");
  return path.join(home(), id);
}
export function episodeDir(id: string, n: number): string {
  if (!Number.isInteger(n) || n < 1 || n > 999) throw new Error("That episode number is not valid.");
  return path.join(seriesDir(id), "episodes", epDir(n));
}
/** Resolve a path inside a series folder and refuse anything that climbs out of it. */
export function inside(id: string, rel: string): string {
  const base = seriesDir(id);
  const full = path.resolve(base, rel);
  if (full !== base && !full.startsWith(base + path.sep)) throw new Error("That path is outside the series folder.");
  return full;
}

const readJson = <T>(file: string, fallback: T): T => (fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, "utf8")) as T) : fallback);
const writeJson = (file: string, data: unknown) => write(file, JSON.stringify(data, null, 2) + "\n");
function write(file: string, text: string) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, text, "utf8");
  fs.renameSync(tmp, file); // never leave a half-written file behind
}
const readText = (file: string) => (fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "");

// ------------------------------------------------------------------ settings (no secrets in here)
const DEFAULT_SETTINGS: Settings = { allow_paid: false, max_jobs_per_run: 12, max_credits_per_run: 100, theme: "light" };
const THEMES = ["light", "dark", "system"] as const;
const themeOf = (t: unknown, other: Settings["theme"]) => THEMES.find((x) => x === t) ?? other;
export function getSettings(): Settings {
  const s = { ...DEFAULT_SETTINGS, ...readJson<Partial<Settings>>(path.join(home(), "settings.json"), {}) };
  const env = (k: string) => (process.env[k] && Number.isFinite(Number(process.env[k])) ? Number(process.env[k]) : undefined);
  return { allow_paid: !!s.allow_paid, max_jobs_per_run: env("LAHLAH_MAX_JOBS_PER_RUN") ?? s.max_jobs_per_run, max_credits_per_run: env("LAHLAH_MAX_CREDITS_PER_RUN") ?? s.max_credits_per_run, theme: themeOf(s.theme, "light") };
}
export function saveSettings(s: Partial<Settings>): Settings {
  const cur = { ...DEFAULT_SETTINGS, ...readJson<Partial<Settings>>(path.join(home(), "settings.json"), {}) };
  const next: Settings = {
    allow_paid: s.allow_paid ?? cur.allow_paid,
    max_jobs_per_run: Math.max(1, Math.min(100, Math.round(Number(s.max_jobs_per_run ?? cur.max_jobs_per_run)))),
    max_credits_per_run: Math.max(0, Math.min(100000, Number(s.max_credits_per_run ?? cur.max_credits_per_run))),
    theme: themeOf(s.theme, themeOf(cur.theme, "light")),
  };
  writeJson(path.join(home(), "settings.json"), next);
  return getSettings();
}

// ------------------------------------------------------------------ series
export function listSeries(): { id: string; title: string; episodes: number; client: string }[] {
  if (!fs.existsSync(home())) return [];
  return fs
    .readdirSync(home(), { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(home(), d.name, "series.json")))
    .map((d) => {
      const s = readJson<Series>(path.join(home(), d.name, "series.json"), {} as Series);
      return { id: d.name, title: s.title, episodes: s.format?.episode_count ?? 0, client: s.client ?? "" };
    });
}
export const seriesExists = (id: string) => ID_RE.test(id) && fs.existsSync(path.join(home(), id, "series.json"));

export function loadSeries(id: string): Series {
  const file = path.join(seriesDir(id), "series.json");
  if (!fs.existsSync(file)) throw new Error(`There is no series called ${id}.`);
  return readJson<Series>(file, {} as Series);
}
export function loadSeason(id: string): Season {
  return readJson<Season>(path.join(seriesDir(id), "season.json"), { episodes: [] });
}
export function loadContinuity(id: string): Continuity {
  return { ...emptyContinuity(), ...readJson<Partial<Continuity>>(path.join(seriesDir(id), "continuity.json"), {}) };
}

/** Save the bible and mirror it to the course's CSV files. */
export function saveSeries(series: Series) {
  const dir = seriesDir(series.id);
  writeJson(path.join(dir, "series.json"), series);
  write(path.join(dir, "format-sheet.csv"), formatToCsv(series.format));
  write(path.join(dir, "series-bible.csv"), bibleToCsv(series.logline, series.characters, loadSeason(series.id).episodes));
  fs.mkdirSync(path.join(dir, "refs"), { recursive: true });
  fs.mkdirSync(path.join(dir, "episodes"), { recursive: true });
}
export function saveSeason(id: string, season: Season) {
  const dir = seriesDir(id);
  season.episodes.sort((a, b) => a.n - b.n);
  writeJson(path.join(dir, "season.json"), season);
  const series = loadSeries(id);
  write(path.join(dir, "series-bible.csv"), bibleToCsv(series.logline, series.characters, season.episodes));
  saveContinuity(id, syncContinuity(loadContinuity(id), season.episodes));
}
/** Where the boxes sit on the studio canvas. */
export const loadLayout = (id: string) => readJson<Record<string, { x: number; y: number }>>(path.join(seriesDir(id), "studio.json"), {});
export const saveLayout = (id: string, layout: Record<string, { x: number; y: number }>) => writeJson(path.join(seriesDir(id), "studio.json"), layout);
export function saveContinuity(id: string, c: Continuity) {
  writeJson(path.join(seriesDir(id), "continuity.json"), c);
}

// ------------------------------------------------------------------ episodes
const list = (dir: string) => (fs.existsSync(dir) ? fs.readdirSync(dir).filter((f) => !f.startsWith(".")).sort() : []);

export function loadEpisode(id: string, n: number): Episode {
  const dir = episodeDir(id, n);
  const scriptText = readText(path.join(dir, "script.txt"));
  return {
    n,
    arc: loadSeason(id).episodes.find((e) => e.n === n) ?? null,
    beats: beatsFromCsv(readText(path.join(dir, "beat-sheet.csv"))),
    script: scriptText.trim() ? scriptFromText(scriptText) : null,
    shots: shotsFromCsv(readText(path.join(dir, "shot-list.csv"))),
    storyboard: readJson<StoryboardPanel[]>(path.join(dir, "storyboard.json"), []),
    prompts: readJson<ShotPrompt[]>(path.join(dir, "prompts.json"), []),
    log: logFromCsv(readText(path.join(dir, "prompt-log.csv"))),
    edl: edlFromCsv(readText(path.join(dir, "edit-decision-list.csv"))),
    assets: list(path.join(dir, "assets")),
    exported: list(path.join(dir, "export")),
  };
}
export const saveBeats = (id: string, n: number, b: Beat[]) => write(path.join(episodeDir(id, n), "beat-sheet.csv"), beatsToCsv(b));
export const saveScript = (id: string, n: number, s: Script) => write(path.join(episodeDir(id, n), "script.txt"), scriptToText(s));
export const saveShots = (id: string, n: number, s: Shot[]) => write(path.join(episodeDir(id, n), "shot-list.csv"), shotsToCsv(s));
export const saveStoryboard = (id: string, n: number, p: StoryboardPanel[]) => writeJson(path.join(episodeDir(id, n), "storyboard.json"), p);
export const savePrompts = (id: string, n: number, p: ShotPrompt[]) => writeJson(path.join(episodeDir(id, n), "prompts.json"), p);
export const saveLog = (id: string, n: number, rows: PromptLogRow[]) => write(path.join(episodeDir(id, n), "prompt-log.csv"), logToCsv(rows));
export const saveEdl = (id: string, n: number, rows: EdlRow[]) => write(path.join(episodeDir(id, n), "edit-decision-list.csv"), edlToCsv(rows));

export function setEpisodeStatus(id: string, n: number, status: "planned" | "scripted" | "generated" | "cut") {
  const season = loadSeason(id);
  const order = ["planned", "scripted", "generated", "cut"];
  const e = season.episodes.find((x) => x.n === n);
  if (e && order.indexOf(status) > order.indexOf(e.status)) {
    e.status = status;
    saveSeason(id, season);
  }
}

export { write as writeTextFile, writeJson, readText };
