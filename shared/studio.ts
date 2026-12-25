// Briefs, readers and offline drafts for the studio steps: series bible from a premise, character
// reference sets, storyboard panels and writer-polished video prompts.
import { shapeOf } from "./frame";
import { isDrama, kindOf } from "./kinds";
import type { Character, PromptParts, ReferenceView, Series, Shot, ShotPrompt, StoryboardPanel } from "./types";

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

const viewPrompt = (c: Character, view: string) =>
  `Character reference photo, vertical 9:16, ${view.toLowerCase()}: one ${c.noun || "person"}, ${c.look.trim().replace(/\.$/, "")}; ${c.identity.join(", ")}; plain warm-grey studio background; soft even light; no text.`;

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
    "- Plain warm-grey studio background, soft even light, one person, no text.",
    'OUTPUT: {"views":[{"view":"","prompt":""}]} with one row per view, in the order given.',
  ].join("\n");
}

export const draftRefSet = (c: Character): ReferenceView[] => REFERENCE_VIEWS.map((view) => ({ view, prompt: viewPrompt(c, view), image: "" }));

export function readRefSet(json: unknown, c: Character): ReferenceView[] {
  const rows = arr((json as { views?: unknown })?.views);
  if (!rows.length) throw new Error("The writer returned no views.");
  return draftRefSet(c).map((d, i) => {
    const row = rows.find((r) => str(r.view).toLowerCase() === d.view.toLowerCase()) ?? rows[i];
    let prompt = line(row?.prompt);
    if (!prompt) return d;
    // Identity words are added by code if the writer dropped or reworded one.
    const lost = c.identity.filter((w) => w.trim() && !prompt.includes(w));
    if (lost.length) prompt = `${prompt.replace(/\.$/, "")}; ${lost.join(", ")}.`;
    return { ...d, prompt };
  });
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
