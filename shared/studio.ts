// Briefs, readers and offline drafts for the studio steps: series bible from a premise, character
// reference sets, storyboard panels and writer-polished video prompts.
import { shapeOf } from "./frame";
import { isDrama, kindOf } from "./kinds";
import { PICTURE_FOLDER, SHEET_ASPECT, backplatePrompt, characterSheetPrompt, isPicture, pictureName } from "./prompt";
import type { Character, Location, PromptParts, ReferenceView, Series, Shot, ShotPrompt, StoryboardPanel } from "./types";

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v)).trim();
const arr = (v: unknown) => (Array.isArray(v) ? (v as Record<string, unknown>[]) : []);
const list = (v: unknown) => (Array.isArray(v) ? v.map(str) : str(v).split(",").map(str)).filter(Boolean);
/** A cell must stay on one line, or it would break script.txt and the course CSVs. */
const line = (v: unknown) => str(v).replace(/\s+/g, " ");

// ------------------------------------------------------------------ series bible
export function bibleBrief(series: Series, premise: string, nameIt = false): string {
  return [
    `${isDrama(series) ? "SERIES" : kindOf(series).label.toUpperCase()}: ${series.title}. ${series.format.episode_count} ${kindOf(series).unit}${series.format.episode_count === 1 ? "" : "s"} of ${series.format.episode_length_sec} seconds, ${shapeOf(series.format.aspect_ratio).words}.${series.genre ? ` GENRE: ${series.genre}.` : ""}`,
    `PREMISE: ${premise}`,
    "",
    `TASK: write the series bible.${nameIt ? " Give the series a short, original title of one to four words." : ""}`,
    "RULES:",
    "- genre is two to six words, e.g. workplace drama, hidden identity.",
    isDrama(series)
      ? "- logline.text is one sentence of 35 words or fewer: When [event], a [flawed lead] must [goal] before [deadline], or [what is lost]."
      : `- This is ${/^[aeiou]/.test(kindOf(series).noun) ? "an" : "a"} ${kindOf(series).noun}, not a drama series. logline.text is one sentence of 35 words or fewer: who it is for, what it shows and what they should do or remember. event, lead, goal and loss are the situation, the viewer, the message and what the viewer misses without it. series_question is the question the video answers.`,
    `- ${isDrama(series) ? "Exactly three characters with roles lead, opponent, ally" : "One to three characters, only the people the video needs. The presenter or main person has role lead, others ally or other"}. All fictional. Each has want, obstacle, flaw, look (age, background, hair, top, trousers or skirt, shoes: enough to draw them from head to foot), noun (woman or man), 3 to 4 short identity words (hair, clothing, one object), first_line (12 words or fewer), aliases, voice direction.`,
    `- ${isDrama(series) ? "Exactly two" : "One or two"} locations. description is the empty place with no people and no readable signs. lighting is one line. keywords are words a shot list would use for the place.`,
    "- style.look is the picture style; style.avoid lists what the video model must not do.",
    'OUTPUT: {"title":"","genre":"","logline":{"text":"","event":"","lead":"","goal":"","loss":""},"series_question":"","characters":[{"role":"lead","name":"","want":"","obstacle":"","flaw":"","look":"","noun":"woman","identity":[""],"first_line":"","aliases":[""],"voice":""}],"locations":[{"name":"","description":"","lighting":"","keywords":[""]}],"style":{"look":"","avoid":""}}',
  ].join("\n");
}

const idFrom = (name: string, fallback: string) => name.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 32) || fallback;

export function readBible(json: unknown, series: Series): Series {
  const o = (json ?? {}) as Record<string, unknown>;
  const characters = arr(o.characters);
  const locations = arr(o.locations);
  if (!characters.length || !locations.length) throw new Error("The writer returned no characters or locations.");
  const l = (o.logline ?? {}) as Record<string, unknown>;
  const s = (o.style ?? {}) as Record<string, unknown>;
  return {
    ...series,
    genre: line(o.genre) || series.genre || "",
    logline: { text: line(l.text), event: line(l.event), lead: line(l.lead), goal: line(l.goal), loss: line(l.loss) },
    series_question: line(o.series_question),
    characters: characters.map((c, i) => {
      const role = (["lead", "opponent", "ally"].includes(str(c.role)) ? str(c.role) : "other") as Character["role"];
      return { id: idFrom(str(c.name), `character-${i + 1}`), role, name: line(c.name), want: line(c.want), obstacle: line(c.obstacle), flaw: line(c.flaw), look: line(c.look), noun: line(c.noun) || "person", identity: list(c.identity).map(line), first_line: line(c.first_line), aliases: list(c.aliases).map(line), reference_image: "", voice: { direction: line(c.voice) } };
    }),
    locations: locations.map((x, i) => ({ id: idFrom(str(x.name), `location-${i + 1}`), name: line(x.name), description: line(x.description), lighting: line(x.lighting), keywords: list(x.keywords).map(line), backplate: "" })),
    style: { look: line(s.look) || series.style.look, avoid: line(s.avoid) || series.style.avoid },
  };
}

