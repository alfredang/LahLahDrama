// The sample series: "The Kueh Heiress" for Ondeh Days, the fictional series the course
// "Create Micro Drama with AI" (TGS-2026066846) teaches with. Six-episode arc and the Episode 1
// beat sheet, script and shot list are the course's reference answers.
// Everything here is invented: the shop, the people and the numbers.
import { findKind } from "../shared/kinds";
import fs from "node:fs";
import path from "node:path";
import { emptyContinuity } from "../shared/continuity";
import type { ArcEpisode, Beat, Character, Continuity, Script, Series, Shot } from "../shared/types";
import { epDir, pad2, slug } from "../shared/types";
import { svgCard } from "./providers/media/mock";
import { backplatePrompt, characterSheetPrompt, SHEET_ASPECT } from "../shared/prompt";
import { resolutionOf, shapeOf } from "../shared/frame";
import { ROOT } from "./env";
import * as P from "./pipeline";
import { INTERVIEW_ID, interviewArc, interviewContinuity, interviewEpisode, interviewSeries } from "./sampleInterview";
import * as W from "./workspace";

export const SAMPLE_ID = "the-kueh-heiress";
const NOTE = "Fictional training data: Ondeh Days, The Kueh Heiress, every person and every number are invented for this course.";

const BRIEF = `SERIES BRIEF: THE KUEH HEIRESS
Client: Ondeh Days, a heritage kueh shop at Joo Chiat, Singapore (fictional)

Ondeh Days has sold hand-made kueh from the same shophouse since 1978. It was founded by Tan Siew Eng, "Ah Ma".
The client wants a six-episode vertical micro drama that makes people under 35 care about the shop. Not an advertisement.
Episodes of 60 to 75 seconds, released daily at 8.00 pm for six days on TikTok, Instagram Reels and YouTube Shorts.

BRAND RULES
1. The shop is the setting, not the hero. The product appears at most twice an episode and is never described by a character.
2. No health claims and no halal claims.
3. No real people, no real brands, no real shop names other than the fictional ones above.
4. Everything is AI-generated or AI-assisted: switch on each platform's AI label when you publish.
5. Nothing is published without the client's approval.

PRODUCTION LIMITS
Three speaking characters. Two locations: the shop interior and the five-foot way outside.`;

const ch = (id: string, role: Character["role"], name: string, want: string, obstacle: string, flaw: string, look: string, noun: string, identity: string[], first_line: string, aliases: string[], direction: string): Character => ({
  id, role, name, want, obstacle, flaw, look, noun, identity, first_line, aliases, reference_image: "", voice: { direction },
});

/** The desktop app sets these to the tools it found; tests and `npm start` stay on the mock. */
const defaultWriter = () => process.env.LAHLAH_DEFAULT_WRITER || "mock";

