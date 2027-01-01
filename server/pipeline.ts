// The episode pipeline: arc row -> beat sheet -> script -> shot list -> five-part prompts ->
// generation jobs -> Prompt Log -> edit decision list -> export pack.
// Every writing step sends the story so far, then runs the result through the course rules.
import fs from "node:fs";
import path from "node:path";
import { storySoFar } from "../shared/continuity";
import { plannedLine } from "../shared/flow";
import * as D from "../shared/draft";
import { resolutionOf, shapeOf } from "../shared/frame";
import { isCard } from "../shared/scenes";
import { panelImagePrompt, referencePictures } from "../shared/studio";
import { scriptTitle } from "../shared/kinds";
import { DISCLOSURE_ROW, SHEET_ASPECT, backplatePrompt, buildPrompt, changedParts, characterSheetPrompt, missingIdentity, resolveCharacter, resolveLocation, promptText, attachmentsFor } from "../shared/prompt";
import * as R from "../shared/rules";
import { forKind, kindOf, isDrama } from "../shared/kinds";
import type { ArcEpisode, BatchEstimate, Beat, CheckResult, EdlRow, JobPlan, PromptLogRow, PromptParts, ReferenceView, Script, Series, Shot, ShotPrompt } from "../shared/types";
import { PROMPT_PART_LABELS, pad2 } from "../shared/types";
import { log, redact } from "./env";
import { media, writer } from "./providers/registry";
import type { MediaJob } from "./providers/types";
import { MOCK_WRITER_REPLY } from "./providers/writing/mock";
import * as W from "./workspace";

export const ctx = (id: string, n: number) => {
  const series = W.loadSeries(id);
  const arc = W.loadSeason(id).episodes;
  const planned = plannedLine(series, arc.find((e) => e.n === n));
  return { series, arc, context: storySoFar(series, arc, W.loadContinuity(id), n) + (planned ? `\n${planned}` : "") };
};

/** Ask the chosen writer; the mock writer answers with the deterministic draft. */
export async function ask<T>(series: Series, brief: string, read: (json: unknown) => T, draft: () => T, check?: (value: T) => CheckResult): Promise<{ value: T; by: string }> {
  const w = writer(series.providers.writing);
  if (!(await w.available())) throw new Error(`${w.label} is not available on this machine. Pick another writer in Settings.`);
  log(`[write] ${w.id}: ${brief.split("TASK:")[1]?.split("\n")[0]?.trim() ?? "step"}`);
  const text = await w.write({ system: D.writerSystem(series), prompt: brief });
  if (text === MOCK_WRITER_REPLY) return { value: draft(), by: w.label };
  const value = read(D.extractJson(text));
  const broken = check?.(value).checks.filter((c) => !c.ok && c.level !== "advice") ?? [];
  if (!broken.length) return { value, by: w.label };
  // The writer broke a course rule: show it which one, once. Keep the first answer if the second is no better.
  try {
    const again = await w.write({ system: D.writerSystem(series), prompt: `${brief}\n\nYOUR LAST ANSWER: ${text}\n\nIT BREAKS THESE RULES: ${broken.map((c) => c.rule + (c.detail ? ` (${c.detail})` : "")).join("; ")}. Correct only what is needed and send the whole JSON again.` });
    const fixed = read(D.extractJson(again));
    if (check!(fixed).checks.filter((c) => !c.ok && c.level !== "advice").length < broken.length) return { value: fixed, by: w.label };
  } catch (e) {
    log(`[write] the correction failed: ${e instanceof Error ? e.message : e}`);
  }
  return { value, by: w.label };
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
  return { arc: merged, check: forKind(R.checkArc(merged, count, series.series_question), kindOf(series)), by };
}

// ------------------------------------------------------------------ beats, script, shots
function arcRow(arc: ArcEpisode[], n: number): ArcEpisode {
  const row = arc.find((e) => e.n === n);
  if (!row || !row.hook.trim()) throw new Error(`Episode ${n} is not planned yet. Fill in the episode plan first.`);
  return row;
}

