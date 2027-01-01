// Generate a whole series from a rough idea: bible, season arc, then scenes (beats), script, shots,
// storyboard and prompts for every episode, then pictures, then video.
// - It resumes: anything already written is skipped, so Stop, a crash or a closed app loses nothing.
// - Paid video is quoted shot by shot and the run WAITS. Nothing is filmed until the user confirms
//   how many shots and the exact total; each shot then goes through the normal estimate/token gate.
import path from "node:path";
import fs from "node:fs";
import { findKind } from "../shared/kinds";
import type { AutopilotOptions, AutopilotRun } from "../shared/types";
import { log, redact } from "./env";
import { exportPack } from "./exportPack";
import * as P from "./pipeline";
import { higgsfieldCredits } from "./providers/media/higgsfield";
import { MEDIA } from "./providers/registry";
import { newSeries } from "./sample";
import * as S from "./studio";
import * as W from "./workspace";

const live = new Map<string, AutopilotRun>();
const stops = new Set<string>();
const file = (id: string) => path.join(W.seriesDir(id), "autopilot.json");
const PARALLEL = 3; // episodes written side by side: each depends on the season arc, not on its neighbours

class Stopped extends Error {}

export function autopilotStatus(id: string): AutopilotRun | null {
  const run = live.get(id);
  if (run) return run;
  if (!fs.existsSync(file(id))) return null;
  const saved = JSON.parse(fs.readFileSync(file(id), "utf8")) as AutopilotRun;
  // Left over from an earlier session: nothing is running now, but it can continue.
  return saved.status === "running" || saved.status === "confirm" ? { ...saved, status: "stopped", stage: "Stopped when the app closed", quote: undefined } : saved;
}

const save = (id: string, run: AutopilotRun) => {
  live.set(id, run);
  W.writeJson(file(id), run);
};

export function cleanOptions(q: Record<string, unknown>): AutopilotOptions {
  const int = (v: unknown, lo: number, hi: number, d: number) => (Number.isFinite(Number(v)) && Number(v) ? Math.max(lo, Math.min(hi, Math.round(Number(v)))) : d);
  const episodes = int(q.episodes, 1, 100, 6);
  const video = String(q.video ?? "none");
  return {
    idea: String(q.idea ?? "").trim().slice(0, 4000),
    episodes,
    produce: int(q.produce, 1, episodes, episodes),
    sheets: q.sheets === true,
    frames: q.frames === true,
    video: ["mock", "seedance-2.5", "higgsfield-mcp", "paste"].includes(video) ? (video as AutopilotOptions["video"]) : "none",
  };
}

