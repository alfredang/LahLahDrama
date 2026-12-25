// The course's checker rules (format_check, arc_check, shot_check, prompt_log_check, edit_check),
// rewritten as pure functions and stretched from six episodes to a long series.
// Every rule returns PASS or FAIL with a plain reason, so the app can show them beside the table.
import type { ArcEpisode, Beat, Character, Check, CheckResult, EdlRow, FormatSheet, Logline, PromptLogRow, Script, Series, Shot } from "./types";
import { findShape, resolutionOf, shapeOf } from "./frame";
import { forKind, type Kind, kindOf, KINDS } from "./kinds";

const result = (name: string, okWord: string, checks: Check[]): CheckResult => {
  const bad = checks.filter((c) => !c.ok && c.level !== "advice").length;
  return { name, checks, ok: bad === 0, summary: bad === 0 ? `${okWord} OK` : `${bad} rule(s) to fix` };
};
const words = (s: string) => s.trim().split(/\s+/).filter(Boolean);
const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9 ]+/g, " ").replace(/\s+/g, " ").trim();

// ------------------------------------------------------------------ format sheet (Lab 1)
export function checkFormat(f: FormatSheet, kind: Kind = KINDS[0]): CheckResult {
  const cap = (f.caption_style || "").toLowerCase();
  const cad = f.release_cadence || "";
  const chosen = findShape(f.aspect_ratio);
  const shape = shapeOf(f.aspect_ratio);
  const values = Object.values(f).map((v) => String(v ?? "").trim());
  return result("Format sheet", "FORMAT", [
    { rule: "aspect_ratio is 9:16, 16:9, 1:1 or 4:5", ok: !!chosen },
    { rule: `resolution is ${resolutionOf(shape)}`, ok: (f.resolution || "").replace(/\s/g, "").toLowerCase() === resolutionOf(shape) },
    kind.id === "drama"
      ? { rule: "episode_length_sec is 45 to 180", ok: f.episode_length_sec >= 45 && f.episode_length_sec <= 180 }
      : { rule: `each video is ${kind.range[0]} to ${kind.range[1]} seconds`, ok: f.episode_length_sec >= kind.range[0] && f.episode_length_sec <= kind.range[1] },
    kind.id === "drama" ? { rule: "episode_count is 5 to 100", ok: f.episode_count >= 5 && f.episode_count <= 100 } : { rule: "there are 1 to 100 videos", ok: f.episode_count >= 1 && f.episode_count <= 100 },
    { rule: "hook_deadline_sec is 3 or less", ok: f.hook_deadline_sec > 0 && f.hook_deadline_sec <= 3 },
    { rule: "captions are burned in, inside the safe zone", ok: cap.includes("safe zone") && cap.includes("burn") },
    { rule: "release_cadence names a pattern and a time", ok: /\d/.test(cad) && words(cad).length >= 3 },
    { rule: "the shape is vertical 9:16, as the course, TikTok, Reels and Shorts expect", ok: shape.id === "9:16", level: "advice" },
    { rule: "every row has a value", ok: values.every((v) => v !== "" && v !== "0" && v !== "NaN") },
  ]);
}

// ------------------------------------------------------------------ logline and characters (Lab 2)
export function checkBible(logline: Logline, characters: Character[], kind: Kind = KINDS[0]): CheckResult {
  const n = words(logline.text).length;
  const roles = new Set(characters.map((c) => c.role));
  return result("Series bible", "BIBLE", [
    { rule: "logline present, 35 words or fewer", ok: n > 0 && n <= 35, detail: `${n} words` },
    {
      rule: "logline has four parts: event, flawed lead, goal with a deadline, what is lost",
      ok: [logline.event, logline.lead, logline.goal, logline.loss].every((p) => p.trim()),
    },
    {
      rule: "three characters or more, each with want, obstacle and flaw",
      ok: characters.length >= 3 && characters.every((c) => c.name.trim() && c.want.trim() && c.obstacle.trim() && c.flaw.trim()),
    },
    { rule: "there is a lead and an opponent", ok: roles.has("lead") && roles.has("opponent") },
    {
      rule: "every character has identity words that never change",
      ok: (characters.length > 0 || kind.id !== "drama") && characters.every((c) => c.identity.filter((w) => w.trim()).length >= 2),
      detail: "two or more per character; the course uses four",
    },
  ]);
}

// ------------------------------------------------------------------ season arc (Lab 2, any length)
export const FAKE_OUT = ["dream", "prank", "joke", "it was nothing", "just kidding", "imagined"];