// ------------------------------------------------------------------ character reference sets
// The sheet already holds the front, the back and the face. These are extra, for scenes that need them.
export const REFERENCE_VIEWS = ["Three-quarter view", "Profile", "Face close-up, emotional", "Signature object detail"];

const viewPrompt = (series: Series, c: Character, view: string) =>
  `Character reference photo, ${shapeOf(series.format.aspect_ratio).words}, ${view.toLowerCase()}: one ${c.noun || "person"}, ${c.look.trim().replace(/\.$/, "")}; ${c.identity.join(", ")}; plain mid-grey studio background; soft even light; no text.`;

export function refSetBrief(series: Series, c: Character): string {
  return [
    `SERIES: ${series.title}. LOGLINE: ${series.logline.text}`,
    `STYLE: ${series.style.look}`,
    `CHARACTER: ${JSON.stringify({ name: c.name, role: c.role, look: c.look, noun: c.noun, identity: c.identity, flaw: c.flaw })}`,
    "",
    "TASK: write the reference set for this character, one image prompt per view.",
    `VIEWS: ${REFERENCE_VIEWS.join("; ")}`,
    "RULES:",
    "- Every prompt describes the same person with the same face, hair, clothes and object, and quotes every identity word exactly.",
    `- Each is one ${shapeOf(series.format.aspect_ratio).words} photograph: plain mid-grey studio background, soft even light, one person, no text.`,
    'OUTPUT: {"views":[{"view":"","prompt":""}]} with one row per view, in the order given.',
  ].join("\n");
}

export const draftRefSet = (series: Series, c: Character): ReferenceView[] => REFERENCE_VIEWS.map((view) => ({ view, prompt: viewPrompt(series, c, view), image: "" }));

export function readRefSet(json: unknown, series: Series, c: Character): ReferenceView[] {
  const rows = arr((json as { views?: unknown })?.views);
  if (!rows.length) throw new Error("The writer returned no views.");
  return draftRefSet(series, c).map((d, i) => {
    const row = rows.find((r) => str(r.view).toLowerCase() === d.view.toLowerCase()) ?? rows[i];
    let prompt = line(row?.prompt);
    if (!prompt) return d;
    // Identity words are added by code if the writer dropped or reworded one.
    const lost = c.identity.filter((w) => w.trim() && !prompt.includes(w));
    if (lost.length) prompt = `${prompt.replace(/\.$/, "")}; ${lost.join(", ")}.`;
    return { ...d, prompt };
  });
}

// ------------------------------------------------------------------ location reference sets
// The main picture shows the place once. These show the same empty place from other sides, so the model
// guesses less when the camera moves. The rules of a place: nobody in it, its own light, no readable signs.
export const PLACE_VIEWS = ["Three-quarter view", "Opposite side", "Background for close-ups", "Detail close-up"];
const PLACE_WORDS: Record<string, string> = {
  "Three-quarter view": "a three-quarter view from one corner, so the floor, the back wall and the main furniture all show",
  "Opposite side": "the same place seen from the opposite side, looking back towards where the first picture was taken",
  "Background for close-ups": "a tighter view at the height of a face, softly out of focus, with clear space in the middle for an actor",
  "Detail close-up": "a close-up of the one object or surface that makes this place easy to recognise",
};
const PLACE_RULES = ["no people", "no readable signs"];

const placePrompt = (series: Series, l: Location, view: string) =>
  `Location reference photo, ${shapeOf(series.format.aspect_ratio).words}, ${PLACE_WORDS[view]}: ${l.description.trim().replace(/\.$/, "")}; ${l.lighting.trim().replace(/\.$/, "") || "one warm key light, soft shadows"}; ${PLACE_RULES.join("; ")}; static camera; photorealistic.`;

export function placeSetBrief(series: Series, l: Location): string {
  return [
    `SERIES: ${series.title}. LOGLINE: ${series.logline.text}`,
    `STYLE: ${series.style.look}`,
    `PLACE: ${JSON.stringify({ name: l.name, description: l.description, lighting: l.lighting })}`,
    "",
    "TASK: write the reference set for this place, one image prompt per view.",
    `VIEWS: ${PLACE_VIEWS.map((v) => `${v} (${PLACE_WORDS[v]})`).join("; ")}`,
    "RULES:",
    "- Every prompt describes the same place: same furniture, materials, colours and time of day. Add nothing that is not in the description.",
    `- Quote the lighting exactly: ${l.lighting}`,
    `- Each is one ${shapeOf(series.format.aspect_ratio).words} photograph of the empty place. No people, no readable signs, no text.`,
    'OUTPUT: {"views":[{"view":"","prompt":""}]} with one row per view, in the order given.',
  ].join("\n");
}

