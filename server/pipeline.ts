// The episode pipeline: arc row -> beat sheet -> script -> shot list -> five-part prompts ->
// generation jobs -> Prompt Log -> edit decision list -> export pack.
// Every writing step sends the story so far, then runs the result through the course rules.
import fs from "node:fs";
import path from "node:path";
import { storySoFar } from "../shared/continuity";
import * as D from "../shared/draft";
import { DISCLOSURE_ROW, backplatePrompt, buildPrompt, changedParts, characterSheetPrompt, missingIdentity, renderPrompt } from "../shared/prompt";
import * as R from "../shared/rules";
import type { ArcEpisode, BatchEstimate, Beat, CheckResult, EdlRow, JobPlan, PromptLogRow, PromptParts, Script, Series, Shot, ShotPrompt } from "../shared/types";
import { PROMPT_PART_LABELS, pad2 } from "../shared/types";
import { log, redact } from "./env";
import { media, writer } from "./providers/registry";
import type { MediaJob } from "./providers/types";
import { MOCK_WRITER_REPLY } from "./providers/writing/mock";
import * as W from "./workspace";

const ctx = (id: string, n: number) => {
  const series = W.loadSeries(id);
  const arc = W.loadSeason(id).episodes;
  return { series, arc, context: storySoFar(series, arc, W.loadContinuity(id), n) };
};

/** Ask the chosen writer; the mock writer answers with the deterministic draft. */
async function ask<T>(series: Series, brief: string, read: (json: unknown) => T, draft: () => T): Promise<{ value: T; by: string }> {
  const w = writer(series.providers.writing);
  if (!(await w.available())) throw new Error(`${w.label} is not available on this machine. Pick another writer in Settings.`);
  log(`[write] ${w.id}: ${brief.split("TASK:")[1]?.split("\n")[0]?.trim() ?? "step"}`);
  const text = await w.write({ system: D.WRITER_SYSTEM, prompt: brief });
  if (text === MOCK_WRITER_REPLY) return { value: draft(), by: w.label };
  return { value: read(D.extractJson(text)), by: w.label };
}

// ------------------------------------------------------------------ season arc
export async function generateArc(id: string, count: number, keepExisting: boolean): Promise<{ arc: ArcEpisode[]; check: CheckResult; by: string }> {
  if (!Number.isInteger(count) || count < 1 || count > 100) throw new Error("Choose 1 to 100 episodes.");
  const { series, arc, context } = ctx(id, 1);
  const keep = keepExisting ? arc.filter((e) => e.n <= count && e.hook.trim()) : [];
  const { value, by } = await ask(series, D.arcBrief(series, count, context, keep), D.readArc, () => D.draftArc(series, count, keep));
  // Rows the writer was told to keep stay exactly as they were, whatever it sent back.
  const merged = Array.from({ length: count }, (_, i) => keep.find((e) => e.n === i + 1) ?? { ...(value.find((e) => e.n === i + 1) ?? D.draftArc(series, count, keep)[i]), n: i + 1 });
  W.saveSeason(id, { episodes: merged });
  if (series.format.episode_count !== count) W.saveSeries({ ...series, format: { ...series.format, episode_count: count } });
  return { arc: merged, check: R.checkArc(merged, count, series.series_question), by };
}

// ------------------------------------------------------------------ beats, script, shots
function arcRow(arc: ArcEpisode[], n: number): ArcEpisode {
  const row = arc.find((e) => e.n === n);
  if (!row || !row.hook.trim()) throw new Error(`Episode ${n} has no arc row yet. Plan the season first.`);
  return row;
}

export async function generateBeats(id: string, n: number) {
  const { series, arc, context } = ctx(id, n);
  const row = arcRow(arc, n);
  const { value, by } = await ask(series, D.beatsBrief(series, row, context), D.readBeats, () => D.draftBeats(series, row));
  W.saveBeats(id, n, value);
  return { beats: value, check: R.checkBeats(value, series.format.episode_length_sec, series.format.hook_deadline_sec), by };
}

export async function generateScript(id: string, n: number) {
  const { series, arc, context } = ctx(id, n);
  const row = arcRow(arc, n);
  const beats = W.loadEpisode(id, n).beats;
  if (!beats.length) throw new Error("Write the beat sheet first.");
  const title = `${series.title.toUpperCase()} · EPISODE ${n} · ${row.title.toUpperCase()}`;
  const { value, by } = await ask(series, D.scriptBrief(series, row, beats, context), (j) => D.readScript(j, title), () => D.draftScript(series, row, beats));
  W.saveScript(id, n, value);
  W.setEpisodeStatus(id, n, "scripted");
  return { script: value, check: R.checkScript(value, series.format.episode_length_sec), by };
}