function jaccard(a: string, b: string) {
  const A = new Set(norm(a).split(" ").filter((w) => w.length > 2));
  const B = new Set(norm(b).split(" ").filter((w) => w.length > 2));
  if (!A.size || !B.size) return 0;
  let both = 0;
  for (const w of A) if (B.has(w)) both++;
  return both / (A.size + B.size - both);
}

export function checkArc(episodes: ArcEpisode[], expectedCount?: number, seriesQuestion = ""): CheckResult {
  const ep = [...episodes].sort((a, b) => a.n - b.n);
  const st = ep.map((e) => Number(e.stakes));
  const cliffs = ep.map((e) => norm(e.cliffhanger));
  const falls = st.map((s, i) => (i > 0 && s < st[i - 1] ? ep[i].n : 0)).filter(Boolean);
  const repeats: string[] = [];
  const near: string[] = [];
  for (let i = 0; i < cliffs.length; i++)
    for (let j = 0; j < i; j++) {
      if (!cliffs[i]) continue;
      if (cliffs[i] === cliffs[j]) repeats.push(`Ep ${ep[i].n} repeats Ep ${ep[j].n}`);
      else if (jaccard(cliffs[i], cliffs[j]) >= 0.75) near.push(`Ep ${ep[i].n} is close to Ep ${ep[j].n}`);
    }
  const fake = ep.filter((e) => FAKE_OUT.some((w) => e.cliffhanger.toLowerCase().includes(w))).map((e) => `Ep ${e.n}`);
  const noQ = ep.filter((e) => !e.open_question.trim().endsWith("?")).map((e) => `Ep ${e.n}`);
  const missing = ep.filter((e) => !(e.hook.trim() && e.turn.trim() && e.cliffhanger.trim())).map((e) => `Ep ${e.n}`);
  const gaps = ep.map((e, i) => (e.n !== i + 1 ? i + 1 : 0)).filter(Boolean);
  const last = ep[ep.length - 1];
  // Long series: a run of episodes at the same stakes level reads as a flat stretch.
  let run = 1,
    longest = 1;
  for (let i = 1; i < st.length; i++) {
    run = st[i] === st[i - 1] ? run + 1 : 1;
    longest = Math.max(longest, run);
  }
  const flatLimit = Math.max(3, Math.ceil(ep.length / 4));
  const count = expectedCount ?? ep.length;
  return result("Season arc", "ARC", [
    {
      rule: `the arc has ${count} episodes, numbered 1 to ${count}`,
      ok: ep.length === count && ep.length > 0 && gaps.length === 0,
      detail: ep.length !== count ? `${ep.length} rows` : gaps.length ? `check row ${gaps[0]}` : undefined,
    },
    { rule: "every episode has a hook, a turn and a cliffhanger", ok: ep.length > 0 && missing.length === 0, detail: missing.join(", ") || undefined },
    {
      rule: "stakes are 1 to 5 and never fall",
      ok: st.length > 0 && st.every((s) => Number.isInteger(s) && s >= 1 && s <= 5) && falls.length === 0,
      detail: falls.length ? `stakes fall at Ep ${falls.join(", Ep ")}` : undefined,
    },
    { rule: "no cliffhanger repeats an earlier one", ok: cliffs.every(Boolean) && repeats.length === 0, detail: repeats.join("; ") || undefined },
    { rule: "no cliffhanger is a fake-out (dream, prank, joke)", ok: fake.length === 0, detail: fake.join(", ") || undefined },
    { rule: "every episode leaves an open question", ok: ep.length > 0 && noQ.length === 0, detail: noQ.join(", ") || undefined },
    {
      rule: "the last episode pays off the series question",
      ok: !!last && last.payoff.trim().length > 0 && seriesQuestion.trim().endsWith("?"),
      detail: !seriesQuestion.trim().endsWith("?") ? "write the series question in the bible first" : last && !last.payoff.trim() ? `fill in the payoff for Ep ${last.n}` : undefined,
    },
    { rule: "the last episode reaches the highest stakes", ok: st.length > 0 && st[st.length - 1] === Math.max(...st), level: "advice" },
    { rule: `no flat stretch longer than ${flatLimit} episodes at one stakes level`, ok: longest <= flatLimit, detail: `longest stretch: ${longest}`, level: "advice" },
    { rule: "no two cliffhangers are near-copies", ok: near.length === 0, detail: near.slice(0, 4).join("; ") || undefined, level: "advice" },
  ]);
}