export async function generateBeats(id: string, n: number) {
  const { series, arc, context } = ctx(id, n);
  const row = arcRow(arc, n);
  const check = (v: Beat[]) => forKind(R.checkBeats(v, series.format.episode_length_sec, series.format.hook_deadline_sec), kindOf(series));
  const { value, by } = await ask(series, D.beatsBrief(series, row, context), D.readBeats, () => D.draftBeats(series, row), check);
  W.saveBeats(id, n, value);
  return { beats: value, check: check(value), by };
}

export async function generateScript(id: string, n: number) {
  const { series, arc, context } = ctx(id, n);
  const row = arcRow(arc, n);
  const beats = W.loadEpisode(id, n).beats;
  if (!beats.length) throw new Error("Write the outline first.");
  const title = scriptTitle(series, n, row.title);
  const check = (v: Script) => forKind(R.checkScript(v, series.format.episode_length_sec, kindOf(series)), kindOf(series));
  const { value, by } = await ask(series, D.scriptBrief(series, row, beats, context), (j) => D.readScript(j, title), () => D.draftScript(series, row, beats), check);
  W.saveScript(id, n, value);
  W.setEpisodeStatus(id, n, "scripted");
  return { script: value, check: check(value), by };
}

export async function generateShots(id: string, n: number) {
  const { series, arc, context } = ctx(id, n);
  const row = arcRow(arc, n);
  const ep = W.loadEpisode(id, n);
  if (!ep.beats.length) throw new Error("Write the outline first.");
  const check = (v: Shot[]) => forKind(R.checkShots(v, series.format.episode_length_sec, series.format.hook_deadline_sec, kindOf(series)), kindOf(series));
  const { value, by } = await ask(series, D.shotsBrief(series, row, ep.beats, ep.script, context), D.readShots, () => D.draftShots(series, row, ep.beats, ep.script), check);
  W.saveShots(id, n, value);
  return { shots: value, check: check(value), by };
}

