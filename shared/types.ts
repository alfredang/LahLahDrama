// Data model of LahLah Drama. The vocabulary follows the course "Create Micro Drama with AI"
// (TGS-2026066846): logline in four parts, want / obstacle / flaw, hook / turn / cliffhanger,
// stakes 1 to 5, coverage = generate | imply | editor, five-part prompts, the Prompt Log.

export type Coverage = "generate" | "imply" | "editor";
export type CharacterRole = "lead" | "opponent" | "ally" | "other";

export interface Logline {
  text: string; // the whole sentence, 35 words or fewer
  event: string; // When [event]
  lead: string; // a [flawed lead]
  goal: string; // must [goal] before [deadline]
  loss: string; // or [what is lost]
}

export interface FormatSheet {
  series_title: string;
  episode_length_sec: number;
  episode_count: number;
  release_cadence: string;
  aspect_ratio: string;
  resolution: string;
  hook_deadline_sec: number;
  caption_style: string;
  safe_zone: string;
  platforms: string;
  ai_label: string;
  convention_i_keep: string;
  convention_i_break: string;
}

export interface Character {
  id: string; // file-safe, e.g. "mei-lin"
  role: CharacterRole;
  name: string;
  want: string;
  obstacle: string;
  flaw: string;
  look: string; // the course's "look" cell, free text
  noun: string; // "woman", "man": used in "the woman in Image 1"
  identity: string[]; // the fixed identity words. Never reworded; injected into every prompt.
  first_line: string;
  aliases: string[]; // extra words that mean this character in a shot row, e.g. "silver watch"
  reference_image: string; // path relative to the series folder, "" until generated
  reference_set?: ReferenceView[]; // extra views of the same person, on top of the three-panel sheet
  voice: { direction: string; higgsfield_voice_id?: string; higgsfield_voice_type?: string; higgsfield_variant?: string };
}

export interface ReferenceView {
  view: string; // "Profile", "Opposite side"
  prompt: string;
  image: string; // path relative to the series folder, "" until generated
}
export interface StoryboardPanel {
  shot: number;
  composition: string;
  camera: string;
  mood: string;
  image: string; // path relative to the series folder, "" until generated
}

export interface Location {
  id: string; // e.g. "shop-night"
  name: string;
  description: string; // the backplate prompt: empty place, time of day, no people, no readable signs
  lighting: string; // reused as the LIGHTING line
  keywords: string[]; // words in a shot's location cell that mean this place
  backplate: string; // path relative to the series folder
  reference_set?: ReferenceView[]; // the same empty place from other sides, on top of the backplate
}

export interface StepProviders {
  writing: string; // provider id for arc, beats, script, shots
  image: string; // character sheets, backplates
  video: string; // generate shots
  voice: string; // voice lines
}

export interface Series {
  schema: "lahlah-drama/1";
  id: string; // folder name
  kind?: "drama" | "advert" | "explainer" | "short-film" | "social"; // absent = a micro drama series
  title: string;
  client: string;
  genre?: string; // "workplace drama, hidden identity"
  brief: string;
  fictional_note: string;
  logline: Logline;
  series_question: string; // the question the last episode must answer
  format: FormatSheet;
  characters: Character[];
  locations: Location[];
  style: { look: string; avoid: string };
  providers: StepProviders;
  created: string;
}

export interface ArcEpisode {
  n: number;
  title: string;
  hook: string;
  turn: string;
  cliffhanger: string;
  stakes: number; // 1 to 5, never falls
  open_question: string; // ends with "?"
  payoff: string; // last episode only: how the series question is answered
  status: "planned" | "scripted" | "generated" | "cut";
  cast?: string[]; // character ids planned for this episode on the studio canvas, before any shot exists
  places?: string[]; // location ids planned for this episode
}

export interface Season {
  episodes: ArcEpisode[];
}

// Continuity for long series: what has happened, what is still open, where each person stands.
export interface CharacterState {
  episode: number; // state after this episode
  knows: string;
  has: string;
  stance: string; // towards the other characters
  look_change: string; // "" keeps the character sheet as it is
}
export interface Fact {
  id: string;
  text: string; // "The shophouse is sold in 30 days"
  established: number; // episode number
  retired: number | null; // episode where it stops being true
}
export interface Continuity {
  summaries: Record<string, string>; // episode number -> one or two lines
  facts: Fact[];
  threads: { question: string; opened: number; answered: number | null }[];
  states: Record<string, CharacterState[]>; // character id -> states, ascending by episode
}

export interface Beat {
  beat: string; // hook | setup | turn | escalation | cliffhanger
  start_sec: number;
  end_sec: number;
  what_happens: string;
  purpose: string;
}