/** Make the series folder and start. Returns the new series id straight away. */
export function startNew(q: Record<string, unknown>): string {
  const o = cleanOptions(q);
  if (o.idea.length < 10) throw new Error("Describe your storyline in a sentence or two.");
  const typed = String(q.title ?? "").trim();
  const kind = findKind(q.kind);
  const length = Math.max(kind.range[0], Math.min(kind.range[1], Math.round(Number(q.length) || kind.length)));
  const s = newSeries(typed || o.idea.split(/\s+/).slice(0, 5).join(" "), o.episodes, length, String(q.aspect ?? "") || kind.aspect, kind.id);
  const writing = String(q.writing || s.providers.writing);
  if (writing === "mock") throw new Error("Pick Claude Code or Codex as the writer: the practice writer cannot invent a story.");
  const genre = String(q.genre ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  W.saveSeries({ ...s, ...(genre && { genre }), brief: o.idea, providers: { ...s.providers, writing, video: o.video === "none" || o.video === "paste" ? s.providers.video : o.video } });
  start(s.id, o, !typed);
  return s.id;
}

export function resume(id: string) {
  const old = autopilotStatus(id);
  if (!old) throw new Error("There is nothing to continue for this series.");
  if (old.status === "running" || old.status === "confirm") throw new Error("This series is already being generated.");
  start(id, old.options, !W.loadSeries(id).characters.some((c) => c.name));
}

export function stop(id: string) {
  const run = live.get(id);
  if (!run) return;
  if (run.status === "running") {
    stops.add(id);
    save(id, { ...run, stage: "Stopping after the current step" });
  } else if (run.status === "confirm") save(id, { ...run, status: "done", stage: "Written. Video was not filmed.", quote: undefined });
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

function start(id: string, options: AutopilotOptions, nameIt: boolean) {
  const total = 2 + options.produce * 5 + (options.sheets ? 1 : 0) + (options.frames ? options.produce : 0) + (options.video === "mock" ? options.produce : options.video === "none" || options.video === "paste" ? 0 : 1);
  stops.delete(id);
  save(id, { status: "running", options, stage: "Starting", done: 0, total, notes: [], started: new Date().toISOString() });
  guard(id, () => write(id, options, nameIt));
}

/** Run in the background and turn whatever happens into a status the page can show. */
function guard(id: string, work: () => Promise<void>) {
  work()
    .catch((e) => {
      const run = live.get(id)!;
      const message = redact(e instanceof Error ? e.message : String(e));
      save(id, e instanceof Stopped ? { ...run, status: "stopped", stage: "Stopped. Continue any time: finished work is kept." } : { ...run, status: "failed", stage: message });
      if (!(e instanceof Stopped)) log(`[autopilot] ${message}`);
    })
    .finally(() => stops.delete(id));
}

const check = (id: string) => {
  if (stops.has(id)) throw new Stopped();
};
const note = (id: string, text: string) => save(id, { ...live.get(id)!, notes: [...live.get(id)!.notes, text].slice(-40) });
async function step(id: string, stage: string, needed: boolean, fn: () => Promise<unknown>) {
  check(id);
  if (needed) {
    save(id, { ...live.get(id)!, stage });
    try {
      await fn();
    } catch (e) {
      check(id);
      log(`[autopilot] ${stage}: ${e instanceof Error ? e.message : e}. Trying once more.`);
      await fn(); // a writer sometimes returns broken JSON; one retry is enough to tell a slip from a fault
    }
  }
  save(id, { ...live.get(id)!, done: live.get(id)!.done + 1 });
}

async function write(id: string, o: AutopilotOptions, nameIt: boolean) {
  await step(id, "Creating the characters, places and series question", !W.loadSeries(id).characters.some((c) => c.name.trim()), () => S.generateBible(id, o.idea, nameIt));
  const planned = W.loadSeason(id).episodes.filter((e) => e.hook.trim()).length;
  await step(id, `Planning ${plural(o.episodes, "episode")}`, planned < o.episodes, () => P.generateArc(id, o.episodes, true));

  const queue = Array.from({ length: o.produce }, (_, i) => i + 1);
  let failure: unknown = null;
  await Promise.all(
    Array.from({ length: PARALLEL }, async () => {
      for (let n = queue.shift(); n !== undefined && !failure; n = queue.shift()) {
        const ep = n;
        const now = () => W.loadEpisode(id, ep);
        try {
          await step(id, `Episode ${ep}: writing the scenes`, !now().beats.length, () => P.generateBeats(id, ep));
          await step(id, `Episode ${ep}: writing the script`, !now().script, () => P.generateScript(id, ep));
          await step(id, `Episode ${ep}: breaking it into shots`, !now().shots.length, () => P.generateShots(id, ep));
          await step(id, `Episode ${ep}: storyboarding`, !now().storyboard.length, () => S.generateStoryboard(id, ep));
          await step(id, `Episode ${ep}: writing the video prompts`, !now().prompts.length, async () => (P.buildPrompts(id, ep), S.polishPrompts(id, ep)));
        } catch (e) {
          failure ??= e;
        }
      }
    }),
  );
  if (failure) throw failure;

  // Prompts for the extra views of every person and place, ready to draw or paste. Drawing them is the user's choice.
  S.draftSets(id);
  if (o.sheets) {
    await step(id, "Drawing the character sheets and places", true, () => batch(id, 1, "refs"));
    // Prompts were written before the pictures existed: attach them now.
    const series = W.loadSeries(id);
    for (let n = 1; n <= o.produce; n++) P.attachReferences(series, n);
  }
  if (o.frames) for (let n = 1; n <= o.produce; n++) await step(id, `Episode ${n}: drawing the storyboard frames`, true, () => batch(id, n, "board"));

  if (o.video === "mock") {
    for (let n = 1; n <= o.produce; n++)
      await step(id, `Episode ${n}: making placeholder clips`, true, async () => {
        await batch(id, n, "shots");
        await cut(id, n);
      });
    return finish(id, "Done. The clips are placeholders: pick a video tool to film for real.");
  }
  if (o.video === "none") return finish(id, "Done. Every episode is written.");
  if (o.video === "paste") return finish(id, "Written. Open Prompts, copy each prompt into Meta Muse, Higgsfield or ChatGPT, and add the clips under Film the shots.");
  await quote(id, o);
}

const finish = (id: string, stage: string) => {
  const run = live.get(id)!;
  save(id, { ...run, status: "done", stage, done: run.total, quote: undefined });
};
async function cut(id: string, n: number) {
  P.buildEdl(id, n);
  await exportPack(id, n);
}

/** A free or plan-based batch, in pieces that respect the per-run job cap. */
async function batch(id: string, n: number, scope: "refs" | "board" | "shots") {
  const cap = W.getSettings().max_jobs_per_run;
  const all = (await P.estimate(id, n, scope)).jobs.map((j) => j.target);
  for (let i = 0; i < all.length; i += cap) {
    check(id);
    const only = all.slice(i, i + cap);
    const est = await P.estimate(id, n, scope, only);
    if (est.paid) throw new Error("The image tool spends credits, so it does not run by itself. Pick Codex for images, or draw them from Character Set, Location Set and Storyboard.");
    const r = await P.generate(id, n, scope, est.token, only);
    r.results.filter((x) => !x.ok).forEach((x) => note(id, `${x.target}: ${x.error}`));
  }
}

// ------------------------------------------------------------------ paid video: quote, wait, film
async function quote(id: string, o: AutopilotOptions) {
  save(id, { ...live.get(id)!, stage: "Asking Higgsfield what the video costs" });
  const settings = W.getSettings();
  const provider = MEDIA.video.find((m) => m.id === o.video)!;
  if (!settings.allow_paid) throw new Error("Everything is written. Paid generation is switched off: switch it on under the gear icon, then press Continue to film.");
  if (!(await provider.available())) throw new Error(`Everything is written. ${provider.label} is not signed in yet: connect it under the gear icon, then press Continue to film.`);
  const s = W.loadSeries(id);
  if (s.providers.video !== o.video) W.saveSeries({ ...s, providers: { ...s.providers, video: o.video } });
  const shots: { episode: number; shot: number; credits: number }[] = [];
  const price = new Map<number, number>(); // the price depends on length only, so ask once per length
  for (let n = 1; n <= o.produce; n++) {
    const ep = W.loadEpisode(id, n);
    for (const p of ep.prompts.filter((x) => !ep.log.some((r) => r.shot === String(x.shot)))) {
      check(id);
      if (!price.has(p.duration_sec)) {
        const est = await P.estimate(id, n, "shots", [String(p.shot)]);
        if (est.unknown_cost) throw new Error("Everything is written, but Higgsfield could not quote the video. Check that the Higgsfield CLI is signed in (higgsfield auth login), then press Continue.");
        price.set(p.duration_sec, est.total_credits);
      }
      shots.push({ episode: n, shot: p.shot, credits: price.get(p.duration_sec)! });
    }
  }
  if (!shots.length) return finish(id, "Done. Every shot already has a clip.");
  save(id, { ...live.get(id)!, status: "confirm", stage: "Written. Confirm the video cost to start filming.", quote: { shots, balance: await higgsfieldCredits(), cap: settings.max_credits_per_run } });
}

/** The user confirmed the first `count` shots at exactly `credits` in total. */
export function film(id: string, count: number, credits: number) {
  const run = live.get(id);
  if (!run || run.status !== "confirm" || !run.quote) throw new Error("There is no quote to confirm. Press Continue to get a new one.");
  const chosen = run.quote.shots.slice(0, count);
  const total = chosen.reduce((t, s) => t + s.credits, 0);
  if (!chosen.length || total !== credits) throw new Error("The quote changed. Check the total again.");
  const cap = W.getSettings().max_credits_per_run;
  if (total > cap) throw new Error(`That is ${total} credits. Your cap is ${cap} per run: film fewer shots, or raise the cap under the gear icon.`);
  if (run.quote.balance !== null && total > run.quote.balance) throw new Error(`That is ${total} credits and you have ${run.quote.balance}. Film fewer shots.`);
  save(id, { ...run, status: "running", stage: "Filming", quote: undefined });
  guard(id, async () => {
    let failed = 0;
    for (const [i, s] of chosen.entries()) {
      check(id);
      save(id, { ...live.get(id)!, stage: `Filming shot ${s.shot} of episode ${s.episode} (${i + 1} of ${chosen.length})` });
      const only = [String(s.shot)];
      const est = await P.estimate(id, s.episode, "shots", only);
      if (est.unknown_cost || est.total_credits > s.credits) throw new Error(`Shot ${s.shot} of episode ${s.episode} now costs more than you confirmed, so filming stopped.`);
      const [r] = (await P.generate(id, s.episode, "shots", est.token, only)).results;
      if (!r.ok) {
        note(id, `Episode ${s.episode} shot ${s.shot}: ${r.error}`);
        // Two failures in a row point at the account or the tool, not the shot: stop before spending more.
        if (++failed >= 2) throw new Error(`Filming stopped after two failures. ${r.error}`);
      } else failed = 0;
    }
    for (const n of new Set(chosen.map((s) => s.episode))) await cut(id, n);
    finish(id, `Filmed ${plural(chosen.length, "shot")}. Watch the rough cut under Edit and publish.`);
  });
}