export const draftPlaceSet = (series: Series, l: Location): ReferenceView[] => PLACE_VIEWS.map((view) => ({ view, prompt: placePrompt(series, l, view), image: "" }));

export function readPlaceSet(json: unknown, series: Series, l: Location): ReferenceView[] {
  const rows = arr((json as { views?: unknown })?.views);
  if (!rows.length) throw new Error("The writer returned no views.");
  return draftPlaceSet(series, l).map((d, i) => {
    const row = rows.find((r) => str(r.view).toLowerCase() === d.view.toLowerCase()) ?? rows[i];
    const prompt = line(row?.prompt);
    if (!prompt) return d;
    // The light and the empty-place rules are added by code if the writer dropped one.
    const lost = [l.lighting.trim().replace(/\.$/, ""), ...PLACE_RULES].filter((w) => w && !prompt.toLowerCase().includes(w.toLowerCase()));
    return { ...d, prompt: lost.length ? `${prompt.replace(/\.$/, "")}; ${lost.join("; ")}.` : prompt };
  });
}

// ------------------------------------------------------------------ every picture of both sets
const SAME_AS = {
  person: " Keep the face, hair, clothes and object exactly as in the attached character sheet. Show one photograph, not a sheet and not panels.",
  place: " Keep the furniture, materials, colours and light exactly as in the attached picture of the same place.",
};
/** One picture to make: in the app, or by pasting its prompt somewhere else. */
export interface ReferencePicture {
  key: string; // the batch target: char-<id>, view-<id>-N, bg-<id>, place-<id>-N
  kind: "person" | "place";
  id: string; // the person or the place
  name: string; // "Rachel Seah"
  view: string; // "" for the main picture, else "Profile"
  main: boolean; // make these first: the extra views copy them
  text: string; // the whole prompt: what the card shows and copies, what the ZIP carries and what the app draws from
  attach: string; // the main picture's file name, for an extra view whose main picture is there
  aspect: string;
  image: string; // what the series has now, a practice placeholder included
  rel: string; // the same when it is a real picture that is there, else ""
  file: string; // char-rachel.png, loc-lobby-extra-2.png; no ending while there is no picture
  path: string; // where it sits in the ZIPs
}
export function referencePictures(series: Series, has: (rel: string) => boolean = () => true): ReferencePicture[] {
  const shape = shapeOf(series.format.aspect_ratio).id;
  const there = (rel: string) => (isPicture(rel) && has(rel) ? rel : "");
  const set = (kind: "person" | "place", x: Character | Location, image: string, prompt: string, aspect: string): ReferencePicture[] => {
    const [head, side] = kind === "person" ? ["char", "view"] : ["bg", "place"];
    const rel = there(image);
    const file = pictureName(kind, x.id, rel);
    return [
      { key: `${head}-${x.id}`, kind, id: x.id, name: x.name, view: "", main: true, text: prompt, attach: "", aspect, image, rel, file, path: `${PICTURE_FOLDER[kind]}/${file}` },
      ...(x.reference_set ?? []).map((v, i): ReferencePicture => {
        const mine = there(v.image);
        const name = pictureName(kind, `${x.id}-extra-${i + 1}`, mine);
        return { key: `${side}-${x.id}-${i + 1}`, kind, id: x.id, name: x.name, view: v.view, main: false, text: v.prompt + (rel ? SAME_AS[kind] : ""), attach: rel && file, aspect: shape, image: v.image, rel: mine, file: name, path: `${PICTURE_FOLDER[kind]}/extra/${name}` };
      }),
    ];
  };
  return [
    ...series.characters.filter((c) => c.look.trim()).flatMap((c) => set("person", c, c.reference_image, characterSheetPrompt(series, c), SHEET_ASPECT)),
    ...series.locations.filter((l) => l.description.trim()).flatMap((l) => set("place", l, l.backplate, backplatePrompt(series, l), shape)),
  ];
}
/** picture-set-prompts.txt in every ZIP: the prompt behind each picture, and which ones are still to make. */
export function picturesText(series: Series, has?: (rel: string) => boolean): string {
  const rule = `\n\n${"-".repeat(72)}\n\n`;
  const blocks = referencePictures(series, has).map((r) =>
    [`${r.name}: ${r.main ? (r.kind === "person" ? "front, back and face" : "main picture") : r.view.toLowerCase()}`, r.rel ? `ALREADY MADE: ${r.path}` : `STILL TO MAKE. SAVE AS: ${r.file}.png`, `SHAPE: ${r.aspect}`, ...(r.main ? [] : [`ATTACH: ${r.attach ? `${PICTURE_FOLDER[r.kind]}/${r.attach}` : "make the main picture first, then attach it"}`]), "", "PICTURE PROMPT", r.text].join("\n"),
  );
  return `${series.title}: the prompts for the character set and the location set\nMake each main picture first, then its extra views with that picture attached. Extra views are optional.\nBring a picture back with LahLah Drama > Character Set or Location Set > Add a picture.${rule}${blocks.join(rule)}\n`;
}

