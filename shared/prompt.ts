// Five-part video prompts: SHOT TYPE / SUBJECT / ACTION / LIGHTING / STYLE, plus AUDIO and AVOID.
// The builder is deterministic on purpose: a character's identity words and the reference images
// are injected by code, never left to a writing model that might reword them.
import type { Character, Location, PromptParts, Series, Shot, ShotPrompt } from "./types";
import { PROMPT_PART_LABELS } from "./types";

const FRAMING: Record<string, string> = {
  ecu: "extreme close-up, static camera",
  cu: "close-up, static camera, face in the upper third",
  mcu: "medium close-up, slow push-in, face in the upper third",
  ms: "medium shot, static camera",
  ws: "wide shot, static camera",
  ls: "wide shot, static camera",
  insert: "insert close-up, static camera",
  ots: "over-the-shoulder shot, static camera",
};

const has = (hay: string, needle: string) => needle.trim().length > 1 && hay.toLowerCase().includes(needle.trim().toLowerCase());

/** Which bible character is in this shot? The row's own character cell wins; otherwise match the name or an alias. */
export function resolveCharacter(shot: Shot, characters: Character[]): Character | undefined {
  if (shot.character) {
    const c = characters.find((x) => x.id === shot.character || x.name.toLowerCase() === shot.character.toLowerCase());
    if (c) return c;
  }
  const text = `${shot.subject} ${shot.action}`;
  return characters.find((c) => has(text, c.name) || has(text, c.name.split(" ")[0]) || c.aliases.some((a) => has(text, a)));
}

export function resolveLocation(shot: Shot, locations: Location[]): Location | undefined {
  const text = shot.location.toLowerCase();
  let best: Location | undefined;
  let score = 0;
  for (const l of locations) {
    const s = (has(text, l.name) ? 3 : 0) + l.keywords.filter((k) => has(text, k)).length;
    if (s > score) {
      best = l;
      score = s;
    }
  }
  return best ?? locations[0];
}

/** The SUBJECT line for a bible character. The identity words go in verbatim, every time. */
export function identityPhrase(c: Character): string {
  return `the same ${c.noun || "person"} as the reference image: ${c.identity.filter((w) => w.trim()).join(", ")}`;
}

export function buildPrompt(series: Series, shot: Shot): ShotPrompt {
  const c = resolveCharacter(shot, series.characters);
  const loc = resolveLocation(shot, series.locations);
  const framing = FRAMING[shot.framing.trim().toLowerCase()] ?? `${shot.framing.trim() || "medium shot"}, static camera`;
  const others = series.characters.filter((x) => x.id !== c?.id).length > 0;
  const avoid = [series.style.avoid.trim().replace(/[.,;\s]+$/, ""), c ? "a second person, a change of outfit" : others ? "people in frame" : ""].filter(Boolean).join(", ");
  const parts: PromptParts = {
    shot_type: `${framing}, vertical ${series.format.aspect_ratio || "9:16"}`,
    subject: c ? `${identityPhrase(c)}. In this shot: ${shot.subject.trim()}` : shot.subject.trim(),
    action: shot.action.trim(),
    lighting: loc?.lighting || "one warm key light, soft shadows",
    style: series.style.look,
    audio: shot.sound.trim(),
    avoid,
  };
  const references = [c?.reference_image, loc?.backplate].filter((r): r is string => !!r);
  return { shot: shot.shot, duration_sec: Math.max(1, Math.round(shot.end_sec - shot.start_sec)), parts, references, character: c?.id ?? "", location_id: loc?.id ?? "" };
}

export function renderPrompt(parts: PromptParts): string {
  return PROMPT_PART_LABELS.filter(([k]) => parts[k]?.trim())
    .map(([k, label]) => `${label}: ${parts[k].trim().replace(/\.$/, "")}.`)
    .join(" ");
}

/** Parse "SHOT TYPE: ... SUBJECT: ..." back into parts (for imported prompt logs). */
export function parsePrompt(text: string): PromptParts {
  const out: PromptParts = { shot_type: "", subject: "", action: "", lighting: "", style: "", audio: "", avoid: "" };
  const re = /(SHOT TYPE|SUBJECT|ACTION|LIGHTING|STYLE|AUDIO|AVOID):/g;
  const marks = [...text.matchAll(re)];
  marks.forEach((m, i) => {
    const key = PROMPT_PART_LABELS.find(([, l]) => l === m[1])![0];
    out[key] = text.slice(m.index! + m[0].length, marks[i + 1]?.index ?? text.length).trim().replace(/\.$/, "");
  });
  return out;
}

/** The course rule: one change per refinement. Returns the labels of the parts that differ. */
export function changedParts(before: PromptParts, after: PromptParts): string[] {
  return PROMPT_PART_LABELS.filter(([k]) => (before[k] ?? "").trim() !== (after[k] ?? "").trim()).map(([, l]) => l);
}

/** A character's identity words must survive every edit of the SUBJECT line. */
export function missingIdentity(parts: PromptParts, c: Character | undefined): string[] {
  if (!c) return [];
  return c.identity.filter((w) => w.trim() && !parts.subject.includes(w));
}

export function characterSheetPrompt(series: Series, c: Character): string {
  return `Character reference sheet, vertical ${series.format.aspect_ratio || "9:16"}: one ${c.noun || "person"}, ${c.look.trim()}; front, three-quarter and profile views; plain warm-grey background; no text.`;
}
export function backplatePrompt(series: Series, l: Location): string {
  return `${l.description.trim().replace(/\.$/, "")}, vertical ${series.format.aspect_ratio || "9:16"}; ${l.lighting.trim()}; no people; no readable signs; static camera height.`;
}

export const DISCLOSURE_ROW = (episode: number, platforms: string) =>
  `All video, images and voices in Episode ${episode} are AI-generated. AI label ON for ${platforms || "every platform"}; caption states 'AI-generated fiction'. No real person, brand or cloned voice.`;