// ------------------------------------------------------------------ beat sheet and script (Lab 3)
export const BEAT_ORDER = ["hook", "setup", "turn", "escalation", "cliffhanger"];
/** The course: about 90 spoken words in 60 seconds. A narrated advert or explainer runs at talking speed. */
export const wordLimit = (lengthSec: number, kind: Kind = KINDS[0]) => Math.round(lengthSec * (kind.id === "drama" || kind.id === "short-film" ? 1.5 : 2.3));
export const LINE_WORD_LIMIT = 12;

export function checkBeats(beats: Beat[], lengthSec: number, hookDeadline = 3): CheckResult {
  const names = beats.map((b) => b.beat.trim().toLowerCase());
  const first = beats[0];
  const last = beats[beats.length - 1];
  return result("Beat sheet", "BEATS", [
    { rule: "five beats in order: hook, setup, turn, escalation, cliffhanger", ok: BEAT_ORDER.every((b, i) => names[i] === b) && names.length === 5 },
    { rule: `the hook ends by second ${hookDeadline}`, ok: !!first && first.start_sec === 0 && first.end_sec <= hookDeadline },
    { rule: "beats run in order with no gaps", ok: beats.length > 0 && beats.every((b, i) => i === 0 || Math.abs(b.start_sec - beats[i - 1].end_sec) < 0.01) },
    { rule: `the episode ends within 5 seconds of ${lengthSec}`, ok: !!last && Math.abs(last.end_sec - lengthSec) <= 5 },
    { rule: "the turn lands in the first half", ok: beats.some((b) => b.beat.trim().toLowerCase() === "turn" && b.start_sec <= lengthSec / 2), level: "advice" },
    { rule: "every beat says what happens", ok: beats.length > 0 && beats.every((b) => b.what_happens.trim()) },
  ]);
}

export const spokenWords = (script: Script | null) =>
  (script?.lines ?? []).filter((l) => l.kind === "VO" || l.kind === "DIALOGUE").reduce((n, l) => n + words(l.text).length, 0);

export function checkScript(script: Script | null, lengthSec: number, kind: Kind = KINDS[0]): CheckResult {
  const lines = script?.lines ?? [];
  const spoken = lines.filter((l) => l.kind === "VO" || l.kind === "DIALOGUE");
  const total = spokenWords(script);
  const limit = wordLimit(lengthSec, kind);
  const long = spoken.filter((l) => words(l.text).length > LINE_WORD_LIMIT).map((l) => `${fmtTime(l.time_sec)} (${words(l.text).length})`);
  const order = lines.every((l, i) => i === 0 || l.time_sec >= lines[i - 1].time_sec);
  return result("Script", "SCRIPT", [
    { rule: `spoken words: ${limit} or fewer for a ${lengthSec}-second episode`, ok: spoken.length > 0 && total <= limit, detail: `${total} words` },
    { rule: `every line is ${LINE_WORD_LIMIT} words or fewer`, ok: long.length === 0, detail: long.join(", ") || undefined },
    { rule: "lines run in time order, inside the episode", ok: lines.length > 0 && order && lines.every((l) => l.time_sec >= 0 && l.time_sec <= lengthSec + 5) },
    { rule: "the episode ends on an end card typed in the editor", ok: lines.some((l) => l.kind === "END CARD"), level: "advice" },
    { rule: "the first line waits for the hook image", ok: spoken.length > 0 && spoken[0].time_sec >= 1, level: "advice" },
  ]);
}

// ------------------------------------------------------------------ shot list (Lab 3)
export const TEXT_RE = /notice|sign\b|readable|typed|title card|end card|phone screen|waveform|caption/i;
const MULTI_RE = /\band then\b|\bthen\b|;/i;
const TWO_RE = /\btwo-shot\b|\bboth\b|\btogether\b/i;
export const MAX_SHOT_SEC = 10;

/** Readable text is the editor's job. Returns the shots with coverage forced to "editor" and which ones changed. */
export function forceEditorForText(shots: Shot[]): { shots: Shot[]; changed: number[] } {
  const changed: number[] = [];
  const out = shots.map((s) => {
    if (TEXT_RE.test(`${s.subject} ${s.action}`) && s.coverage !== "editor") {
      changed.push(s.shot);
      return { ...s, coverage: "editor" as const };
    }
    return s;
  });
  return { shots: out, changed };
}