// ------------------------------------------------------------------ storyboard
export function storyboardBrief(series: Series, shots: Shot[], context: string): string {
  return [
    context,
    "",
    "TASK: write one storyboard panel for every shot in this shot list.",
    `SHOTS: ${JSON.stringify(shots)}`,
    "RULES:",
    `- composition says where everything sits in the ${shapeOf(series.format.aspect_ratio).words} frame: foreground, subject, background.`,
    "- camera is the angle and move in a few words.",
    "- mood is the light and feeling in a few words.",
    "- Keep faces out of the top 10% and bottom 20% of the frame.",
    'OUTPUT: {"panels":[{"shot":1,"composition":"","camera":"","mood":""}]}',
  ].join("\n");
}

export const draftStoryboard = (shots: Shot[]): StoryboardPanel[] =>
  shots.map((s) => ({ shot: s.shot, composition: `${s.framing}: ${s.subject}; ${s.action}`, camera: /insert/i.test(s.framing) ? "static insert" : "static, eye level", mood: s.location, image: "" }));

export function readStoryboard(json: unknown, shots: Shot[]): StoryboardPanel[] {
  const rows = arr((json as { panels?: unknown })?.panels);
  if (!rows.length) throw new Error("The writer returned no storyboard panels.");
  return draftStoryboard(shots).map((d, i) => {
    const r = rows.find((x) => Number(x.shot) === d.shot) ?? rows[i];
    return r ? { ...d, composition: line(r.composition) || d.composition, camera: line(r.camera) || d.camera, mood: line(r.mood) || d.mood } : d;
  });
}

export function panelImagePrompt(series: Series, shot: Shot, panel: StoryboardPanel, hasRefs: boolean): string {
  return [
    `Storyboard frame for a ${shapeOf(series.format.aspect_ratio).words} ${kindOf(series).noun.replace("micro ", "")}, shot ${shot.shot}: ${shot.subject.replace(/:\s*[A-Z0-9 .,'&·-]+$/, "")}; ${shot.action}.`,
    `Composition: ${panel.composition}.`,
    `Camera: ${panel.camera}. Mood: ${panel.mood}.`,
    `Style: ${series.style.look}.`,
    hasRefs ? "Keep the person and place the same as in the attached reference images. Show one full-frame photograph of the scene, not a character sheet and not panels." : "",
    "No text, no captions, no watermark.",
  ]
    .filter(Boolean)
    .join(" ");
}

// ------------------------------------------------------------------ writer-polished prompts
export function polishBrief(series: Series, prompts: ShotPrompt[], shots: Shot[], context: string): string {
  return [
    context,
    "",
    "TASK: sharpen these video prompts for an AI video model.",
    `SHOTS: ${JSON.stringify(shots.filter((s) => prompts.some((p) => p.shot === s.shot)))}`,
    `PROMPTS: ${JSON.stringify(prompts.map((p) => ({ shot: p.shot, shot_type: p.parts.shot_type, action: p.parts.action, lighting: p.parts.lighting, audio: p.parts.audio })))}`,
    "RULES:",
    "- Rewrite only shot_type, action, lighting and audio. Each is one line.",
    "- One action per shot, concrete and filmable in the shot's duration. No readable text in frame.",
    "- audio is the background sound only: never quote or describe what is said, because the app adds the script's own words.",
    "- Do not describe the character's face, hair or clothes: the app adds that.",
    'OUTPUT: {"prompts":[{"shot":1,"shot_type":"","action":"","lighting":"","audio":""}]}',
  ].join("\n");
}

/** Only the four parts the writer may touch are taken; SUBJECT, STYLE and AVOID stay as built by code. */
export function readPolish(json: unknown, prompts: ShotPrompt[]): ShotPrompt[] {
  const rows = arr((json as { prompts?: unknown })?.prompts);
  if (!rows.length) throw new Error("The writer returned no prompts.");
  return prompts.map((p) => {
    const r = rows.find((x) => Number(x.shot) === p.shot);
    if (!r) return p;
    const parts: PromptParts = { ...p.parts };
    for (const k of ["shot_type", "action", "lighting", "audio"] as const) parts[k] = line(r[k]) || parts[k];
    return { ...p, parts };
  });
}