export function sampleSeries(): Series {
  return {
    schema: "lahlah-drama/1",
    id: SAMPLE_ID,
    title: "The Kueh Heiress",
    genre: "Family drama, workplace rivalry",
    client: "Ondeh Days (fictional heritage kueh shop, Joo Chiat, Singapore)",
    brief: BRIEF,
    fictional_note: NOTE,
    logline: {
      text: "When her grandmother dies, a spreadsheet-minded analyst must recreate a lost kueh recipe before the shophouse is sold in 30 days, or lose the last thing her family built.",
      event: "her grandmother dies",
      lead: "a spreadsheet-minded analyst",
      goal: "recreate a lost kueh recipe before the shophouse is sold in 30 days",
      loss: "the last thing her family built",
    },
    series_question: "Will Mei Lin recreate the recipe and keep Ah Ma's shop?",
    format: {
      series_title: "The Kueh Heiress", episode_length_sec: 60, episode_count: 6, release_cadence: "daily at 8.00 pm for six days", aspect_ratio: "9:16", resolution: "1080x1920",
      hook_deadline_sec: 3, caption_style: "burned-in captions, two lines, white on dark band, inside the safe zone", safe_zone: "keep faces and captions clear of the top 10% and the bottom 20% of the frame",
      platforms: "TikTok, Instagram Reels, YouTube Shorts", ai_label: "on", convention_i_keep: "every episode ends on an open question", convention_i_break: "no slap scene: the conflict is a recipe, not a fight",
    },
    characters: [
      ch("mei-lin", "lead", "Mei Lin Tan", "to keep Ah Ma's shop open", "the ondeh-ondeh recipe card is missing and the shophouse sells in 30 days", "trusts numbers, not people: she will not ask for help",
        "27, low ponytail, pale blue office shirt with rolled sleeves, thin silver watch", "woman", ["low ponytail", "pale blue office shirt", "rolled sleeves", "thin silver watch"], "I can fix this. I just need the numbers.", ["silver watch"], "Woman, late twenties, Singapore English, quick and dry"),
      ch("vivian", "opponent", "Vivian Lau", "the ondeh-ondeh recipe, to launch it in 40 KuehLab outlets", "the recipe was never written down in full", "pride: she believes Ah Ma owed her the recipe",
        "52, sharp grey bob, cream blazer, jade bangle", "woman", ["sharp grey bob", "cream blazer", "jade bangle"], "Your grandmother promised it to me first.", ["cream blazer", "jade bangle"], "Woman, fifties, measured, low, never raises her voice"),
      ch("darren", "ally", "Darren Koh", "to close the sale and please his father", "he has loved this shop since he was a boy", "avoids conflict: he tells each side what it wants to hear",
        "30, short hair, white shirt, lanyard, property folder under one arm", "man", ["short hair", "white shirt", "lanyard", "property folder under one arm"], "Thirty days, Mei Lin. After that, the shop is sold.", ["property folder"], "Man, thirty, friendly, a little too smooth"),
    ],
    locations: [
      { id: "shop-night", name: "Shop interior, night", description: "Empty heritage kueh shop interior at night: glass counter, mosaic floor, one warm bulb, blue streetlight through shutter slats", lighting: "one warm tungsten bulb from above, teal shadows", keywords: ["shop", "counter", "interior", "doorway"], backplate: "" },
      { id: "five-foot-way", name: "Five-foot way", description: "Five-foot way outside a heritage shophouse at night: patterned floor tiles, a half-closed metal shutter, rain on the road beyond", lighting: "blue streetlight from the left, warm spill from the shop behind", keywords: ["five-foot", "outside", "street", "walkway"], backplate: "" },
    ],
    style: { look: "photorealistic drama, shallow depth of field, 35mm film grain, slow and tense", avoid: "readable text, text on screen, camera shake" },
    providers: { writing: defaultWriter(), image: process.env.LAHLAH_DEFAULT_IMAGE || "mock", video: "mock", voice: "mock" },
    created: "2026-11-20",
  };
}

