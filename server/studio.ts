// The studio steps on top of the episode pipeline: bible from a premise, character reference sets,
// storyboard and writer-polished prompts. The writer is Claude Code, Codex, an API or the mock.
import * as S from "../shared/studio";
import * as P from "./pipeline";
import * as W from "./workspace";

export async function generateBible(id: string, premise: string, nameIt = false) {
  const series = W.loadSeries(id);
  if (!premise.trim()) throw new Error("Type a one or two sentence premise first.");
  const read = (j: unknown) => {
    const v = S.readBible(j, series);
    const title = nameIt ? String((j as { title?: unknown }).title ?? "").replace(/\s+/g, " ").trim().slice(0, 60) : "";
    return title ? { ...v, title, format: { ...v.format, series_title: title } } : v;
  };
  const { value, by } = await P.ask(series, S.bibleBrief(series, premise.trim(), nameIt), read, () => {
    throw new Error("The practice writer cannot invent a story. Pick Claude Code or Codex in the top bar.");
  });
  // Keep the providers as they are now: the user may have switched writer while this ran.
  W.saveSeries({ ...value, brief: premise.trim(), providers: W.loadSeries(id).providers });
  return { by };
}

export async function generateRefSet(id: string, characterId: string) {
  const series = W.loadSeries(id);
  const c = series.characters.find((x) => x.id === characterId);
  if (!c) throw new Error("There is no character with that name.");
  if (!c.look.trim() || !c.identity.length) throw new Error(`Give ${c.name || "the character"} a look and fixed look words first (Episodes > Story and characters).`);
  const { value, by } = await P.ask(series, S.refSetBrief(series, c), (j) => S.readRefSet(j, series, c), () => S.draftRefSet(series, c));
  const now = W.loadSeries(id);
  W.saveSeries({ ...now, characters: now.characters.map((x) => (x.id === c.id ? { ...x, reference_set: value } : x)) });
  return { by };
}

export async function generatePlaceSet(id: string, locationId: string) {
  const series = W.loadSeries(id);
  const l = series.locations.find((x) => x.id === locationId);
  if (!l) throw new Error("There is no place with that name.");
  if (!l.description.trim() || !l.lighting.trim()) throw new Error(`Describe ${l.name || "the place"} and its light first (Episodes > Story and characters).`);
  const { value, by } = await P.ask(series, S.placeSetBrief(series, l), (j) => S.readPlaceSet(j, series, l), () => S.draftPlaceSet(series, l));
  const now = W.loadSeries(id);
  W.saveSeries({ ...now, locations: now.locations.map((x) => (x.id === l.id ? { ...x, reference_set: value } : x)) });
  return { by };
}

/** Give every person and place without extra views their prompts straight from the story, with no writer. Nothing is drawn. */
export function draftSets(id: string) {
  const s = W.loadSeries(id);
  W.saveSeries({
    ...s,
    characters: s.characters.map((c) => (c.reference_set?.length || !c.look.trim() ? c : { ...c, reference_set: S.draftRefSet(s, c) })),
    locations: s.locations.map((l) => (l.reference_set?.length || !l.description.trim() ? l : { ...l, reference_set: S.draftPlaceSet(s, l) })),
  });
}

export async function generateStoryboard(id: string, n: number) {
  const { series, context } = P.ctx(id, n);
  const ep = W.loadEpisode(id, n);
  if (!ep.shots.length) throw new Error("Write the shot list first.");
  const { value, by } = await P.ask(series, S.storyboardBrief(series, ep.shots, context), (j) => S.readStoryboard(j, ep.shots), () => S.draftStoryboard(ep.shots));
  W.saveStoryboard(id, n, value); // new panels, so their frames are drawn again
  return { by };
}

/** Let the writer sharpen prompts that have no generated version yet. One change per version still holds for the rest. */
export async function polishPrompts(id: string, n: number) {
  const { series, context } = P.ctx(id, n);
  if (!W.loadEpisode(id, n).prompts.length) P.buildPrompts(id, n);
  const ep = W.loadEpisode(id, n);
  const open = ep.prompts.filter((p) => !ep.log.some((r) => r.shot === String(p.shot)));
  if (!open.length) throw new Error("Every shot already has a generated version. Change one part at a time instead.");
  const { value, by } = await P.ask(series, S.polishBrief(series, open, ep.shots, context), (j) => S.readPolish(j, open), () => open);
  W.savePrompts(id, n, W.loadEpisode(id, n).prompts.map((p) => value.find((v) => v.shot === p.shot) ?? p));
  return { by, kept: ep.prompts.filter((p) => !open.includes(p)).map((p) => p.shot) };
}