export async function generateShots(id: string, n: number) {
  const { series, arc, context } = ctx(id, n);
  const row = arcRow(arc, n);
  const ep = W.loadEpisode(id, n);
  if (!ep.beats.length) throw new Error("Write the beat sheet first.");
  const { value, by } = await ask(series, D.shotsBrief(series, row, ep.beats, ep.script, context), D.readShots, () => D.draftShots(series, row, ep.beats, ep.script));
  W.saveShots(id, n, value);
  return { shots: value, check: R.checkShots(value, series.format.episode_length_sec, series.format.hook_deadline_sec), by };
}

/** Saving a hand-edited shot list applies the same rule the writers get: readable text goes to the editor. */
export function saveShotsChecked(id: string, n: number, shots: Shot[]) {
  const series = W.loadSeries(id);
  const forced = R.forceEditorForText(shots.map((s, i) => ({ ...s, shot: i + 1 })));
  W.saveShots(id, n, forced.shots);
  return { shots: forced.shots, forced_to_editor: forced.changed, check: R.checkShots(forced.shots, series.format.episode_length_sec, series.format.hook_deadline_sec) };
}

// ------------------------------------------------------------------ prompts
export function buildPrompts(id: string, n: number): { prompts: ShotPrompt[]; kept: number[] } {
  const series = W.loadSeries(id);
  const ep = W.loadEpisode(id, n);
  if (!ep.shots.length) throw new Error("Write the shot list first.");
  const versions = (shot: number) => ep.log.filter((r) => r.shot === String(shot)).length;
  const kept: number[] = [];
  const prompts = ep.shots
    .filter((s) => s.coverage === "generate")
    .map((s) => {
      const old = ep.prompts.find((p) => p.shot === s.shot);
      // A shot that already has generated versions keeps its prompt: changing it is a refinement, one part at a time.
      if (old && versions(s.shot) > 0) {
        kept.push(s.shot);
        return old;
      }
      return buildPrompt(series, s);
    });
  W.savePrompts(id, n, prompts);
  return { prompts, kept };
}

/** One change per refinement: exactly one labelled part may differ, and identity words must survive. */
export function refinePrompt(id: string, n: number, shot: number, part: keyof PromptParts, value: string): ShotPrompt {
  const series = W.loadSeries(id);
  const ep = W.loadEpisode(id, n);
  const p = ep.prompts.find((x) => x.shot === shot);
  if (!p) throw new Error(`Shot ${shot} has no prompt yet.`);
  const label = PROMPT_PART_LABELS.find(([k]) => k === part)?.[1];
  if (!label) throw new Error("Pick one part of the prompt to change.");
  const lastRow = ep.log.filter((r) => r.shot === String(shot)).pop();
  if (!lastRow) throw new Error(`Generate version 1 of shot ${shot} before you refine it.`);
  const next: PromptParts = { ...p.parts, [part]: value.trim() };
  // Compare with the last GENERATED version, so a second edit before generating cannot sneak in a second change.
  const generated = p.generated_parts ?? p.parts;
  const diff = changedParts(generated, next);
  if (diff.length === 0) throw new Error("Nothing changed. Change one part of the prompt.");
  if (diff.length > 1) throw new Error(`One change per version. You have changed ${diff.join(" and ")} since the last version: undo one of them.`);
  const lost = missingIdentity(next, series.characters.find((c) => c.id === p.character));
  if (lost.length) throw new Error(`Keep the identity words exactly as they are: ${lost.join(", ")}.`);
  const updated: ShotPrompt = { ...p, parts: next, pending_change: `${label}: ${value.trim()}`, generated_parts: generated };
  W.savePrompts(id, n, ep.prompts.map((x) => (x.shot === shot ? updated : x)));
  return updated;
}

// ------------------------------------------------------------------ generation jobs, behind a cost confirmation
export type Scope = "refs" | "shots" | "voices";
interface Planned extends JobPlan {
  job: MediaJob;
  logShot: string;
  version: number;
  change: string;
  after?: (file: string) => void;
}