const EPISODES: [number, string, string, string, string, number, string][] = [
  [1, "The Tin", "Mei Lin's hands open a dented biscuit tin: a row of recipe cards with one gap", "Darren arrives with the sale notice: the shophouse is sold in 30 days", "A voice note from Ah Ma plays: 'Don't trust Vivian...' and cuts off", 1, "Why must she not trust Vivian?"],
  [2, "The Offer", "A cream blazer sleeve slides SGD 50,000 in cash across the glass counter", "Vivian recites the recipe's ingredients almost exactly: she has made it before", "Vivian shows an old photo: young Vivian beside Ah Ma, who holds a recipe card torn in half", 2, "Who has the other half of the card?"],
  [3, "Half a Card", "Mei Lin peels back the tin's paper lining and finds half a recipe card", "She refuses Darren's help and bakes alone from half a recipe; the queue outside walks away", "Darren tastes one and says: 'This isn't hers. I ate hers every week for ten years.'", 3, "Can Darren taste his way to the missing half?"],
  [4, "The Regular", "Darren, sleeves rolled, tastes batch after batch with his eyes shut", "Mei Lin finds the buyer's name in Darren's folder: KuehLab Holdings", "The sale notice on the shutter has a new date: 3 days", 4, "Was Darren working for Vivian all along?"],
  [5, "The Other Half", "Mei Lin walks into a KuehLab outlet holding her half of the card", "Vivian reveals Ah Ma tore the card herself and gave each of them a half, so they would need each other", "Vivian holds her half over a lit stove flame", 5, "Will Vivian burn the only complete recipe?"],
  [6, "Ondeh Days", "The corner of the card catches fire above the flame", "Mei Lin stops grabbing for it, reads her half aloud and asks Vivian for help, for the first time", "Both names go up on the shop sign; under a loose floor tile, Darren finds a second tin", 5, "What is in the second tin?"],
];
export const sampleArc = (): ArcEpisode[] =>
  EPISODES.map(([n, title, hook, turn, cliffhanger, stakes, open_question]) => ({
    n, title, hook, turn, cliffhanger, stakes, open_question, status: "planned",
    payoff: n === 6 ? "Mei Lin asks for help for the first time; she and Vivian complete the recipe together and the shop stays open under both names." : "",
  }));

export const sampleBeats = (): Beat[] => [
  { beat: "hook", start_sec: 0, end_sec: 3, what_happens: "Hands open a dented biscuit tin: recipe cards with one gap", purpose: "an image that asks a question" },
  { beat: "setup", start_sec: 3, end_sec: 20, what_happens: "Mei Lin alone in the dark shop; old photo of Ah Ma; she counts the cards again", purpose: "who she is and what is missing" },
  { beat: "turn", start_sec: 20, end_sec: 34, what_happens: "Darren at the door with the sale notice: 30 days", purpose: "new information changes what she wants" },
  { beat: "escalation", start_sec: 34, end_sec: 52, what_happens: "Mei Lin alone again; her phone buzzes: a voice note from Ah Ma", purpose: "the stakes become personal" },
  { beat: "cliffhanger", start_sec: 52, end_sec: 60, what_happens: "Ah Ma's voice: 'Don't trust Vivian...' cut to black, end card", purpose: "an open question that is not answered" },
];

export const sampleScript = (): Script => ({
  title: "THE KUEH HEIRESS · EPISODE 1 · THE TIN",
  lines: [
    { time_sec: 3, kind: "VO", speaker: "Mei Lin", text: "Ah Ma left me forty-one recipes." },
    { time_sec: 8, kind: "VO", speaker: "Mei Lin", text: "The one that paid for this shop is gone." },
    { time_sec: 20, kind: "DIALOGUE", speaker: "Darren", text: "Thirty days, Mei Lin. After that, the shop is sold." },
    { time_sec: 27, kind: "DIALOGUE", speaker: "Mei Lin", text: "To who?" },
    { time_sec: 30, kind: "DIALOGUE", speaker: "Darren", text: "I can't say." },
    { time_sec: 44, kind: "VO", speaker: "Ah Ma, voice note", text: "Mei Mei, if you are hearing this, the tin is yours now." },
    { time_sec: 53, kind: "VO", speaker: "Ah Ma, voice note", text: "One thing. Don't trust Vivian..." },
    { time_sec: 58, kind: "END CARD", speaker: "typed in the editor", text: "EP 2 · TOMORROW 8PM" },
  ],
});