/** The course range for a micro drama. Other kinds may cut faster, down to 3 seconds a shot on average. */
export function shotCountRange(lengthSec: number, kind: Kind = KINDS[0]): [number, number] {
  const lo = Math.ceil(lengthSec / MAX_SHOT_SEC);
  return [lo, Math.max(lo, Math.round(lengthSec / (kind.id === "drama" ? 7.5 : 3)))];
}

export function checkShots(shots: Shot[], lengthSec: number, hookDeadline = 3, kind: Kind = KINDS[0]): CheckResult {
  const lens = shots.map((s) => s.end_sec - s.start_sec);
  const total = lens.reduce((a, b) => a + b, 0);
  const [lo, hi] = shotCountRange(lengthSec, kind);
  const cov = shots.map((s) => s.coverage);
  const multi = shots.filter((s) => !s.action.trim() || MULTI_RE.test(s.action) || TWO_RE.test(`${s.subject} ${s.action}`)).map((s) => s.shot);
  const text = shots.filter((s) => TEXT_RE.test(`${s.subject} ${s.action}`) && s.coverage !== "editor").map((s) => s.shot);
  const long = shots.filter((_, i) => !(lens[i] > 0 && lens[i] <= MAX_SHOT_SEC)).map((s) => s.shot);
  return result("Shot list", "SHOT LIST", [
    {
      rule: `${lo} to ${hi} shots, total ${lengthSec - 5} to ${lengthSec + 5} seconds`,
      ok: shots.length >= lo && shots.length <= hi && total >= lengthSec - 5 && total <= lengthSec + 5,
      detail: `${shots.length} shots, ${Math.round(total)} s`,
    },
    { rule: `shot 1 is ${hookDeadline} seconds or less`, ok: lens.length > 0 && lens[0] > 0 && lens[0] <= hookDeadline },
    { rule: `no shot is longer than ${MAX_SHOT_SEC} seconds`, ok: lens.length > 0 && long.length === 0, detail: long.length ? `shot ${long.join(", ")}` : undefined },
    { rule: "each shot has one action and one character", ok: shots.length > 0 && multi.length === 0, detail: multi.length ? `shot ${multi.join(", ")}` : undefined },
    { rule: "readable text is coverage = editor", ok: text.length === 0, detail: text.length ? `shot ${text.join(", ")}` : undefined },
    {
      rule: "at least one shot is imply or editor",
      ok: cov.some((c) => c === "imply" || c === "editor") && cov.every((c) => ["generate", "imply", "editor"].includes(c)),
    },
    { rule: "shots run in order with no gaps", ok: shots.every((s, i) => i === 0 || Math.abs(s.start_sec - shots[i - 1].end_sec) < 0.01) },
  ]);
}

// ------------------------------------------------------------------ prompt log (Lab 4)
export const FIVE_PARTS = ["SHOT TYPE", "SUBJECT", "ACTION", "LIGHTING", "STYLE"];

