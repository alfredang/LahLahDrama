// The Pre-Production check: is this episode ready to film? One row per part, with a count and the page
// that fixes it. It informs and never blocks.
import { forKind, kindOf } from "./kinds";
import { plain } from "./plain";
import { filmShots, isPicture, resolveCharacter, resolveLocation } from "./prompt";
import { checkScript, checkShots, spokenWords } from "./rules";
import type { CheckResult, Episode, Series } from "./types";

export type ReadyId = "story" | "script" | "shots" | "characters" | "locations" | "prompts";
export interface ReadyRow {
  id: ReadyId;
  label: string;
  ok: boolean;
  count: string; // "7 of 7 shots have a prompt"
  detail: string; // what is missing, or what is there
}
const some = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const list = (x: string[]) => (x.length < 2 ? x.join("") : `${x.slice(0, -1).join(", ")} and ${x[x.length - 1]}`);
const faults = (r: CheckResult) => r.checks.filter((c) => !c.ok && c.level !== "advice").map((c) => plain(c.rule));

/** The people and places this episode films. Before there is a shot list: everyone and everywhere. */
export function castOf(series: Series, ep: Pick<Episode, "shots">) {
  const filmed = ep.shots.filter((s) => s.coverage === "generate");
  if (!filmed.length) return { people: series.characters, places: series.locations };
  const [who, where] = [new Set(filmed.map((s) => resolveCharacter(s, series.characters)?.id)), new Set(filmed.map((s) => resolveLocation(s, series.locations)?.id))];
  return { people: series.characters.filter((c) => who.has(c.id)), places: series.locations.filter((l) => where.has(l.id)) };
}

export function preProduction(series: Series, ep: Episode, has: (rel: string) => boolean = () => true): ReadyRow[] {
  const kind = kindOf(series);
  const { people, places } = castOf(series, ep);
  const story: [string, string | undefined][] = [
    ["the story in one sentence", series.logline.text],
    ...(kind.id === "drama" ? [["the series question", series.series_question] as [string, string]] : []),
    ["the first image", ep.arc?.hook],
    [kind.id === "drama" ? "the surprise" : "the main idea", ep.arc?.turn],
    [kind.id === "drama" ? "the ending" : "the closing message", ep.arc?.cliffhanger],
  ];
  const noStory = story.filter(([, v]) => !v?.trim()).map(([k]) => k);
  const L = series.format.episode_length_sec;
  const lines = ep.script?.lines ?? [];
  const badScript = ep.script ? faults(forKind(checkScript(ep.script, L, kind), kind)) : [];
  const badShots = ep.shots.length ? faults(forKind(checkShots(ep.shots, L, series.format.hook_deadline_sec, kind), kind)) : [];
  const films = filmShots(series, ep, has);
  const written = films.filter((f) => f.prompt);
  const pictures = (id: ReadyId, label: string, one: string, many: string, all: { name: string; rel: string }[], nobody: string): ReadyRow => {
    const none = all.filter((x) => !(isPicture(x.rel) && has(x.rel)));
    return {
      id, label, ok: !none.length,
      count: all.length ? `${all.length - none.length} of ${some(all.length, one, many)} ${all.length === 1 ? "has" : "have"} a picture` : nobody,
      detail: none.length ? `No picture yet for ${list(none.map((x) => x.name || `one of the ${many}`))}` : list(all.map((x) => x.name)),
    };
  };
  return [
    { id: "story", label: "Story", ok: !noStory.length, count: `${story.length - noStory.length} of ${story.length} parts written`, detail: noStory.length ? `Still to write: ${list(noStory)}` : ep.arc?.title ? `${kind.unit === "episode" ? "Episode" : "Video"} ${ep.n}: ${ep.arc.title}` : "" },
    { id: "script", label: "Script", ok: lines.length > 0 && !badScript.length, count: `${some(lines.length, "line")}, ${some(spokenWords(ep.script), "spoken word")}`, detail: !lines.length ? "No script yet" : badScript.length ? `To fix: ${badScript.join("; ")}` : `Written for ${L} seconds` },
    { id: "shots", label: "Shot list", ok: ep.shots.length > 0 && !badShots.length, count: `${some(ep.shots.length, "shot")}, ${ep.shots.reduce((t, s) => t + s.end_sec - s.start_sec, 0)} seconds`, detail: !ep.shots.length ? "No shot list yet" : badShots.length ? `To fix: ${badShots.join("; ")}` : `${films.length} to film, ${ep.shots.length - films.length} made in LahLah Video` },
    pictures("characters", "Character set", "person", "people", people.map((c) => ({ name: c.name, rel: c.reference_image })), "Nobody is on screen"),
    pictures("locations", "Location set", "place", "places", places.map((l) => ({ name: l.name, rel: l.backplate })), "No place needed"),
    { id: "prompts", label: "Prompts", ok: films.length > 0 && written.length === films.length, count: `${written.length} of ${some(films.length, "shot")} ${films.length === 1 ? "has" : "have"} a prompt`, detail: !films.length ? "Write the shot list first" : written.length < films.length ? `No prompt yet for shot ${list(films.filter((f) => !f.prompt).map((f) => String(f.shot.shot)))}` : "Ready to copy, one per shot" },
  ];
}