export interface ScriptLine {
  time_sec: number;
  kind: "VO" | "DIALOGUE" | "END CARD" | "SFX";
  speaker: string; // "Mei Lin", "Ah Ma, voice note", "typed in the editor"
  text: string;
}
export interface Script {
  title: string; // "THE KUEH HEIRESS · EPISODE 1 · THE TIN"
  lines: ScriptLine[];
}

export interface Shot {
  shot: number;
  start_sec: number;
  end_sec: number;
  framing: string; // ECU, CU, MCU, MS, WS, insert
  subject: string;
  action: string;
  location: string;
  sound: string;
  coverage: Coverage;
  character: string; // character id, "" when no bible character is in frame (app column; the course CSV has none)
}

export interface PromptParts {
  shot_type: string;
  subject: string;
  action: string;
  lighting: string;
  style: string;
  audio: string;
  avoid: string;
}
export const PROMPT_PART_LABELS: [keyof PromptParts, string][] = [
  ["shot_type", "SHOT TYPE"],
  ["subject", "SUBJECT"],
  ["action", "ACTION"],
  ["lighting", "LIGHTING"],
  ["style", "STYLE"],
  ["audio", "AUDIO"],
  ["avoid", "AVOID"],
];

export interface ShotPrompt {
  shot: number;
  duration_sec: number;
  parts: PromptParts;
  references: string[]; // paths relative to the series folder: character sheet, backplate
  character: string;
  location_id: string;
  generated_parts?: PromptParts; // the parts as they were when the last version was generated
  pending_change?: string; // the ONE change made since the last generated version; cleared when the next version is made
}

export interface PromptLogRow {
  shot: string; // "1", "char-mei-lin", "bg-shop-night", "voice-ah-ma", "DISCLOSURE"
  version: string;
  tool: string; // "Mock video", "Higgsfield video (seedance_2_5)"
  prompt: string;
  result_vs_script: string;
  change_made: string;
  accepted: string; // "yes" | "no" | ""
  asset: string; // app column: file relative to the episode folder
}

export interface EdlRow {
  shot: string; // number, or "META:captions_in_safe_zone" etc.
  in_sec: string;
  out_sec: string;
  length_sec: string;
  reason_for_the_cut: string;
  continuity_fix: string;
}

export interface Check {
  rule: string;
  ok: boolean;
  detail?: string;
  level?: "rule" | "advice"; // advice never fails the result
}
export interface CheckResult {
  name: string;
  checks: Check[];
  ok: boolean;
  summary: string;
}

export interface Episode {
  n: number;
  arc: ArcEpisode | null;
  beats: Beat[];
  script: Script | null;
  shots: Shot[];
  storyboard: StoryboardPanel[];
  prompts: ShotPrompt[];
  log: PromptLogRow[];
  edl: EdlRow[];
  assets: string[]; // files in episodes/epNN/assets
  exported: string[]; // files in episodes/epNN/export
}

export interface ProviderInfo {
  id: string;
  kind: "writing" | "image" | "video" | "voice";
  label: string;
  available: boolean;
  paid: boolean;
  status: "verified" | "unverified" | "stub";
  note: string;
}

export interface Settings {
  allow_paid: boolean; // off until you switch it on in Settings
  max_jobs_per_run: number;
  max_credits_per_run: number;
  theme: Theme;
}
/** Kept with the settings, not in the browser: the desktop app opens on a new port, so its browser storage starts empty. */
export type Theme = "light" | "dark" | "system";

export interface JobPlan {
  kind: "image" | "video" | "voice";
  target: string; // shot number or asset id
  provider: string;
  seconds: number;
  credits: number | null; // null = the provider could not quote it
  note: string;
}
export interface BatchEstimate {
  token: string; // echo it back to confirm exactly this batch
  jobs: JobPlan[];
  later?: number; // scope "sets": pictures still to draw after this batch
  total_credits: number;
  unknown_cost: boolean;
  paid: boolean;
  allowed: boolean;
  blocked_reason: string;
  cap_jobs: number;
  cap_credits: number;
}

export interface AutopilotOptions {
  idea: string;
  episodes: number; // planned in the season arc
  produce: number; // how many of them to write and film now
  sheets: boolean; // draw character sheets and backplates
  frames: boolean; // draw storyboard frames
  video: "none" | "mock" | "seedance-2.5" | "higgsfield-mcp" | "paste";
}
export interface AutopilotRun {
  status: "running" | "confirm" | "done" | "stopped" | "failed";
  options: AutopilotOptions;
  stage: string;
  done: number;
  total: number;
  notes: string[];
  started: string;
  quote?: { shots: { episode: number; shot: number; credits: number }[]; balance: number | null; cap: number };
}

export const pad2 = (n: number) => String(n).padStart(2, "0");
export const epDir = (n: number) => `ep${n < 100 ? pad2(n) : n}`;
export const slug = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "series";
