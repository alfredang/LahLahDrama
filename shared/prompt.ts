// Five-part video prompts: SHOT TYPE / SUBJECT / ACTION / LIGHTING / STYLE, plus AUDIO and AVOID.
// The builder is deterministic on purpose: a character's identity words and the reference images
// are injected by code, never left to a writing model that might reword them.
//
// promptLines() is the one place that writes the text a video tool gets. The card on the Prompts page,
// Copy prompt, every ZIP, the PDF and the connected paid tools all use it, so they can never differ.
// stillPlan() uses it too, for the pictures behind the shots nobody films.
import type { Character, Episode, Location, PromptParts, Script, Series, Shot, ShotPrompt } from "./types";
import { clipName } from "./clipName";
import { shapeOf } from "./frame";
import { kindOf } from "./kinds";
import { cardWithin, isCard, spokenIn, typedOver } from "./scenes";
import { PROMPT_PART_LABELS } from "./types";

const FRAMING: Record<string, string> = {
  ecu: "extreme close-up, static camera",
  cu: "close-up, static camera, face in the upper third",
  mcu: "medium close-up, slow push-in, face in the upper third",
  ms: "medium shot, static camera",
  ws: "wide shot, static camera",
  ls: "wide shot, static camera",
  insert: "close-up of an object, static camera",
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

const SHEET_WORDS = "in the character sheet"; // promptLines() turns this into "in Image 1"
/** How the SUBJECT line introduces a bible character. The identity words go in verbatim, every time. */
export function identityPhrase(c: Character): string {
  return `${c.name.trim() || "The character"}, the ${c.noun || "person"} ${SHEET_WORDS}: ${c.identity.filter((w) => w.trim()).join(", ")}`;
}
const THEIR: Record<string, string> = { woman: "her", girl: "her", lady: "her", man: "his", boy: "his" };
const their = (c: Character) => THEIR[c.noun.trim().toLowerCase()] ?? "their";

/** "Rachel Seah" is also "Rachel"; longest first, so the whole name goes before a part of it. */
const nameForms = (c: Character) => {
  const w = c.name.trim().split(/\s+/).filter(Boolean);
  return w.map((_, i) => w.slice(0, w.length - i).join(" ")).filter((x) => x.length > 1);
};
const SMALL = new Set("a an the of in on at with her his their still and one under to".split(" "));
const content = (s: string) => s.toLowerCase().replace(/[^a-z0-9 -]/g, " ").split(/\s+/).filter((w) => w && !SMALL.has(w));

/** What the shot row adds to the character: without the name, the look words again, or the framing again. */
function restOfSubject(subject: string, c: Character): string {
  const known = new Set(content(`${c.look} ${c.identity.join(" ")} ${c.name}`));
  return subject
    .split(",")
    .map((clause, i) => {
      const t = clause.trim();
      // The longest form that fits decides: "Mei Lin's reaction" stays whole, it never becomes "Lin's reaction".
      const longest = i === 0 ? nameForms(c).find((n) => new RegExp(`^${n.replace(/[^\w ]/g, ".")}(?!\\w)`, "i").test(t)) : undefined;
      const name = longest && !/^['’]/.test(t.slice(longest.length)) ? longest : undefined;
      return name ? t.slice(name.length).trim() : t;
    })
    .filter((t) => t && !/^face in the upper third$/i.test(t) && content(t).some((w) => !known.has(w)))
    .join(", ");
}

const FACE_RE = /\b(face|eyes?|mouth|lips?|tears?|cheeks?|smiles?|head|looks?|stares?|blinks?|reaction|expression|gaze|frowns?|cries)\b/i;
/** A very close shot of a hand, a sleeve or an object: the person is there, the face is not. */
function faceless(shot: Shot, c: Character): boolean {
  const parts = /^(an? |the |two |her |his )?([a-z']+ )?(hands?|fingers?|sleeves?|wrists?|feet|shoes?)\b/i.test(shot.subject.trim());
  if (!(/^(ecu|insert)$/i.test(shot.framing.trim()) || (parts && /^cu$/i.test(shot.framing.trim()))) || FACE_RE.test(`${shot.subject} ${shot.action}`)) return false;
  return !nameForms(c).some((n) => new RegExp(`^${n.replace(/[^\w ]/g, ".")}(,|$)`, "i").test(shot.subject.trim()));
}

/** The sounds in a shot row. Who speaks is left out: the script's own words say that. */
function soundsOnly(sound: string, characters: Character[]): string {
  const names = new Set(characters.flatMap(nameForms).map((n) => n.toLowerCase()));
  return sound
    .split(",")
    .map((t) => t.trim().replace(/^then\s+/i, ""))
    .filter((t) => t && !/^(DIALOGUE|VO)\b/.test(t) && !/off[ -]screen|^end card$/i.test(t) && !names.has(t.toLowerCase()))
    .map((t) => t.replace(/^SFX\s*/, "").replace(/^room tone$/i, "quiet room tone"))
    .filter(Boolean)
    .join(", ");
}

function avoidList(style: string, c: Character | undefined, others: boolean): string {
  const out: string[] = [];
  for (const t of [...style.split(","), "captions", ...(c ? ["a second person in the picture", "a change of outfit"] : others ? ["people in the picture"] : [])]) {
    const x = t.trim().replace(/[.;\s]+$/, "");
    const again = out.some((o) => o.toLowerCase() === x.toLowerCase()) || (/^text on screen$/i.test(x) && out.some((o) => /readable text/i.test(o))) || (x === "captions" && out.some((o) => /caption|subtitle/i.test(o)));
    if (x && !again) out.push(x);
  }
  return out.join(", ");
}

/** "she counts the cards" -> "She counts the cards". */
const upper = (s: string) => s.trim().replace(/^[a-z]/, (x) => x.toUpperCase());
const stop = (s: string) => (/[.?!]["”]?$/.test(s.trim()) ? s.trim() : `${s.trim()}.`);

export function buildPrompt(series: Series, shot: Shot): ShotPrompt {
  const c = resolveCharacter(shot, series.characters);
  const loc = resolveLocation(shot, series.locations);
  const framing = FRAMING[shot.framing.trim().toLowerCase()] ?? `${shot.framing.trim() || "medium shot"}, static camera`;
  const rest = c ? restOfSubject(shot.subject, c) : "";
  const noFace = !!c && faceless(shot, c);
  const parts: PromptParts = {
    shot_type: upper(`${noFace ? framing.replace(/, face in the upper third/, "") : framing}, ${shapeOf(series.format.aspect_ratio).words}`),
    subject: !c
      ? upper(shot.subject)
      : noFace
        ? `Only this is in the picture: ${shot.subject.trim()}. The person is ${identityPhrase(c)}. ${upper(their(c))} face is out of the picture`
        : `${identityPhrase(c)}${rest ? `. In this shot: ${rest}` : ""}`,
    action: upper(shot.action),
    lighting: upper(loc?.lighting || "one warm key light, soft shadows"),
    style: upper(series.style.look),
    audio: upper(soundsOnly(shot.sound, series.characters)),
    avoid: upper(avoidList(series.style.avoid, c, series.characters.length > 0)),
  };
  const references = [c?.reference_image, loc?.backplate].filter((r): r is string => !!r);
  return { shot: shot.shot, duration_sec: Math.max(1, Math.round(shot.end_sec - shot.start_sec)), parts, references, character: c?.id ?? "", location_id: loc?.id ?? "" };
}

// ------------------------------------------------------------------ the pictures that go with a prompt
/** A drawing or photo a video tool can use. The practice placeholders are SVG and do not count. */
export const isPicture = (rel: string | undefined): rel is string => !!rel && /\.(png|jpe?g|webp)$/i.test(rel);
const extOf = (rel: string) => /\.[a-z]+$/i.exec(rel)?.[0].toLowerCase() ?? "";
/** The name a picture has outside the app: char-rachel.png, loc-lobby.jpg. */
export const pictureName = (kind: "person" | "place", id: string, rel = "") => `${kind === "person" ? "char" : "loc"}-${id.replace(/[^\w-]+/g, "-")}${extOf(rel)}`;
/** The folder it sits in, inside every ZIP. */
export const PICTURE_FOLDER = { person: "character-set", place: "location-set" } as const;

export interface Attachment {
  kind: "person" | "place";
  id: string;
  name: string;
  path: string; // inside the series folder; "" while there is no picture
  file: string; // char-rachel.png
  image: number; // the 1 in "Image 1"; 0 while there is no picture
}
/** What this shot needs, in the order the prompt counts them. A missing picture is listed, never left out. */
export function attachmentsFor(series: Series, p: ShotPrompt, has: (rel: string) => boolean = () => true): Attachment[] {
  const c = series.characters.find((x) => x.id === p.character);
  const l = series.locations.find((x) => x.id === p.location_id);
  let image = 0;
  const one = (kind: Attachment["kind"], id: string, name: string, rel: string): Attachment => {
    const ok = isPicture(rel) && has(rel);
    return { kind, id, name: name || (kind === "person" ? "this character" : "this place"), path: ok ? rel : "", file: pictureName(kind, id, ok ? rel : ""), image: ok ? ++image : 0 };
  };
  return [...(c ? [one("person", c.id, c.name, c.reference_image)] : []), ...(l ? [one("place", l.id, l.name, l.backplate)] : [])];
}

/** Video tools make clips of 4 seconds or more, so a 3-second hook is made longer and trimmed in the edit. */
export const MIN_CLIP_SEC = 4;
export const clipSeconds = (p: ShotPrompt) => Math.max(MIN_CLIP_SEC, p.duration_sec);

/** Who says what in this shot, in the words of the script, and whether we see them say it. */
function spokenDirections(series: Series, p: ShotPrompt, shot: Shot | undefined, script: Script | null): string[] {
  const groups: { who: string; how: string; voice: string; said: string[] }[] = [];
  for (const l of shot ? spokenIn(script, shot) : []) {
    const [first, ...rest] = l.speaker.split(",").map((x) => x.trim());
    const c = series.characters.find((x) => first && x.name.toLowerCase().includes(first.toLowerCase()));
    const who = [c?.name ?? (first || "Someone"), ...rest.filter((x) => !/^off[ -]screen$/i.test(x))].join(", ");
    const how = l.kind === "VO" ? "voice-over, nobody's lips move" : c && c.id === p.character ? "on camera, lips in sync" : "heard, not seen";
    const last = groups[groups.length - 1];
    if (last?.who === who && last.how === how) last.said.push(l.text);
    else groups.push({ who, how, voice: c?.voice.direction ?? "", said: [l.text] });
  }
  return groups.map((g) => `${g.who} (${g.how}): ${g.said.map((t) => `"${t}"`).join(" Then: ")}${g.voice ? ` Voice: ${stop(g.voice[0].toLowerCase() + g.voice.slice(1))}` : ""}`);
}

/** The whole prompt, one labelled line per part. The first line has no label. A still is one photograph: no length, no sound. */
export function promptLines(series: Series, p: ShotPrompt, shot: Shot | undefined, script: Script | null, has?: (rel: string) => boolean, still = false): [label: string, text: string][] {
  const c = series.characters.find((x) => x.id === p.character);
  const l = series.locations.find((x) => x.id === p.location_id);
  const pics = attachmentsFor(series, p, has);
  const person = pics.find((x) => x.kind === "person");
  const place = pics.find((x) => x.kind === "place");
  const noFace = p.parts.subject.includes("face is out of the picture");
  const references = [
    c && person?.image && `Image ${person.image} shows ${person.name}. ${noFace ? `Match ${their(c)} clothes and skin exactly.` : `Keep ${their(c)} face, hair and clothes exactly the same.`} Do not copy the layout or the plain background of Image ${person.image}.`,
    c && !person?.image && c.look.trim() && `${person!.name} is ${stop(c.look)}`,
    l && place?.image && `Image ${place.image} is the place: ${place.name}. ${still ? "The photograph is taken in this place" : "Film in this place"}.`,
    l && !place?.image && `The place is ${stop([l.name, l.description].filter((x) => x.trim()).join(": "))}`,
  ].filter(Boolean).join(" ");
  // Prompts saved by version 0.1 say "the same woman as the reference image".
  const subject = p.parts.subject
    .replace(/^the same (\S+) as the reference image/, (_, noun: string) => `${c?.name || "The character"}, the ${noun} ${SHEET_WORDS}`)
    .replace(new RegExp(`the (\\S+) ${SHEET_WORDS}`), (_, noun: string) => (person?.image ? `the ${noun} in Image ${person.image}` : `a ${noun}`));
  const spoken = spokenDirections(series, p, shot, script);
  const sounds = soundsOnly(p.parts.audio, series.characters).split(", ").filter((x) => !(spoken.length && /\bvoice\b/i.test(x))).join(", ");
  const audio = [sounds && `Sound: ${stop(sounds[0].toLowerCase() + sounds.slice(1))}`, ...(spoken.length ? spoken : ["Nobody speaks."]), "No background music."].filter(Boolean).join(" ");
  const text: Record<keyof PromptParts, string> = { ...p.parts, subject, audio: still ? "" : audio };
  const rows: [string, string][] = [
    ["", still ? `Create one ${shapeOf(series.format.aspect_ratio).words} photograph. One still picture, not a video.` : `Create one ${shapeOf(series.format.aspect_ratio).words} video, ${clipSeconds(p)} seconds long, with sound. One continuous shot, no cuts.`],
    ["REFERENCES", references],
    ...PROMPT_PART_LABELS.map(([k, label]): [string, string] => [label, text[k]]),
  ];
  return rows.filter(([, t]) => t.trim()).map(([label, t]) => [label, stop(upper(t))]);
}
export const promptText = (...a: Parameters<typeof promptLines>) => promptLines(...a).map(([label, t]) => (label ? `${label}: ${t}` : t)).join("\n");

// ------------------------------------------------------------------ one filmed shot, ready to hand to a video tool
export interface FilmShot {
  shot: Shot;
  prompt: ShotPrompt | null; // null while the prompt is not written
  file: string; // ep01-shot-02.mp4
  seconds: number; // the length to ask for
  attach: Attachment[];
  text: string; // exactly what Copy prompt copies
}
/** Every shot to film with AI, in shot order. */
export const filmShots = (series: Series, ep: Pick<Episode, "n" | "shots" | "prompts" | "script">, has?: (rel: string) => boolean): FilmShot[] =>
  ep.shots.filter((s) => s.coverage === "generate").map((shot) => {
    const p = ep.prompts.find((x) => x.shot === shot.shot) ?? null;
    return { shot, prompt: p, file: `${clipName(ep.n, shot.shot)}.mp4`, seconds: p ? clipSeconds(p) : MIN_CLIP_SEC, attach: p ? attachmentsFor(series, p, has) : [], text: p ? promptText(series, p, shot, ep.script, has) : "" };
  });

const attachLines = (f: Pick<FilmShot, "attach">, folders: boolean) => {
  const have = f.attach.filter((x) => x.image).map((x) => `Image ${x.image} = ${folders ? `${PICTURE_FOLDER[x.kind]}/` : ""}${x.file} (${x.name})`);
  const none = f.attach.filter((x) => !x.image).map((x) => x.name);
  return [`ATTACH: ${have.join(", ") || "nothing"}`, ...(none.length ? [`NO PICTURE YET: ${none.join(", ")}. The prompt describes ${none.length > 1 ? "them" : "it"} in words, so it may change from clip to clip.`] : [])];
};
/** The prompts of one episode as one document: Copy all prompts, and prompts-ep01.txt in every ZIP. */
export function promptsText(series: Series, ep: Pick<Episode, "n" | "shots" | "prompts" | "script" | "arc">, has?: (rel: string) => boolean, folders = false): string {
  const shape = shapeOf(series.format.aspect_ratio);
  const blocks = filmShots(series, ep, has).filter((f) => f.prompt).map((f) => {
    const used = f.shot.end_sec - f.shot.start_sec;
    return [`SHOT ${f.shot.shot}`, `SAVE AS: ${f.file}`, `LENGTH: ${f.seconds} seconds${used < f.seconds ? ` (the edit uses ${used})` : ""}   SHAPE: ${shape.id}`, ...attachLines(f, folders), "", "PROMPT", f.text].join("\n");
  });
  const rule = `\n\n${"-".repeat(72)}\n\n`;
  return `${series.title}, ${kindOf(series).unit} ${ep.n}${ep.arc?.title ? `: ${ep.arc.title}` : ""}\n${blocks.length} clips, in shot order. For each one: attach the pictures in the order given, paste the prompt, save the clip under its name.${rule}${blocks.join(rule)}\n`;
}

// ------------------------------------------------------------------ the shots nobody films
/** A shot that is suggested or made in the edit: a prompt for the still picture behind it, and the words to type. */
export interface StillShot {
  shot: Shot;
  text: string; // exactly what Copy picture prompt copies; "" for a card, which is only words on black
  attach: Attachment[];
  file: string; // ep01-still-03: the name to save the picture under, without its ending
  words: { text: string; on: "picture" | "black" }[]; // the exact words to type: over the picture, or on a black background after it
  note: string; // what to do with the picture and the words
}
/**
 * Every shot gets something to work from. It is worked out from the shot list each time and never stored:
 * the course counts one prompt in prompts.json per filmed shot.
 */
export function stillPlan(series: Series, n: number, shot: Shot, script: Script | null, has?: (rel: string) => boolean): StillShot | null {
  if (shot.coverage === "generate") return null;
  const file = `${clipName(n, shot.shot).replace("-shot-", "-still-")}`;
  const typed = typedOver(script, shot);
  if (isCard(shot)) return { shot, text: "", attach: [], file, words: typed ? [{ text: typed, on: "black" }] : [], note: typed ? "Nothing to draw. Type these words on a black background in LahLah Video." : "Nothing to draw. Type the closing words on a black background in LahLah Video." };
  const card = cardWithin(script, shot)?.text ?? "";
  const editor = shot.coverage === "editor";
  // The words after the colon are typed later: a picture model that reads them would try to draw them.
  const subject = shot.subject.trim().replace(typed ? /:\s*[A-Z0-9][A-Z0-9 .,'&·-]+$/ : /,? then black$/i, "").replace(typed ? /\s+with an? typed\b.*$/i : /$^/, "");
  // An object close-up made in the edit shows a thing, even when a person's name is typed on it.
  const cast: Series = editor && /insert/i.test(shot.framing) ? { ...series, characters: [] } : series;
  const p = buildPrompt(cast, { ...shot, subject, character: cast.characters.length ? shot.character : "" });
  // An old photograph may well have people in it, and nothing in a still can shake.
  const avoid = [...p.parts.avoid.split(","), "letters", "numbers", "logos"].map((x) => x.trim().toLowerCase()).filter((x) => x && x !== "people in the picture" && x !== "camera shake");
  if (!avoid.some((x) => /readable text/.test(x))) avoid.unshift("readable text");
  p.parts = {
    ...p.parts,
    shot_type: p.parts.shot_type.replace(/, (static camera|slow push-in)/g, ""),
    action: !editor ? `One frozen moment: ${shot.action.trim()}` : typed ? "Nothing moves. Leave a clear, empty area where words are typed later" : "Nothing moves",
    avoid: upper([...new Set(avoid)].join(", ")),
  };
  // The row's camera move is for the edit, but what it moves towards belongs in the picture: "a photo of a closed coffee stall".
  const seen = /^(?:(?:very )?(?:slow|gentle|quick) )?(?:push-in|zoom-in|zoom|pan|tilt)(?: up| down)? (?:on|to|towards|across|over) (.+)$/i.exec(shot.action.trim())?.[1] ?? "";
  const inView = editor && seen && !/\b(typed|still image|text|words)\b/i.test(seen) ? `. In view: ${seen}` : "";
  p.parts.action += inView;
  const note = [
    editor ? "Make this picture and use it for the shot in LahLah Video." : "You do not film this one: the sound or the shot before it tells the viewer. Show this picture while the sound plays.",
    typed && "Then type the words over it.",
    card && `${typed ? "After it" : "Then"} comes a black background with the closing words.`,
  ].filter(Boolean).join(" ");
  return { shot, text: promptText(cast, p, undefined, null, has, true), attach: attachmentsFor(cast, p, has), file, words: [...(typed ? [{ text: typed, on: "picture" as const }] : []), ...(card ? [{ text: card, on: "black" as const }] : [])], note };
}
export const stillShots = (series: Series, ep: Pick<Episode, "n" | "shots" | "script">, has?: (rel: string) => boolean): StillShot[] =>
  ep.shots.map((s) => stillPlan(series, ep.n, s, ep.script, has)).filter((x) => x !== null);

/** The stills of one episode as one document: stills-ep01.txt in every ZIP. "" when every shot is filmed. */
export function stillsText(series: Series, ep: Pick<Episode, "n" | "shots" | "script" | "arc">, has?: (rel: string) => boolean, folders = false): string {
  const blocks = stillShots(series, ep, has).map((s) =>
    [`SHOT ${s.shot.shot}`, s.note, ...s.words.map((w) => `WORDS TO TYPE ${w.on === "black" ? "ON BLACK" : "OVER THE PICTURE"}: ${w.text}`), ...(s.text ? [`SAVE AS: ${s.file}.png   SHAPE: ${shapeOf(series.format.aspect_ratio).id}`, ...attachLines(s, folders), "", "PICTURE PROMPT", s.text] : [])].join("\n"),
  );
  if (!blocks.length) return "";
  const rule = `\n\n${"-".repeat(72)}\n\n`;
  return `${series.title}, ${kindOf(series).unit} ${ep.n}${ep.arc?.title ? `: ${ep.arc.title}` : ""}\nThe shots you do not film. These are pictures and typed words, not clips.\nThe storyboard frame of each shot is already used in the edit. If you make a better picture, bring it back with\nLahLah Drama > Prompts > Add a picture.${rule}${blocks.join(rule)}\n`;
}

/** What to paste into ChatGPT with its ZIP attached. */
export const chatgptMessage = (n: number, series: Series) => `Read BRIEF.md first, then look at the pictures it names. You are the director and editor of this
${kindOf(series).noun}. Work on ${kindOf(series).unit} ${n} only. Keep every face, hairstyle, outfit and place exactly as in the
pictures, and use the script word for word.
If you can make video clips here, make the shots that have a prompt, one at a time, and give each file
the name in the brief. If you cannot, say so. Then check the shots and prompts for things that do not
match from shot to shot, and give me the corrected prompts, one block per shot, ready to paste into a
video tool.`;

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
  return [
    `One photograph of an empty place, ${shapeOf(series.format.aspect_ratio).words}: ${stop(l.description)}`,
    l.lighting.trim() && `Light: ${stop(l.lighting)}`,
    `Style: ${stop(series.style.look)}`,
    "Eye-level camera. No people. No readable signs, text or logos.",
  ].filter(Boolean).join(" ");
}

export const DISCLOSURE_ROW = (episode: number, platforms: string, fiction = true) =>
  `All video, images and voices in ${fiction ? "Episode" : "Video"} ${episode} are AI-generated. AI label ON for ${platforms || "every platform"}; caption states '${fiction ? "AI-generated fiction" : "Made with AI"}'. No real person, brand or cloned voice.`;
