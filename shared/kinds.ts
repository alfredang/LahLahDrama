// What the project is. A micro drama series is the default and follows every course rule; a series file
// without a kind is one. The other kinds keep the rules that make a clip work (one action per shot,
// 10 seconds at most, words on screen made in the editor) and turn the drama rules into tips.
import type { CheckResult, Series } from "./types";

export type KindId = "drama" | "advert" | "explainer" | "short-film" | "social";
export interface Kind {
  id: KindId;
  label: string;
  noun: string; // "You are the director of this advert"
  unit: "episode" | "video";
  about: string;
  count: number; // the starting values in the New project window
  length: number;
  aspect: string;
  range: [min: number, max: number]; // seconds each
  parts: string; // what the five parts of the outline do, for the writer
}
const PARTS = "hook = the first image, setup = the problem or the subject, turn = the answer or the main idea, escalation = the proof or the steps, cliffhanger = the closing message";
export const KINDS: Kind[] = [
  { id: "drama", label: "Micro drama series", noun: "micro drama", unit: "episode", about: "Short episodes, each ending on an open question.", count: 12, length: 60, aspect: "9:16", range: [45, 180], parts: "" },
  { id: "advert", label: "Advert", noun: "advert", unit: "video", about: "One product, one message, one thing to do next.", count: 1, length: 30, aspect: "9:16", range: [10, 180], parts: `${PARTS} and what to do next` },
  { id: "explainer", label: "Explainer or training video", noun: "explainer video", unit: "video", about: "One idea or one task, shown step by step.", count: 1, length: 90, aspect: "16:9", range: [10, 600], parts: `${PARTS} and what to remember` },
  { id: "short-film", label: "Short film", noun: "short film", unit: "video", about: "One complete story with an ending.", count: 1, length: 180, aspect: "16:9", range: [10, 600], parts: `${PARTS}, which ends the story` },
  { id: "social", label: "Social video", noun: "social video", unit: "video", about: "One quick idea for TikTok, Reels or Shorts.", count: 1, length: 30, aspect: "9:16", range: [10, 180], parts: PARTS },
];
export const findKind = (id: unknown): Kind => KINDS.find((k) => k.id === id) ?? KINDS[0];
export const kindOf = (series: Pick<Series, "kind">): Kind => findKind(series.kind);
export const isDrama = (series: Pick<Series, "kind">) => kindOf(series).id === "drama";
/** "Episode" or "Video", for headings. */
export const Unit = (series: Pick<Series, "kind">) => (kindOf(series).unit === "episode" ? "Episode" : "Video");

export const scriptTitle = (series: Pick<Series, "kind" | "title">, n: number, title: string) => `${series.title.toUpperCase()} · ${Unit(series).toUpperCase()} ${n} · ${title.toUpperCase()}`;

const DROP = /tension|stakes|three characters|cliffhanger is a fake-out|cliffhanger repeats|near-copies|open question|pays off the series question|lead and an opponent|release_cadence|the shape is vertical|every row has a value|end card typed|two or more versions/;
const TIP = /logline|a hook, a turn and a cliffhanger|five beats|the hook|hook_deadline|first line waits|spoken words|words or fewer|shot 1 is|imply or editor|continuity fix|questions from earlier/;
/** The same result, read for this kind of project. A micro drama comes back untouched. */
export function forKind(r: CheckResult, kind: Kind): CheckResult {
  if (kind.id === "drama") return r;
  const checks = r.checks.filter((c) => !DROP.test(c.rule)).map((c) => ({ ...c, ...(TIP.test(c.rule) && { level: "advice" as const }), rule: c.rule.replace(/episode(?!_)/g, "video") }));
  const bad = checks.filter((c) => !c.ok && c.level !== "advice").length;
  return { ...r, checks, ok: bad === 0, summary: bad ? `${bad} rule(s) to fix` : r.ok ? r.summary : `${r.name.toUpperCase()} OK` };
}
