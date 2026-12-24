// Five-part video prompts: SHOT TYPE / SUBJECT / ACTION / LIGHTING / STYLE, plus AUDIO and AVOID.
// The builder is deterministic on purpose: a character's identity words and the reference images
// are injected by code, never left to a writing model that might reword them.
import type { Character, Location, PromptParts, Script, Series, Shot, ShotPrompt } from "./types";
import { shapeOf } from "./frame";
import { spokenIn } from "./scenes";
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
    shot_type: `${framing}, ${shapeOf(series.format.aspect_ratio).words}`,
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

/** Who says what in this shot, in the words of the script, and whether we see them say it. */
function spokenDirections(series: Series, p: ShotPrompt, shot: Shot | undefined, script: Script | null): string[] {
  return (shot ? spokenIn(script, shot) : []).map((l) => {
    const name = l.speaker.split(",")[0].trim();
    const voice = series.characters.find((c) => c.name.toLowerCase().includes(name.toLowerCase()));
    const how = voice?.voice.direction ? ` (${voice.voice.direction})` : "";
    if (l.kind === "VO") return `VOICE-OVER, nobody's lips move, ${name}${how}: "${l.text}"`;
    return voice && voice.id === p.character ? `ON CAMERA, ${name}${how} says: "${l.text}"` : `HEARD FROM OFF SCREEN, ${name}${how}: "${l.text}"`;
  });
}

/** The prompt a connected video tool gets: the five parts, with the shot's script lines inside AUDIO. */
/** What to paste into ChatGPT with the "everything" ZIP attached. */
export const chatgptMessage = (n: number) => `Read BRIEF.md first, then look at the pictures it names. You are the director and editor of this
micro drama. Work on episode ${n} only. Keep every face, hairstyle, outfit and place exactly as in the
pictures, and use the script word for word.
If you can make video clips here, make the shots that have a prompt, one at a time, and give each file
the name in the brief. If you cannot, say so. Then check the shots and prompts for things that do not
match from shot to shot, and give me the corrected prompts, one block per shot, ready to paste into a
video tool.`;

export function videoPrompt(series: Series, p: ShotPrompt, shot: Shot | undefined, script: Script | null): string {
  const spoken = spokenDirections(series, p, shot, script);
  return renderPrompt(spoken.length ? { ...p.parts, audio: [p.parts.audio, ...spoken].filter(Boolean).join(". ") } : p.parts);
}

/** Video tools make clips of 4 seconds or more, so a 3-second hook is made longer and trimmed in the edit. */
export const MIN_CLIP_SEC = 4;
/**
 * The whole message for a video tool you type into (Meta Muse, Gemini): shape, length, which attached
 * picture is which, the five-part prompt, and the words spoken in this shot.
 */
export function videoMessage(series: Series, p: ShotPrompt, shot: Shot | undefined, script: Script | null, attached: { frame?: boolean; sheet?: boolean; place?: boolean }): string {
  const who = series.characters.find((c) => c.id === p.character);
  const pictures = [attached.frame && "the storyboard frame for the composition", attached.sheet && `the character sheet for the ${who?.noun || "person"}`, attached.place && "the location picture for the place"].filter(Boolean);
  const spoken = spokenDirections(series, p, shot, script);
  return [
    `Create one ${shapeOf(series.format.aspect_ratio).words} video, ${Math.max(MIN_CLIP_SEC, p.duration_sec)} seconds, with sound.`,
    pictures.length ? `Use the attached pictures: ${pictures.join(", ")}. Keep the face, hair and clothes exactly the same.` : "",
    renderPrompt(p.parts),
    ...spoken,
    "One continuous shot. No background music, no captions, no readable text.",
  ]
    .filter(Boolean)
    .join("\n");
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

/** The sheet is always wide, whatever shape the series is: three panels of one person, side by side. */
export const SHEET_ASPECT = "16:9";
export const SHEET_PANELS = ["front, full body", "back, full body", "face close-up"];
export function characterSheetPrompt(_series: Series, c: Character): string {
  const who = c.noun || "person";
  const always = c.identity.filter((w) => w.trim() && !c.look.includes(w));
  return [
    `Character reference sheet: one wide landscape photograph with three equal panels side by side, all showing the same ${who}: ${c.look.trim().replace(/\.$/, "")}${always.length ? `; ${always.join(", ")}` : ""}.`,
    "LEFT PANEL: full body from the front, standing straight, arms relaxed, cropped at the neck so the outfit and shoes are clear and the face is not shown.",
    "MIDDLE PANEL: full body from the back, head to shoes, same outfit.",
    "RIGHT PANEL: large face close-up, head and shoulders, looking straight at the camera, neutral expression, same outfit.",
    "Plain mid-grey studio background in every panel, soft even light, photorealistic, sharp focus.",
    "No borders, no text, no labels, no logo.",
  ].join(" ");
}
export function backplatePrompt(series: Series, l: Location): string {
  return `${l.description.trim().replace(/\.$/, "")}, ${shapeOf(series.format.aspect_ratio).words}; ${l.lighting.trim()}; no people; no readable signs; static camera height.`;
}

export const DISCLOSURE_ROW = (episode: number, platforms: string) =>
  `All video, images and voices in Episode ${episode} are AI-generated. AI label ON for ${platforms || "every platform"}; caption states 'AI-generated fiction'. No real person, brand or cloned voice.`;