export function checkPromptLog(rows: PromptLogRow[], characters: Character[] = [], aspect = "9:16", kind: Kind = KINDS[0]): CheckResult {
  const shape = shapeOf(aspect);
  const disc = rows.filter((r) => r.shot.trim().toUpperCase() === "DISCLOSURE");
  const work = rows.filter((r) => r.shot.trim().toUpperCase() !== "DISCLOSURE" && r.prompt.trim());
  const video = work.filter((r) => r.tool.toLowerCase().includes("video"));
  const by = new Map<string, PromptLogRow[]>();
  for (const r of work) by.set(r.shot.trim(), [...(by.get(r.shot.trim()) ?? []), r]);
  const groups = [...by.values()];
  const noChange = groups.flatMap((rs) => rs.slice(1).filter((r) => !r.change_made.trim()).map((r) => `${r.shot} v${r.version}`));
  const badAccept = [...by.entries()].filter(([, rs]) => rs.filter((r) => r.accepted.trim().toLowerCase() === "yes").length !== 1).map(([s]) => s);
  const unjudged = work.filter((r) => !r.result_vs_script.trim()).map((r) => `${r.shot} v${r.version}`);
  // Identity words: a video prompt that shows a bible character must carry that character's words verbatim.
  const drift: string[] = [];
  for (const r of video)
    for (const c of characters) {
      const here = c.identity.filter((w) => w.trim() && r.prompt.includes(w));
      if (here.length > 0 && here.length < c.identity.filter((w) => w.trim()).length) drift.push(`${r.shot} v${r.version}: ${c.name}`);
    }
  return result("Prompt log", "PROMPT LOG", [
    kind.id !== "drama" ? { rule: "at least one filmed shot is logged", ok: video.length > 0 } : { rule: "a character sheet and at least 3 video shots are logged", ok: [...by.keys()].some((s) => s.toLowerCase().includes("char")) && new Set(video.map((r) => r.shot)).size >= 3 },
    { rule: "every video prompt names shot type, subject, action, lighting and style", ok: video.length > 0 && video.every((r) => FIVE_PARTS.every((p) => r.prompt.toUpperCase().includes(p))) },
    { rule: `every video prompt asks for ${shape.words}`, ok: video.length > 0 && video.every((r) => r.prompt.includes(shape.id)) },
    { rule: "every later version records the ONE change made", ok: noChange.length === 0, detail: noChange.join(", ") || undefined },
    { rule: "every result is judged against the script", ok: unjudged.length === 0, detail: unjudged.slice(0, 8).join(", ") || undefined },
    { rule: "each shot has exactly one accepted version", ok: badAccept.length === 0, detail: badAccept.length ? `check ${badAccept.slice(0, 8).join(", ")}` : undefined },
    { rule: "the disclosure row is filled in", ok: disc.length > 0 && disc[0].prompt.toLowerCase().includes("label") },
    { rule: "identity words are never reworded", ok: drift.length === 0, detail: drift.slice(0, 6).join("; ") || undefined, level: "advice" },
    { rule: "at least one shot has two or more versions", ok: groups.some((rs) => rs.length >= 2), level: "advice", detail: "the course assesses one refinement" },
  ]);
}

// ------------------------------------------------------------------ edit decision list (Lab 5)
export function checkEdl(rows: EdlRow[], lengthSec: number, hookDeadline = 3, aspect = "9:16"): CheckResult {
  const size = resolutionOf(shapeOf(aspect));
  const meta: Record<string, string> = {};
  for (const r of rows) if (r.shot.startsWith("META:")) meta[r.shot.slice(5).trim()] = r.reason_for_the_cut.trim().toLowerCase();
  const cuts = rows.filter((r) => !r.shot.startsWith("META:") && r.in_sec.trim() !== "");
  const lens = cuts.map((r) => (Number(r.out_sec) || 0) - (Number(r.in_sec) || 0));
  const total = lens.reduce((a, b) => a + b, 0);
  const num = (k: string) => {
    const m = /-?\d+(\.\d+)?/.exec(meta[k] ?? "");
    return m ? Number(m[0]) : null;
  };
  const peak = num("dialogue_peak_db");
  const music = num("music_below_dialogue_db");
  return result("Edit decision list", "EDIT", [
    { rule: `total length is ${lengthSec - 5} to ${lengthSec + 5} seconds`, ok: total >= lengthSec - 5 && total <= lengthSec + 5, detail: `${Math.round(total)} s` },
    { rule: `the hook shot is ${hookDeadline} seconds or less`, ok: lens.length > 0 && lens[0] > 0 && lens[0] <= hookDeadline },
    { rule: "no shot is longer than 10 seconds; average under 8", ok: lens.length > 0 && Math.max(...lens) <= 10 && total / lens.length < 8 },
    { rule: "every cut has a reason", ok: cuts.length > 0 && cuts.every((r) => r.reason_for_the_cut.trim()) },
    { rule: "at least one continuity fix is logged", ok: cuts.some((r) => r.continuity_fix.trim()) },
    { rule: "captions are inside the safe zone", ok: (meta["captions_in_safe_zone"] ?? "").startsWith("y") },
    { rule: "dialogue peaks near -6 dB; music 12 to 18 dB below", ok: peak !== null && peak >= -9 && peak <= -3 && music !== null && music >= 12 && music <= 18 },
    { rule: `export is ${size} MP4`, ok: (meta["export"] ?? "").replace(/ x /g, "x").includes(size) && (meta["export"] ?? "").includes("mp4") },
  ]);
}

// ------------------------------------------------------------------ the whole series at a glance
export function checkSeries(series: Series, arc: ArcEpisode[]): CheckResult[] {
  const kind = kindOf(series);
  return [checkFormat(series.format, kind), checkBible(series.logline, series.characters, kind), checkArc(arc, series.format.episode_count, series.series_question)].map((c) => forKind(c, kind));
}

export function fmtTime(sec: number) {
  const s = Math.max(0, Math.round(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