const SHOTS: [number, number, number, string, string, string, string, string, Shot["coverage"], string][] = [
  [1, 0, 3, "ECU", "hands with a silver watch and a dented biscuit tin", "the lid lifts to show recipe cards with one gap", "shop counter", "SFX lid scrape", "generate", "mei-lin"],
  [2, 3, 11, "MCU", "Mei Lin, low ponytail, blue office shirt", "she counts the cards with one finger", "shop interior, night", "VO Mei Lin", "generate", "mei-lin"],
  [3, 11, 20, "insert", "old photograph of Ah Ma at the counter in 1978", "slow push-in on the still image", "shop interior", "VO Mei Lin, room tone", "editor", ""],
  [4, 20, 27, "MS", "Darren, white shirt, property folder", "he steps through the shutter and holds out a sheet of paper", "shop doorway", "DIALOGUE Darren", "generate", "darren"],
  [5, 27, 34, "insert", "the sale notice: SOLD IN 30 DAYS", "typed notice over a blurred shop still", "shop doorway", "DIALOGUE Mei Lin, Darren", "editor", ""],
  [6, 34, 44, "CU", "Mei Lin, face in the upper third", "she looks from the paper to the tin", "shop interior, night", "SFX phone buzz, room tone", "generate", "mei-lin"],
  [7, 44, 53, "insert", "phone on the counter showing a voice-note waveform", "the waveform plays", "shop counter", "VO Ah Ma", "editor", ""],
  [8, 53, 60, "CU", "Mei Lin's reaction, then black", "her eyes lift from the phone", "shop interior, night", "VO Ah Ma cut off, silence, end card", "imply", "mei-lin"],
];
export const sampleShots = (): Shot[] => SHOTS.map(([shot, start_sec, end_sec, framing, subject, action, location, sound, coverage, character]) => ({ shot, start_sec, end_sec, framing, subject, action, location, sound, coverage, character }));

export function sampleContinuity(): Continuity {
  return {
    ...emptyContinuity(),
    facts: [
      { id: "sale-30", text: "The shophouse is sold in 30 days", established: 1, retired: 4 },
      { id: "card-missing", text: "The ondeh-ondeh recipe card is missing from the tin", established: 1, retired: 3 },
      { id: "warning", text: "Ah Ma's voice note warns Mei Lin not to trust Vivian", established: 1, retired: null },
      { id: "half-card", text: "Mei Lin holds one half of the torn recipe card; the other half is somewhere else", established: 3, retired: 6 },
      { id: "sale-3", text: "The sale date has moved: the shophouse is sold in 3 days", established: 4, retired: null },
    ],
    states: {
      "mei-lin": [
        { episode: 1, knows: "the shop is sold in 30 days; Ah Ma warned her about Vivian", has: "the tin with forty-one recipe cards", stance: "trusts nobody; has not met Vivian", look_change: "" },
        { episode: 3, knows: "Vivian has made the recipe before; Darren ate Ah Ma's kueh for ten years", has: "half of the ondeh-ondeh card", stance: "has refused Darren's help once", look_change: "" },
      ],
      darren: [{ episode: 1, knows: "who the buyer is, and will not say", has: "the sale notice", stance: "friendly to Mei Lin, loyal to his father", look_change: "" }],
    },
  };
}

/** Pictures shipped with a sample. They sit in public/, so the built app has them in dist/. */
const bundled = (id: string, name: string) => ["public", "dist"].map((d) => path.join(ROOT, d, "samples", id, `${name}.jpg`)).find((f) => fs.existsSync(f));

/** Reference stills: the bundled picture when the sample has one, else a mock card to look at. */
function seedRefs(series: Series): Series {
  const still = (key: string, label: string, prompt: string, aspect: string) => {
    const real = bundled(series.id, key);
    const file = `refs/${key}${real ? ".jpg" : ".svg"}`;
    const to = path.join(W.seriesDir(series.id), file);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    if (real) fs.copyFileSync(real, to);
    else fs.writeFileSync(to, svgCard({ kind: "image", label, prompt, aspect }));
    return file;
  };
  const shape = series.format.aspect_ratio;
  return {
    ...series,
    characters: series.characters.map((c) => ({ ...c, reference_image: still(`char-${c.id}`, `Character sheet: ${c.name}`, characterSheetPrompt(series, c), SHEET_ASPECT) })),
    locations: series.locations.map((l) => ({ ...l, backplate: still(`bg-${l.id}`, `Background: ${l.name}`, backplatePrompt(series, l), shape) })),
  };
}