function plan(id: string, n: number, scope: Scope, only?: string[]): Planned[] {
  const series = W.loadSeries(id);
  const ep = W.loadEpisode(id, n);
  const dir = W.seriesDir(id);
  const assets = path.join(W.episodeDir(id, n), "assets");
  const versions = (key: string) => ep.log.filter((r) => r.shot === key).length;
  const out: Planned[] = [];
  const aspect = series.format.aspect_ratio || "9:16";
  if (scope === "refs") {
    for (const c of series.characters) {
      const key = `char-${c.id}`;
      if (only ? !only.includes(key) : !!c.reference_image && fs.existsSync(path.join(dir, c.reference_image))) continue;
      const v = versions(key) + 1;
      out.push({
        kind: "image", target: key, provider: series.providers.image, seconds: 0, credits: null, note: `Character sheet: ${c.name}`, logShot: key, version: v, change: v > 1 ? "new character sheet" : "",
        job: { kind: "image", label: `Character sheet: ${c.name}`, prompt: characterSheetPrompt(series, c), references: [], seconds: 0, aspect, outBase: path.join(dir, "refs", `${key}${v > 1 ? `-v${v}` : ""}`) },
        after: (file) => {
          const s = W.loadSeries(id);
          W.saveSeries({ ...s, characters: s.characters.map((x) => (x.id === c.id ? { ...x, reference_image: path.relative(dir, file).split(path.sep).join("/") } : x)) });
        },
      });
    }
    for (const l of series.locations) {
      const key = `bg-${l.id}`;
      if (only ? !only.includes(key) : !!l.backplate && fs.existsSync(path.join(dir, l.backplate))) continue;
      const v = versions(key) + 1;
      out.push({
        kind: "image", target: key, provider: series.providers.image, seconds: 0, credits: null, note: `Backplate: ${l.name}`, logShot: key, version: v, change: v > 1 ? "new backplate" : "",
        job: { kind: "image", label: `Backplate: ${l.name}`, prompt: backplatePrompt(series, l), references: [], seconds: 0, aspect, outBase: path.join(dir, "refs", `${key}${v > 1 ? `-v${v}` : ""}`) },
        after: (file) => {
          const s = W.loadSeries(id);
          W.saveSeries({ ...s, locations: s.locations.map((x) => (x.id === l.id ? { ...x, backplate: path.relative(dir, file).split(path.sep).join("/") } : x)) });
        },
      });
    }
  } else if (scope === "shots") {
    for (const p of ep.prompts) {
      const key = String(p.shot);
      const rows = ep.log.filter((r) => r.shot === key);
      if (only ? !only.includes(key) : rows.length > 0) continue; // by default only shots with no version yet
      const v = rows.length + 1;
      if (v > 1 && !p.pending_change) throw new Error(`Shot ${p.shot}: change ONE part of the prompt before you generate version ${v}.`);
      out.push({
        kind: "video", target: key, provider: series.providers.video, seconds: p.duration_sec, credits: null, note: `Shot ${p.shot} v${v}, ${p.duration_sec} s`, logShot: key, version: v, change: v > 1 ? p.pending_change ?? "" : "",
        job: { kind: "video", label: `Shot ${p.shot} v${v}`, prompt: renderPrompt(p.parts), references: p.references.map((r) => W.inside(id, r)), seconds: p.duration_sec, aspect, outBase: path.join(assets, `shot-${pad2(p.shot)}-v${v}`) },
        after: () => {
          const cur = W.loadEpisode(id, n).prompts;
          W.savePrompts(id, n, cur.map((x) => (x.shot === p.shot ? { ...x, pending_change: undefined, generated_parts: x.parts } : x)));
        },
      });
    }
  } else {
    const spoken = (ep.script?.lines ?? []).filter((l) => l.kind === "VO" || l.kind === "DIALOGUE");
    const speakers = [...new Set(spoken.map((l) => l.speaker.split(",")[0].trim()).filter(Boolean))];
    for (const who of speakers) {
      const key = `voice-${who.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
      const rows = ep.log.filter((r) => r.shot === key);
      if (only ? !only.includes(key) : rows.length > 0) continue;
      const c = series.characters.find((x) => x.name.toLowerCase().startsWith(who.toLowerCase()));
      const text = spoken.filter((l) => l.speaker.split(",")[0].trim() === who).map((l) => l.text).join(" ");
      const v = rows.length + 1;
      out.push({
        kind: "voice", target: key, provider: series.providers.voice, seconds: Math.max(2, Math.round(text.split(/\s+/).length / 2.5)), credits: null, note: `Voice: ${who}`, logShot: key, version: v, change: v > 1 ? "new take" : "",
        job: { kind: "voice", label: `Voice: ${who}`, prompt: `${c?.voice.direction ? `${c.voice.direction}: ` : ""}'${text}'`, references: [], seconds: Math.max(2, Math.round(text.split(/\s+/).length / 2.5)), aspect, outBase: path.join(assets, `${key}${v > 1 ? `-v${v}` : ""}`), voice: { id: c?.voice.higgsfield_voice_id, type: c?.voice.higgsfield_voice_type, variant: c?.voice.higgsfield_variant } },
      });
    }
  }
  return out;
}

function tokenFor(jobs: Planned[], credits: number): string {
  const s = JSON.stringify(jobs.map((j) => [j.kind, j.target, j.provider, j.version, j.job.prompt])) + `|${credits}`;
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = (Math.imul(h, 33) ^ s.charCodeAt(i)) >>> 0;
  return `${jobs.length}-${h.toString(36)}`;
}

/** What a batch would do and cost. Nothing is generated here. */
export async function estimate(id: string, n: number, scope: Scope, only?: string[]): Promise<BatchEstimate & { planned: Planned[] }> {
  const settings = W.getSettings();
  const jobs = plan(id, n, scope, only);
  let total = 0;
  let unknown = false;
  let paid = false;
  let blocked = "";
  for (const j of jobs) {
    const p = media(j.kind, j.provider);
    paid ||= p.paid;
    if (!(await p.available())) blocked ||= `${p.label} is not available on this machine. Pick another provider in Settings.`;
    // With paid generation switched off, the paid provider is not contacted at all, not even for a quote.
    j.credits = !p.paid ? 0 : settings.allow_paid ? await p.estimate(j.job) : null;
    if (j.credits === null) unknown = true;
    else total += j.credits;
  }
  if (paid && !settings.allow_paid) blocked = "Paid generation is switched off. Switch it on in Settings when you are ready to spend credits.";
  if (!jobs.length) blocked = "Nothing to generate: every item in this batch already has a version.";
  else if (jobs.length > settings.max_jobs_per_run) blocked ||= `This batch has ${jobs.length} jobs. The cap is ${settings.max_jobs_per_run} per run: generate fewer shots, or raise the cap in Settings.`;
  else if (paid && !settings.allow_paid) blocked ||= "Paid generation is switched off. Switch it on in Settings when you are ready to spend credits.";
  else if (paid && unknown) blocked ||= "The provider could not quote a cost for this batch, so it will not run. Check that you are signed in to the provider.";
  else if (paid && total > settings.max_credits_per_run) blocked ||= `This batch costs about ${total} credits. The cap is ${settings.max_credits_per_run} per run.`;
  return {
    token: tokenFor(jobs, total), jobs: jobs.map(({ kind, target, provider, seconds, credits, note }) => ({ kind, target, provider, seconds, credits, note })),
    total_credits: total, unknown_cost: unknown, paid, allowed: !blocked, blocked_reason: blocked, cap_jobs: settings.max_jobs_per_run, cap_credits: settings.max_credits_per_run, planned: jobs,
  };
}

function ensureDisclosure(rows: PromptLogRow[], n: number, platforms: string): PromptLogRow[] {
  const rest = rows.filter((r) => r.shot.toUpperCase() !== "DISCLOSURE");
  const old = rows.find((r) => r.shot.toUpperCase() === "DISCLOSURE");
  return [...rest, old ?? { shot: "DISCLOSURE", version: "", tool: "", prompt: DISCLOSURE_ROW(n, platforms), result_vs_script: "", change_made: "", accepted: "", asset: "" }];
}

/** Character sheets and backplates are made once and reused. Each episode's log still names the ones it used. */
function ensureRefRows(id: string, n: number, rows: PromptLogRow[]): PromptLogRow[] {
  const series = W.loadSeries(id);
  const used = new Set(W.loadEpisode(id, n).prompts.flatMap((p) => p.references));
  const add = (key: string, file: string, prompt: string) => {
    if (!file || !used.has(file) || rows.some((r) => r.shot === key)) return;
    rows.unshift({ shot: key, version: "1", tool: "Reused reference image", prompt, result_vs_script: "reused from the series bible: the same reference as every episode", change_made: "", accepted: "yes", asset: `../../${file}` });
  };
  for (const l of [...series.locations].reverse()) add(`bg-${l.id}`, l.backplate, backplatePrompt(series, l));
  for (const c of [...series.characters].reverse()) add(`char-${c.id}`, c.reference_image, characterSheetPrompt(series, c));
  return rows;
}

/** Run a batch. The caller must echo the token from estimate(), which proves they saw this exact batch and its cost. */
export async function generate(id: string, n: number, scope: Scope, token: string, only?: string[]) {
  const est = await estimate(id, n, scope, only);
  if (!est.allowed) throw new Error(est.blocked_reason);
  if (est.token !== token) throw new Error("The batch changed since you confirmed it. Check the cost again.");
  const series = W.loadSeries(id);
  const results: { target: string; ok: boolean; file?: string; error?: string }[] = [];
  for (const j of est.planned) {
    const p = media(j.kind, j.provider);
    try {
      log(`[generate] ${p.id} ${j.note}`);
      const r = await p.generate(j.job);
      j.after?.(r.file);
      const rel = path.relative(W.episodeDir(id, n), r.file).split(path.sep).join("/");
      const rows = W.loadEpisode(id, n).log;
      rows.push({ shot: j.logShot, version: String(j.version), tool: r.tool, prompt: j.job.prompt, result_vs_script: "", change_made: j.change, accepted: "", asset: rel });
      W.saveLog(id, n, ensureDisclosure(scope === "shots" ? ensureRefRows(id, n, rows) : rows, n, series.format.platforms));
      results.push({ target: j.target, ok: true, file: rel });
    } catch (e) {
      results.push({ target: j.target, ok: false, error: redact(e instanceof Error ? e.message : String(e)) });
    }
  }
  if (scope === "shots" && results.some((r) => r.ok)) W.setEpisodeStatus(id, n, "generated");
  return { results, spent_credits_estimate: est.total_credits };
}

/** Judge a version against the script. Accepting one version un-accepts the others of the same shot. */
export function judge(id: string, n: number, shot: string, version: string, result: string, accepted: boolean) {
  const rows = W.loadEpisode(id, n).log;
  const row = rows.find((r) => r.shot === shot && r.version === version);
  if (!row) throw new Error("That version is not in the Prompt Log.");
  if (!result.trim()) throw new Error("Say how the result compares with the script before you accept or reject it.");
  row.result_vs_script = result.trim();
  if (accepted) for (const r of rows) if (r.shot === shot && r.accepted.toLowerCase() === "yes") r.accepted = "no";
  row.accepted = accepted ? "yes" : "no";
  W.saveLog(id, n, rows);
  return rows;
}

// ------------------------------------------------------------------ edit decision list
export const EDL_META: [string, string][] = [
  ["captions_in_safe_zone", "yes"],
  ["dialogue_peak_db", "-6"],
  ["music_below_dialogue_db", "15"],
  ["export", "1080x1920 30fps mp4"],
];

export function buildEdl(id: string, n: number): EdlRow[] {
  const ep = W.loadEpisode(id, n);
  if (!ep.shots.length) throw new Error("Write the shot list first.");
  const old = new Map(ep.edl.map((r) => [r.shot, r]));
  const beatOf = (s: Shot) => ep.beats.find((b) => s.start_sec >= b.start_sec && s.start_sec < b.end_sec);
  const cuts: EdlRow[] = ep.shots.map((s) => {
    const prev = old.get(String(s.shot));
    const b = beatOf(s);
    return {
      shot: String(s.shot), in_sec: String(s.start_sec), out_sec: String(s.end_sec), length_sec: String(s.end_sec - s.start_sec),
      reason_for_the_cut: prev?.reason_for_the_cut || (b ? `${b.beat}: ${b.purpose || b.what_happens}` : "cut when the action is complete"),
      continuity_fix: prev?.continuity_fix ?? "",
    };
  });
  const meta: EdlRow[] = EDL_META.map(([k, v]) => ({ shot: `META:${k}`, in_sec: "", out_sec: "", length_sec: "", reason_for_the_cut: old.get(`META:${k}`)?.reason_for_the_cut || v, continuity_fix: "" }));
  const rows = [...cuts, ...meta];
  W.saveEdl(id, n, rows);
  return rows;
}

// ------------------------------------------------------------------ every check for one episode
export function episodeChecks(id: string, n: number): CheckResult[] {
  const series = W.loadSeries(id);
  const ep = W.loadEpisode(id, n);
  const L = series.format.episode_length_sec;
  const h = series.format.hook_deadline_sec;
  const out: CheckResult[] = [];
  if (ep.beats.length) out.push(R.checkBeats(ep.beats, L, h));
  if (ep.script) out.push(R.checkScript(ep.script, L));
  if (ep.shots.length) out.push(R.checkShots(ep.shots, L, h));
  if (ep.log.length) out.push(R.checkPromptLog(ep.log, series.characters));
  if (ep.edl.length) out.push(R.checkEdl(ep.edl, L, h));
  return out;
}

export type { Beat, Script };