/** Saving a hand-edited shot list applies the same rule the writers get: readable text goes to the editor. */
export function saveShotsChecked(id: string, n: number, shots: Shot[]) {
  const series = W.loadSeries(id);
  const forced = R.forceEditorForText(shots.map((s, i) => ({ ...s, shot: i + 1 })));
  W.saveShots(id, n, forced.shots);
  return { shots: forced.shots, forced_to_editor: forced.changed, check: forKind(R.checkShots(forced.shots, series.format.episode_length_sec, series.format.hook_deadline_sec, kindOf(series)), kindOf(series)) };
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

/**
 * The series got a new shape: rewrite the shape in prompts that were never filmed, in extra views that
 * have no picture and in the edit settings. A filmed shot keeps its prompt, because the clip really was made in the old shape.
 */
export function reshape(id: string, before: string) {
  const series = W.loadSeries(id);
  const [from, to] = [shapeOf(before).words, shapeOf(series.format.aspect_ratio).words];
  const turn = <T extends { reference_set?: ReferenceView[] }>(x: T): T => (x.reference_set ? { ...x, reference_set: x.reference_set.map((v) => (v.image ? v : { ...v, prompt: v.prompt.replace(from, to) })) } : x);
  if (from !== to) W.saveSeries({ ...series, characters: series.characters.map(turn), locations: series.locations.map(turn) });
  for (const { n } of W.loadSeason(id).episodes) {
    const ep = W.loadEpisode(id, n);
    if (ep.prompts.length) W.savePrompts(id, n, ep.prompts.map((p) => (ep.log.some((r) => r.shot === String(p.shot)) ? p : { ...p, parts: { ...p.parts, shot_type: p.parts.shot_type.includes(from) ? p.parts.shot_type.replace(from, to) : `${p.parts.shot_type}, ${to}` } })));
    if (ep.edl.length) W.saveEdl(id, n, ep.edl.map((r) => (r.shot === "META:export" ? { ...r, reason_for_the_cut: exportSetting(series) } : r)));
  }
}

/** Pictures drawn after the prompts were written: add them to prompts that have no version yet. */
export function attachReferences(series: Series, n: number) {
  const ep = W.loadEpisode(series.id, n);
  W.savePrompts(
    series.id,
    n,
    ep.prompts.map((p) => {
      const shot = ep.shots.find((s) => s.shot === p.shot);
      return !shot || ep.log.some((r) => r.shot === String(p.shot)) ? p : { ...p, references: buildPrompt(series, shot).references };
    }),
  );
}

/** A sheet or a place picture changed: every episode's unfilmed prompts pick it up. */
function attachEverywhere(id: string) {
  const series = W.loadSeries(id);
  for (const { n } of W.loadSeason(id).episodes) if (W.loadEpisode(id, n).prompts.length) attachReferences(series, n);
}

/** Write an added picture beside the others. An earlier one is kept. Returns its path in the series folder. */
function keepPicture(id: string, base: string, ext: string, data: Buffer): string {
  fs.mkdirSync(path.dirname(W.inside(id, base)), { recursive: true });
  let i = 1;
  while (["png", "jpg", "webp"].some((x) => fs.existsSync(W.inside(id, `${base}-${i}.${x}`)))) i++;
  const rel = `${base}-${i}.${ext}`;
  fs.writeFileSync(W.inside(id, rel), data);
  return rel;
}

/** A picture made by hand (in Muse, ChatGPT or any other tool) for the character set or the location set. View 1, 2, ... is an extra view; 0 is the main picture. */
export function addPicture(id: string, kind: "char" | "place", key: string, ext: string, data: Buffer, view = 0) {
  const series = W.loadSeries(id);
  const x = (kind === "char" ? series.characters : series.locations).find((y) => y.id === key);
  if (!x) throw new Error(kind === "char" ? "There is no such character." : "There is no such place.");
  if (view && !x.reference_set?.[view - 1]) throw new Error("There is no such extra view.");
  const safe = key.replace(/[^\w-]+/g, "-");
  const rel = keepPicture(id, `refs/${view ? `${kind === "char" ? "view" : "place"}-${safe}-${view}` : `${kind === "char" ? "char" : "bg"}-${safe}`}-added`, ext, data);
  const setView = <T extends { reference_set?: ReferenceView[] }>(y: T): T => ({ ...y, reference_set: y.reference_set!.map((v, j) => (j === view - 1 ? { ...v, image: rel } : v)) });
  W.saveSeries(
    kind === "char"
      ? { ...series, characters: series.characters.map((c) => (c.id !== key ? c : view ? setView(c) : { ...c, reference_image: rel })) }
      : { ...series, locations: series.locations.map((l) => (l.id !== key ? l : view ? setView(l) : { ...l, backplate: rel })) },
  );
  if (!view) attachEverywhere(id);
}

/** A picture made by hand for one shot. It becomes the storyboard frame, which the edit uses when the shot is not filmed. */
export function addFrame(id: string, n: number, shot: number, ext: string, data: Buffer) {
  const ep = W.loadEpisode(id, n);
  const s = ep.shots.find((x) => x.shot === shot);
  if (!s || isCard(s)) throw new Error("This shot takes no picture.");
  if (!ep.storyboard.some((p) => p.shot === shot)) throw new Error("Write the storyboard first, then add its pictures.");
  const folder = path.relative(W.seriesDir(id), W.episodeDir(id, n)).split(path.sep).join("/");
  const rel = keepPicture(id, `${folder}/assets/board-${pad2(shot)}-added`, ext, data);
  W.saveStoryboard(id, n, ep.storyboard.map((p) => (p.shot === shot ? { ...p, image: rel } : p)));
}

/** A clip made elsewhere (Muse, Higgsfield, ChatGPT) from the copied prompt becomes the next version of its shot. */
export function addClip(id: string, n: number, shot: number, tool: string, ext: string, data: Buffer) {
  const series = W.loadSeries(id);
  const ep = W.loadEpisode(id, n);
  const p = ep.prompts.find((x) => x.shot === shot);
  if (!p) throw new Error(`Shot ${shot} has no prompt yet.`);
  const v = ep.log.filter((r) => r.shot === String(shot)).length + 1;
  const rel = `assets/shot-${pad2(shot)}-v${v}.${ext}`;
  const file = path.join(W.episodeDir(id, n), rel);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, data);
  const rows = [...ep.log, { shot: String(shot), version: String(v), tool: `${tool} video (prompt pasted by hand)`, prompt: promptText(series, p, ep.shots.find((s) => s.shot === shot), ep.script, (f) => fs.existsSync(W.inside(id, f))), result_vs_script: "", change_made: v > 1 ? p.pending_change ?? "new take, same prompt" : "", accepted: "", asset: rel }];
  W.saveLog(id, n, ensureDisclosure(ensureRefRows(id, n, rows), n, series));
  W.savePrompts(id, n, ep.prompts.map((x) => (x.shot === shot ? { ...x, pending_change: undefined, generated_parts: x.parts } : x)));
  W.setEpisodeStatus(id, n, "generated");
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
export type Scope = "refs" | "views" | "sets" | "board" | "shots" | "voices";
interface Planned extends JobPlan {
  job: MediaJob;
  logShot: string; // "" = not a Prompt Log item (storyboard frames, extra reference views)
  version: number;
  change: string;
  after?: (file: string) => void;
}

function plan(id: string, n: number, scope: Scope, only?: string[]): Planned[] {
  const series = W.loadSeries(id);
  const ep = W.loadEpisode(id, n);
  const dir = W.seriesDir(id);
  const onDisk = (file: string) => fs.existsSync(W.inside(id, file));
  const assets = path.join(W.episodeDir(id, n), "assets");
  const versions = (key: string) => ep.log.filter((r) => r.shot === key).length;
  const out: Planned[] = [];
  const rel = (file: string) => path.relative(dir, file).split(path.sep).join("/");
  const aspect = series.format.aspect_ratio || "9:16";
  // A mock placeholder is not a real picture: once a real image tool is chosen, it counts as missing.
  const have = (file: string) => !!file && fs.existsSync(path.join(dir, file)) && !(series.providers.image !== "mock" && file.endsWith(".svg"));
  if (scope === "sets") {
    // Everything both sets still miss. Main pictures first: the extra views copy them, so they wait for the next batch.
    const wanted = new Set(referencePictures(series).map((r) => r.key)); // a person or place that is not described yet has nothing to draw
    const next = (s: Scope) => plan(id, n, s).filter((j) => wanted.has(j.target) && (!only || only.includes(j.target)));
    const main = next("refs");
    return main.length ? main : next("views");
  }
  // An extra view is drawn from the words its card shows, with the main picture beside it when there is one.
  const words = (key: string) => referencePictures(series, onDisk).find((r) => r.key === key);
  if (scope === "refs") {
    for (const c of series.characters) {
      const key = `char-${c.id}`;
      if (only ? !only.includes(key) : have(c.reference_image)) continue;
      const v = versions(key) + 1;
      out.push({
        kind: "image", target: key, provider: series.providers.image, seconds: 0, credits: null, note: `Character sheet: ${c.name}`, logShot: key, version: v, change: v > 1 ? "new character sheet" : "",
        job: { kind: "image", label: `Character sheet: ${c.name}`, prompt: characterSheetPrompt(series, c), references: [], seconds: 0, aspect: SHEET_ASPECT, outBase: path.join(dir, "refs", `${key}${v > 1 ? `-v${v}` : ""}`) },
        after: (file) => {
          const s = W.loadSeries(id);
          W.saveSeries({ ...s, characters: s.characters.map((x) => (x.id === c.id ? { ...x, reference_image: path.relative(dir, file).split(path.sep).join("/") } : x)) });
        },
      });
    }
    for (const l of series.locations) {
      const key = `bg-${l.id}`;
      if (only ? !only.includes(key) : have(l.backplate)) continue;
      const v = versions(key) + 1;
      out.push({
        kind: "image", target: key, provider: series.providers.image, seconds: 0, credits: null, note: `Background: ${l.name}`, logShot: key, version: v, change: v > 1 ? "new backplate" : "",
        job: { kind: "image", label: `Background: ${l.name}`, prompt: backplatePrompt(series, l), references: [], seconds: 0, aspect, outBase: path.join(dir, "refs", `${key}${v > 1 ? `-v${v}` : ""}`) },
        after: (file) => {
          const s = W.loadSeries(id);
          W.saveSeries({ ...s, locations: s.locations.map((x) => (x.id === l.id ? { ...x, backplate: path.relative(dir, file).split(path.sep).join("/") } : x)) });
        },
      });
    }
  } else if (scope === "views") {
    for (const c of series.characters) {
      (c.reference_set ?? []).forEach((view, i) => {
        const key = `view-${c.id}-${i + 1}`;
        if (only ? !only.includes(key) && !only.includes(`char-${c.id}`) : have(view.image)) return;
        const sheet = have(c.reference_image) && !c.reference_image.endsWith(".svg") ? [W.inside(id, c.reference_image)] : [];
        out.push({
          kind: "image", target: key, provider: series.providers.image, seconds: 0, credits: null, note: `${c.name}: ${view.view}`, logShot: "", version: 1, change: "",
          job: { kind: "image", label: `${c.name}: ${view.view}`, prompt: words(key)?.text ?? view.prompt, references: sheet, seconds: 0, aspect, outBase: path.join(dir, "refs", `${key}-${Date.now().toString(36)}`) },
          after: (file) => {
            const s = W.loadSeries(id);
            W.saveSeries({ ...s, characters: s.characters.map((x) => (x.id === c.id ? { ...x, reference_set: (x.reference_set ?? []).map((v, j) => (j === i ? { ...v, image: rel(file) } : v)) } : x)) });
          },
        });
      });
    }
    for (const l of series.locations) {
      (l.reference_set ?? []).forEach((view, i) => {
        const key = `place-${l.id}-${i + 1}`;
        if (only ? !only.includes(key) && !only.includes(`bg-${l.id}`) : have(view.image)) return;
        const main = have(l.backplate) && !l.backplate.endsWith(".svg") ? [W.inside(id, l.backplate)] : [];
        out.push({
          kind: "image", target: key, provider: series.providers.image, seconds: 0, credits: null, note: `${l.name}: ${view.view}`, logShot: "", version: 1, change: "",
          job: { kind: "image", label: `${l.name}: ${view.view}`, prompt: words(key)?.text ?? view.prompt, references: main, seconds: 0, aspect, outBase: path.join(dir, "refs", `${key}-${Date.now().toString(36)}`) },
          after: (file) => {
            const s = W.loadSeries(id);
            W.saveSeries({ ...s, locations: s.locations.map((x) => (x.id === l.id ? { ...x, reference_set: (x.reference_set ?? []).map((v, j) => (j === i ? { ...v, image: rel(file) } : v)) } : x)) });
          },
        });
      });
    }
  } else if (scope === "board") {
    for (const panel of ep.storyboard) {
      const key = `board-${panel.shot}`;
      const shot = ep.shots.find((s) => s.shot === panel.shot);
      if (!shot || isCard(shot) || (only ? !only.includes(key) : have(panel.image))) continue; // a card is words on black: nothing to draw
      const c = resolveCharacter(shot, series.characters);
      const loc = resolveLocation(shot, series.locations);
      // Only real pictures are useful as references; mock cards are not.
      const references = [c?.reference_image, loc?.backplate].filter((r): r is string => !!r && /\.(png|jpe?g|webp)$/i.test(r) && have(r)).map((r) => W.inside(id, r));
      out.push({
        kind: "image", target: key, provider: series.providers.image, seconds: 0, credits: null, note: `Storyboard frame: shot ${panel.shot}`, logShot: "", version: 1, change: "",
        job: { kind: "image", label: `Storyboard frame ${panel.shot}`, prompt: panelImagePrompt(series, shot, panel, references.length > 0), references, seconds: 0, aspect, outBase: path.join(assets, `board-${pad2(panel.shot)}-${Date.now().toString(36)}`) },
        after: (file) => W.saveStoryboard(id, n, W.loadEpisode(id, n).storyboard.map((x) => (x.shot === panel.shot ? { ...x, image: rel(file) } : x))),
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
        job: { kind: "video", label: `Shot ${p.shot} v${v}`, prompt: promptText(series, p, ep.shots.find((s) => s.shot === p.shot), ep.script, onDisk), references: attachmentsFor(series, p, onDisk).filter((x) => x.image).map((x) => W.inside(id, x.path)), seconds: p.duration_sec, aspect, outBase: path.join(assets, `shot-${pad2(p.shot)}-v${v}`) },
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
  const all = plan(id, n, scope, only);
  // "Everything missing" is often more than one run allows: take what fits and say how many are left.
  const jobs = scope === "sets" ? all.slice(0, settings.max_jobs_per_run) : all;
  let later = 0;
  if (scope === "sets") {
    const batch = new Set(all.map((j) => j.target));
    const described = new Set(referencePictures(W.loadSeries(id)).map((r) => r.key));
    later = all.length - jobs.length + plan(id, n, "views").filter((j) => described.has(j.target) && !batch.has(j.target) && (!only || only.includes(j.target))).length;
  }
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
  else if (paid && unknown) blocked ||= "The provider could not quote a cost for this batch, so it will not run. Check that you are signed in to the provider. For a site connected with your own key, enter what one second costs there under Video platforms.";
  else if (paid && total > settings.max_credits_per_run) blocked ||= `This batch costs about ${total} credits. The cap is ${settings.max_credits_per_run} per run.`;
  return {
    token: tokenFor(jobs, total), jobs: jobs.map(({ kind, target, provider, seconds, credits, note }) => ({ kind, target, provider, seconds, credits, note })), ...(later && { later }),
    total_credits: total, unknown_cost: unknown, paid, allowed: !blocked, blocked_reason: blocked, cap_jobs: settings.max_jobs_per_run, cap_credits: settings.max_credits_per_run, planned: jobs,
  };
}

function ensureDisclosure(rows: PromptLogRow[], n: number, series: Series): PromptLogRow[] {
  const rest = rows.filter((r) => r.shot.toUpperCase() !== "DISCLOSURE");
  const old = rows.find((r) => r.shot.toUpperCase() === "DISCLOSURE");
  return [...rest, old ?? { shot: "DISCLOSURE", version: "", tool: "", prompt: DISCLOSURE_ROW(n, series.format.platforms, isDrama(series)), result_vs_script: "", change_made: "", accepted: "", asset: "" }];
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
      if (!j.logShot) {
        results.push({ target: j.target, ok: true, file: rel });
        continue;
      }
      const rows = W.loadEpisode(id, n).log;
      rows.push({ shot: j.logShot, version: String(j.version), tool: r.tool, prompt: j.job.prompt, result_vs_script: "", change_made: j.change, accepted: "", asset: rel });
      W.saveLog(id, n, ensureDisclosure(scope === "shots" ? ensureRefRows(id, n, rows) : rows, n, series));
      results.push({ target: j.target, ok: true, file: rel });
    } catch (e) {
      results.push({ target: j.target, ok: false, error: redact(e instanceof Error ? e.message : String(e)) });
    }
  }
  if ((scope === "refs" || scope === "sets") && results.some((r) => r.ok)) attachEverywhere(id);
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
];
const exportSetting = (series: Series) => `${resolutionOf(shapeOf(series.format.aspect_ratio))} 30fps mp4`;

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
  const meta: EdlRow[] = [...EDL_META, ["export", exportSetting(W.loadSeries(id))] as [string, string]].map(([k, v]) => ({ shot: `META:${k}`, in_sec: "", out_sec: "", length_sec: "", reason_for_the_cut: old.get(`META:${k}`)?.reason_for_the_cut || v, continuity_fix: "" }));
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
  if (ep.script) out.push(R.checkScript(ep.script, L, kindOf(series)));
  if (ep.shots.length) out.push(R.checkShots(ep.shots, L, h, kindOf(series)));
  if (ep.log.length) out.push(R.checkPromptLog(ep.log, series.characters, series.format.aspect_ratio, kindOf(series)));
  if (ep.edl.length) out.push(R.checkEdl(ep.edl, L, h, series.format.aspect_ratio));
  return out.map((c) => forKind(c, kindOf(series)));
}

export type { Beat, Script };
