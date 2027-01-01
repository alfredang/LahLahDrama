// The story flow: what each episode is made of and how far along it is, worked out from the files.
// One card per episode on the flow page reads this. Pure, so the server, the page and the tests agree.
import { resolveCharacter, resolveLocation } from "./prompt";
import { isCard } from "./scenes";
import type { ArcEpisode, Episode, Series } from "./types";

export type FlowStepId = "outline" | "script" | "shots" | "storyboard" | "prompts" | "film" | "edit";
export interface FlowStep {
  id: FlowStepId;
  label: string; // the words on screen
  tab: string; // the page that does this step
  have: number;
  of: number; // 0 = nothing to count yet
  done: boolean;
}
export interface FlowShot {
  shot: number;
  seconds: number;
  framing: string;
  subject: string;
  coverage: string;
  character: string; // character id, "" when nobody from the Character Set is in it
  place: string; // location id, "" when the place is not in the Location Set
  frame: string; // storyboard picture, "" until there is one
  clip: boolean; // a filmed clip is in
}
export interface FlowEpisode {
  n: number;
  title: string;
  status: ArcEpisode["status"];
  stakes: number;
  hook: string;
  cliffhanger: string;
  open_question: string;
  seconds: number; // planned length of the shots
  cast: string[]; // character ids, in order of first appearance
  places: string[]; // location ids, in order of first appearance
  steps: FlowStep[];
  shots: FlowShot[];
  next: FlowStepId | ""; // the first step that is not done
}

const STEP_WORDS: [FlowStepId, string, string][] = [
  ["outline", "Outline", "scripts"],
  ["script", "Script", "scripts"],
  ["shots", "Shots", "shots"],
  ["storyboard", "Storyboard", "storyboard"],
  ["prompts", "Prompts", "prompts"],
  ["film", "Film", "film"],
  ["edit", "Edit", "post"],
];

/** `real` says whether a picture path is a real picture on disk (a practice placeholder is not). */
export function flowEpisode(series: Series, arc: ArcEpisode, ep: Episode, real: (rel: string) => boolean): FlowEpisode {
  const cast: string[] = [];
  const places: string[] = [];
  const add = (list: string[], id: string | undefined) => void (id && !list.includes(id) && list.push(id));
  // People who only speak still belong to the episode.
  const speaker = (who: string) => series.characters.find((c) => c.name && who.toLowerCase().startsWith(c.name.toLowerCase().split(" ")[0]))?.id;
  const shots: FlowShot[] = ep.shots.map((s) => {
    const c = resolveCharacter(s, series.characters)?.id ?? "";
    const l = resolveLocation(s, series.locations)?.id ?? "";
    add(cast, c);
    add(places, l);
    const frame = ep.storyboard.find((p) => p.shot === s.shot)?.image ?? "";
    return { shot: s.shot, seconds: Math.max(0, s.end_sec - s.start_sec), framing: s.framing, subject: s.subject, coverage: s.coverage, character: c, place: l, frame: frame && real(frame) ? frame : "", clip: s.coverage === "generate" && ep.log.some((r) => r.shot === String(s.shot) && r.accepted !== "no") };
  });
  for (const line of ep.script?.lines ?? []) if (line.kind === "VO" || line.kind === "DIALOGUE") add(cast, speaker(line.speaker));

  const toDraw = ep.shots.filter((s) => !isCard(s));
  const toFilm = ep.shots.filter((s) => s.coverage === "generate");
  const count = (id: FlowStepId): [number, number] => {
    if (id === "outline") return [ep.beats.length ? 1 : 0, 1];
    if (id === "script") return [ep.script?.lines.length ? 1 : 0, 1];
    if (id === "shots") return [ep.shots.length ? 1 : 0, 1];
    if (id === "storyboard") return [shots.filter((s) => s.frame).length, toDraw.length];
    if (id === "prompts") return [toFilm.filter((s) => ep.prompts.some((p) => p.shot === s.shot)).length, toFilm.length];
    if (id === "film") return [shots.filter((s) => s.clip).length, toFilm.length];
    return [ep.edl.some((r) => /^\d+$/.test(r.shot)) ? 1 : 0, 1];
  };
  const steps = STEP_WORDS.map(([id, label, tab]) => {
    const [have, of] = count(id);
    return { id, label, tab, have, of, done: of > 0 && have >= of };
  });
  return {
    n: arc.n, title: arc.title, status: arc.status, stakes: arc.stakes, hook: arc.hook, cliffhanger: arc.cliffhanger, open_question: arc.open_question,
    seconds: ep.shots.length ? Math.max(...ep.shots.map((s) => s.end_sec)) : series.format.episode_length_sec,
    cast, places, steps, shots, next: steps.find((s) => !s.done)?.id ?? "",
  };
}

/** How far one episode is, 0 to 1: each step counts the same. */
export const flowProgress = (e: FlowEpisode) => e.steps.reduce((t, s) => t + (s.of ? Math.min(1, s.have / s.of) : 0), 0) / e.steps.length;