export function seedSample(force = false): boolean {
  if (W.seriesExists(SAMPLE_ID) && !force) return false;
  if (force) fs.rmSync(W.seriesDir(SAMPLE_ID), { recursive: true, force: true });
  const series = sampleSeries();
  W.saveSeries(series);
  W.saveSeries(seedRefs(series));
  W.saveContinuity(SAMPLE_ID, sampleContinuity());
  W.saveSeason(SAMPLE_ID, { episodes: sampleArc() });
  W.saveBeats(SAMPLE_ID, 1, sampleBeats());
  W.saveScript(SAMPLE_ID, 1, sampleScript());
  W.saveShots(SAMPLE_ID, 1, sampleShots());
  return true;
}

/** The Last Cup: every episode written, boarded and prompted, ready for Muse. */
export function seedInterview(): boolean {
  if (W.seriesExists(INTERVIEW_ID)) return false;
  const series = interviewSeries(sampleSeries());
  W.saveSeries(series);
  W.saveSeries(seedRefs(series));
  W.saveContinuity(INTERVIEW_ID, { ...emptyContinuity(), ...interviewContinuity() });
  const arc = interviewArc();
  W.saveSeason(INTERVIEW_ID, { episodes: arc });
  for (const { n } of arc) {
    const ep = interviewEpisode(n);
    W.saveBeats(INTERVIEW_ID, n, ep.beats);
    W.saveScript(INTERVIEW_ID, n, ep.script);
    W.saveShots(INTERVIEW_ID, n, ep.shots);
    const dir = W.episodeDir(INTERVIEW_ID, n);
    W.saveStoryboard(INTERVIEW_ID, n, ep.storyboard.map((p) => {
      const name = `board-${pad2(p.shot)}.jpg`;
      const real = bundled(INTERVIEW_ID, `${epDir(n)}-shot-${pad2(p.shot)}`);
      if (!real) return p;
      fs.mkdirSync(path.join(dir, "assets"), { recursive: true });
      fs.copyFileSync(real, path.join(dir, "assets", name));
      return { ...p, image: path.relative(W.seriesDir(INTERVIEW_ID), path.join(dir, "assets", name)).split(path.sep).join("/") };
    }));
    P.buildPrompts(INTERVIEW_ID, n);
  }
  return true;
}

/** A blank series with the format rules already filled in, ready for your own story. */
export function newSeries(title: string, episodes: number, lengthSec: number, aspect?: string, kindId?: string): Series {
  const kind = findKind(kindId);
  const drama = kind.id === "drama";
  const shape = shapeOf(aspect);
  const base = sampleSeries();
  let id = slug(title);
  for (let i = 2; W.seriesExists(id); i++) id = `${slug(title)}-${i}`;
  const s: Series = {
    ...base,
    id,
    title: title.trim(),
    ...(!drama && { kind: kind.id }),
    client: "",
    genre: "",
    brief: "",
    fictional_note: drama ? "Every person, shop and brand in this series is fictional." : "Made with AI video tools.",
    logline: { text: "", event: "", lead: "", goal: "", loss: "" },
    series_question: "",
    format: { ...base.format, series_title: title.trim(), episode_count: episodes, episode_length_sec: lengthSec, release_cadence: drama ? "daily at 8.00 pm" : "", aspect_ratio: shape.id, resolution: resolutionOf(shape), convention_i_keep: drama ? "every episode ends on an open question" : "", convention_i_break: "" },
    characters: (drama ? (["lead", "opponent", "ally"] as const) : (["lead"] as const)).map((role) => ({ id: role, role, name: "", want: "", obstacle: "", flaw: "", look: "", noun: "person", identity: [], first_line: "", aliases: [], reference_image: "", voice: { direction: "" } })),
    locations: [{ id: "main", name: "Main location", description: "", lighting: "", keywords: [], backplate: "" }],
    created: new Date().toISOString().slice(0, 10),
  };
  W.saveSeries(s);
  W.saveSeason(id, { episodes: [] });
  return s;
}
