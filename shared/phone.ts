// The phone and tablet app. Pure: the Swift shell holds one Project as JSON, asks `screen()` what to
// show and `act()` / `setField()` what a tap or an edit changes. Every rule, draft and prompt comes
// from the same code the desktop app runs, so a series checked here passes the same checks there.
// The phone has no AI writer and films nothing: drafts are the practice writer's placeholders.
import { checkContinuity, emptyContinuity, syncContinuity } from "./continuity";
import { draftArc, draftBeats, draftScript, draftShots, retime } from "./draft";
import { shapeOf } from "./frame";
import { gateCount, GATE_WORDS, riskGate } from "./gate";
import { GENRES } from "./genres";
import { forKind, kindOf } from "./kinds";
import { framingWord, HOW_WORDS, PART_WORDS, plain } from "./plain";
import { buildPrompt, clipSeconds, filmShots, isPicture, promptsText, stillShots, stillsText } from "./prompt";
import { checkBeats, checkScript, checkSeries, checkShots, fmtTime, forceEditorForText } from "./rules";
import type { ArcEpisode, Character, CheckResult, Continuity, Episode, Location, Series } from "./types";
import { slug } from "./types";

export type PhoneEpisode = Pick<Episode, "n" | "beats" | "script" | "shots" | "storyboard" | "prompts">;
export interface Project {
  schema: "lahlah-drama-phone/1";
  series: Series;
  arc: ArcEpisode[];
  continuity: Continuity;
  episodes: PhoneEpisode[];
}

export type Tone = "ok" | "bad" | "warn" | "plain";
export interface Row {
  title: string;
  detail?: string;
  badge?: string;
  tone?: Tone;
  go?: string; // route to open
  copy?: string; // text the Copy button copies
  image?: string; // picture file name
  edit?: { path: string; value: string; label: string; long?: boolean; number?: boolean };
  action?: { id: string; confirm?: string; danger?: boolean };
  share?: { name: string; text: string };
}
export interface Card { title: string; detail: string; badge: string; tone: Tone; image?: string; go: string; level: number }
export interface Section { header?: string; footer?: string; rows: Row[]; cards?: Card[] }
export interface Screen { title: string; subtitle?: string; sections: Section[] }
export interface Result { project: Project; message?: string; go?: string }

const MIN_EP = 1;
const MAX_EP = 100;
const has = (rel: string) => isPicture(rel);
const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
const episode = (p: Project, n: number): PhoneEpisode => p.episodes.find((e) => e.n === n) ?? { n, beats: [], script: null, shots: [], storyboard: [], prompts: [] };
const full = (p: Project, n: number) => ({ ...episode(p, n), arc: p.arc.find((a) => a.n === n) ?? null, log: [], edl: [], assets: [], exported: [] }) as Episode;
const written = (e: PhoneEpisode) => e.beats.length > 0 || !!e.script || e.shots.length > 0;
const STEPS = ["beats", "script", "shots", "prompts"] as const;
const STEP_WORDS: Record<(typeof STEPS)[number], string> = { beats: "Outline of the episode", script: "Script", shots: "Shot list", prompts: "Prompts" };
const haveStep = (e: PhoneEpisode, s: (typeof STEPS)[number]) => (s === "script" ? !!e.script : e[s].length > 0);
const stepsDone = (e: PhoneEpisode) => STEPS.filter((s) => haveStep(e, s)).length;

// ------------------------------------------------------------------ new series
export const phoneGenres = () => GENRES.map((g) => ({ id: g.id, name: g.name, about: g.about, hue: g.hue, scenarios: g.scenarios }));

/** A new series with an outline already drafted. `base` lends the format rules (the bundled sample). */
export function newProject(base: Series, title: string, genre: string, idea: string, count: number, lengthSec: number, taken: string[] = [], today = ""): Project {
  const name = title.trim() || "My series";
  const n = Math.max(MIN_EP, Math.min(MAX_EP, Math.round(count) || 6));
  const len = Math.max(45, Math.min(180, Math.round(lengthSec) || 60));
  let id = slug(name) || "series";
  for (let i = 2; taken.includes(id); i++) id = `${slug(name) || "series"}-${i}`;
  const series: Series = {
    ...clone(base),
    id, title: name, client: "", genre, brief: idea.trim(),
    fictional_note: "Every person, shop and brand in this series is fictional.",
    logline: { text: "", event: "", lead: "", goal: "", loss: "" },
    series_question: "",
    format: { ...base.format, series_title: name, episode_count: n, episode_length_sec: len },
    characters: (["lead", "opponent", "ally"] as const).map((role) => ({ id: role, role, name: "", want: "", obstacle: "", flaw: "", look: "", noun: "person", identity: [], first_line: "", aliases: [], reference_image: "", voice: { direction: "" } })),
    locations: [{ id: "main", name: "Main location", description: "", lighting: "", keywords: [], backplate: "" }],
    created: today,
  };
  delete series.kind;
  return { schema: "lahlah-drama-phone/1", series, arc: draftArc(series, n), continuity: emptyContinuity(), episodes: [] };
}

/** What the library shows for one series. */
export function summary(p: Project) {
  const done = p.arc.filter((a) => stepsDone(episode(p, a.n)) === STEPS.length).length;
  return { id: p.series.id, title: p.series.title, genre: p.series.genre ?? "", episodes: p.arc.length, done, image: p.series.characters.map((c) => c.reference_image).find(has) ?? "", shape: shapeOf(p.series.format.aspect_ratio).id };
}

// ------------------------------------------------------------------ checks
function episodeChecks(p: Project, n: number): CheckResult[] {
  const { series } = p;
  const e = episode(p, n);
  const kind = kindOf(series);
  const f = series.format;
  return [
    ...(e.beats.length ? [checkBeats(e.beats, f.episode_length_sec, f.hook_deadline_sec)] : []),
    ...(e.script ? [checkScript(e.script, f.episode_length_sec, kind)] : []),
    ...(e.shots.length ? [checkShots(e.shots, f.episode_length_sec, f.hook_deadline_sec, kind)] : []),
  ].map((r) => forKind(r, kind));
}
const checkRows = (results: CheckResult[]): Row[] =>
  results.flatMap((r) => r.checks.filter((c) => !c.ok).map((c) => ({ title: cap(plain(c.rule)), detail: c.detail ? plain(c.detail) : undefined, badge: c.level === "advice" ? "Advice" : "Fix", tone: (c.level === "advice" ? "warn" : "bad") as Tone })));
const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
const failing = (results: CheckResult[]) => results.reduce((t, r) => t + r.checks.filter((c) => !c.ok && c.level !== "advice").length, 0);

// ------------------------------------------------------------------ screens
const text = (label: string, path: string, value: string | number | undefined, long = false, number = false): Row => ({
  title: label, detail: String(value ?? "") || "Tap to write", edit: { path, value: String(value ?? ""), label, long, number },
});

function seriesScreen(p: Project): Screen {
  const { series } = p;
  const results = [...checkSeries(series, p.arc), checkContinuity(p.series, p.arc, syncContinuity(p.continuity, p.arc))].map((r) => forKind(r, kindOf(series)));
  const bad = failing(results);
  const cards: Card[] = p.arc.map((a) => {
    const e = episode(p, a.n);
    const done = stepsDone(e);
    const picture = e.storyboard.map((s) => s.image).find(has);
    return { title: `${a.n}. ${a.title}`, detail: a.hook, badge: done === STEPS.length ? "Ready" : done ? `${done} of ${STEPS.length} steps` : "Outline only", tone: done === STEPS.length ? "ok" : done ? "warn" : "plain", image: picture, go: `ep:${a.n}`, level: a.stakes };
  });
  return {
    title: series.title,
    subtitle: [series.genre, `${p.arc.length} episodes of ${series.format.episode_length_sec} seconds`, shapeOf(series.format.aspect_ratio).id].filter(Boolean).join(" · "),
    sections: [
      { header: "Episodes, in order", footer: "Swipe sideways. The bar on each card shows how much is at stake: it should never fall.", rows: [], cards },
      { header: "1 Story and characters", rows: [
        { title: "Story", detail: series.logline.text || series.brief || "Write the one-sentence story", go: "story" },
        { title: "People", detail: series.characters.map((c) => c.name || c.role).join(", "), badge: String(series.characters.length), go: "people" },
        { title: "Places", detail: series.locations.map((l) => l.name).join(", "), badge: String(series.locations.length), go: "places" },
      ] },
      { header: "Checks", rows: [{ title: bad ? `${bad} to fix in the story and outline` : "The story and outline pass every rule", badge: bad ? "Fix" : "OK", tone: bad ? "bad" : "ok", go: "checks" }] },
      { header: "Episodes", rows: [
        { title: "Add an episode", action: { id: "addEpisode" } },
        ...(p.arc.length > MIN_EP ? [{ title: `Remove episode ${p.arc.length}`, action: { id: "removeEpisode", confirm: `Remove episode ${p.arc.length}${written(episode(p, p.arc.length)) ? " and everything written for it" : ""}?`, danger: true } }] : []),
      ] },
    ],
  };
}

function storyScreen(p: Project): Screen {
  const s = p.series;
  return { title: "Story", sections: [
    { header: "The series", rows: [text("Title", "series.title", s.title), text("Genre", "series.genre", s.genre), text("Storyline", "series.brief", s.brief, true)] },
    { header: "The story in one sentence", footer: "When [event], a [flawed lead] must [goal] before [deadline], or [what is lost]. 35 words or fewer.", rows: [
      text("The whole sentence", "logline.text", s.logline.text, true), text("When", "logline.event", s.logline.event), text("The lead", "logline.lead", s.logline.lead), text("Must", "logline.goal", s.logline.goal), text("Or lose", "logline.loss", s.logline.loss),
    ] },
    { header: "The question the last episode answers", rows: [text("Series question", "series.series_question", s.series_question, true)] },
    { header: "Look", rows: [text("Look of the series", "style.look", s.style.look, true), text("Keep out", "style.avoid", s.style.avoid, true), text("Note on fiction", "series.fictional_note", s.fictional_note, true)] },
  ] };
}

const ROLE_WORDS: Record<string, string> = { lead: "Lead", opponent: "Opponent", ally: "Ally" };
function peopleScreen(p: Project): Screen {
  return { title: "People", sections: [
    { footer: "The same people appear in every episode. Their fixed look words go into every prompt, word for word.", rows: p.series.characters.map((c) => ({ title: c.name || "No name yet", detail: [ROLE_WORDS[c.role] ?? c.role, c.want].filter(Boolean).join(" · "), image: has(c.reference_image) ? c.reference_image : undefined, go: `person:${c.id}` })) },
    { rows: [{ title: "Add a person", action: { id: "addPerson" } }] },
  ] };
}
function personScreen(p: Project, c: Character): Screen {
  const k = `person:${c.id}`;
  const used = p.episodes.some((e) => e.shots.some((s) => s.character === c.id));
  return { title: c.name || "Person", subtitle: ROLE_WORDS[c.role] ?? c.role, sections: [
    ...(has(c.reference_image) ? [{ header: "Character sheet", rows: [{ title: "Front, back and face", image: c.reference_image }] }] : []),
    { header: "Who", rows: [text("Name", `${k}.name`, c.name), text("Wants", `${k}.want`, c.want, true), text("In the way", `${k}.obstacle`, c.obstacle, true), text("Flaw", `${k}.flaw`, c.flaw, true), text("First line", `${k}.first_line`, c.first_line, true)] },
    { header: "Look", footer: "Fixed look words: two to four things that never change, with commas between them. \"The word for this person\" is woman, man, girl, boy and so on.", rows: [text("Look", `${k}.look`, c.look, true), text("Fixed look words", `${k}.identity`, c.identity.join(", ")), text("The word for this person", `${k}.noun`, c.noun), text("Voice", `${k}.voice`, c.voice.direction, true)] },
    ...(used ? [] : [{ rows: [{ title: "Remove this person", action: { id: `removePerson:${c.id}`, confirm: `Remove ${c.name || "this person"}?`, danger: true } }] }]),
  ] };
}
function placesScreen(p: Project): Screen {
  return { title: "Places", sections: [
    { footer: "A place is drawn empty: its light, no people, no readable signs.", rows: p.series.locations.map((l) => ({ title: l.name || "No name yet", detail: l.lighting, image: has(l.backplate) ? l.backplate : undefined, go: `place:${l.id}` })) },
    { rows: [{ title: "Add a place", action: { id: "addPlace" } }] },
  ] };
}
function placeScreen(p: Project, l: Location): Screen {
  const k = `place:${l.id}`;
  const used = p.episodes.some((e) => e.prompts.some((x) => x.location_id === l.id));
  return { title: l.name || "Place", sections: [
    ...(has(l.backplate) ? [{ header: "Background picture", rows: [{ title: l.name, image: l.backplate }] }] : []),
    { rows: [text("Name", `${k}.name`, l.name), text("What it looks like, empty", `${k}.description`, l.description, true), text("Light", `${k}.lighting`, l.lighting, true), text("Words that mean this place", `${k}.keywords`, l.keywords.join(", "))] },
    ...(used || p.series.locations.length < 2 ? [] : [{ rows: [{ title: "Remove this place", action: { id: `removePlace:${l.id}`, confirm: `Remove ${l.name || "this place"}?`, danger: true } }] }]),
  ] };
}

function checksScreen(p: Project): Screen {
  const results = [...checkSeries(p.series, p.arc), checkContinuity(p.series, p.arc, syncContinuity(p.continuity, p.arc))].map((r) => forKind(r, kindOf(p.series)));
  const rows = checkRows(results);
  return { title: "Checks", subtitle: "The same rules the course checkers use", sections: [
    { header: rows.length ? "To look at" : undefined, rows: rows.length ? rows : [{ title: "Nothing to fix", badge: "OK", tone: "ok" }] },
    { header: "What was checked", rows: results.map((r) => ({ title: plain(r.name), detail: plain(r.summary), badge: r.ok ? "OK" : "Fix", tone: r.ok ? "ok" : "bad" })) },
  ] };
}

function episodeScreen(p: Project, a: ArcEpisode): Screen {
  const e = episode(p, a.n);
  const k = `arc:${a.n}`;
  const last = a.n === p.arc.length;
  const missing = STEPS.filter((s) => !haveStep(e, s));
  const bad = failing(episodeChecks(p, a.n));
  const gate = e.prompts.length ? gateCount(riskGate(p.series, full(p, a.n), syncContinuity(p.continuity, p.arc), has)) : null;
  return { title: `Episode ${a.n}`, subtitle: a.title, sections: [
    { header: "Outline", rows: [
      text("Title", `${k}.title`, a.title), text("First image", `${k}.hook`, a.hook, true), text("Surprise", `${k}.turn`, a.turn, true), text("Ending", `${k}.cliffhanger`, a.cliffhanger, true),
      text("Question left open", `${k}.open_question`, a.open_question, true), text("How much is at stake, 1 to 5", `${k}.stakes`, a.stakes, false, true),
      ...(last ? [text("How the series question is answered", `${k}.payoff`, a.payoff, true)] : []),
    ] },
    { header: "2 Write and plan", footer: "A practice draft has the right shape and placeholder words that start with DRAFT. Replace them with your own. The desktop app can write with AI.", rows: [
      ...STEPS.map((s) => ({ title: STEP_WORDS[s], detail: s === "beats" ? `${e.beats.length} parts` : s === "script" ? `${e.script?.lines.length ?? 0} lines` : s === "shots" ? `${e.shots.length} shots` : `${e.prompts.length} clips to film with AI`, badge: haveStep(e, s) ? "Done" : "Not yet", tone: (haveStep(e, s) ? "ok" : "plain") as Tone, go: haveStep(e, s) ? `ep:${a.n}:${s}` : undefined })),
      ...(missing.length ? [{ title: `Write a practice draft of ${missing.length === STEPS.length ? "every step" : "the missing steps"}`, action: { id: `write:${a.n}` } }] : []),
    ] },
    ...(written(e) ? [{ header: "Checks", rows: [
      { title: bad ? `${bad} to fix in this episode` : "This episode passes every rule", badge: bad ? "Fix" : "OK", tone: (bad ? "bad" : "ok") as Tone, go: `ep:${a.n}:checks` },
      ...(gate ? [{ title: "Check before filming", detail: `${gate.go} ready, ${gate.fix} to fix, ${gate.route} to make another way`, badge: gate.fix + gate.route ? "Look" : "OK", tone: (gate.fix ? "bad" : gate.route ? "warn" : "ok") as Tone, go: `ep:${a.n}:gate` }] : []),
      { title: "Start this episode again", action: { id: `clear:${a.n}`, confirm: `Remove the outline of the episode, script, shot list and prompts of episode ${a.n}? The title and the story outline stay.`, danger: true } },
    ] }] : []),
  ] };
}

function stepScreen(p: Project, a: ArcEpisode, step: string): Screen | null {
  const { series } = p;
  const e = episode(p, a.n);
  const ep = full(p, a.n);
  const sub = `Episode ${a.n}: ${a.title}`;
  if (step === "beats") return { title: STEP_WORDS.beats, subtitle: sub, sections: e.beats.map((b, i) => ({ header: `${plain(PART_WORDS[b.beat] ?? b.beat)} · ${fmtTime(b.start_sec)} to ${fmtTime(b.end_sec)}`, rows: [text("What happens", `beat:${a.n}:${i}.what_happens`, b.what_happens, true), text("Why it is there", `beat:${a.n}:${i}.purpose`, b.purpose, true)] })) };
  if (step === "script") return { title: "Script", subtitle: e.script?.title ?? sub, sections: [
    { footer: "Spoken lines stay short: 12 words or fewer.", rows: (e.script?.lines ?? []).map((l, i) => ({ ...text(`${fmtTime(l.time_sec)} · ${l.kind === "VO" ? "Voice" : l.kind === "DIALOGUE" ? "Spoken" : l.kind === "SFX" ? "Sound" : "End card"} · ${l.speaker}`, `line:${a.n}:${i}.text`, l.text, true) })) },
    { rows: [{ title: "Share the script", share: { name: `script-ep${String(a.n).padStart(2, "0")}.txt`, text: [e.script?.title ?? "", "", ...(e.script?.lines ?? []).map((l) => `${fmtTime(l.time_sec)}  ${l.kind}  ${l.speaker}: ${l.text}`)].join("\n") } }] },
  ] };
  if (step === "shots") return { title: "Shot list", subtitle: sub, sections: e.shots.map((s) => {
    const board = e.storyboard.find((b) => b.shot === s.shot);
    const k = `shot:${a.n}:${s.shot}`;
    return { header: `Shot ${s.shot} · ${fmtTime(s.start_sec)} to ${fmtTime(s.end_sec)} · ${framingWord(s.framing)} · ${HOW_WORDS[s.coverage] ?? s.coverage}`, rows: [
      ...(board && has(board.image) ? [{ title: board.composition, detail: [board.camera, board.mood].filter(Boolean).join(" · "), image: board.image }] : []),
      text("Who or what", `${k}.subject`, s.subject, true), text("What happens", `${k}.action`, s.action, true), text("Place", `${k}.location`, s.location), text("Sound", `${k}.sound`, s.sound, true), text("Seconds", `${k}.seconds`, s.end_sec - s.start_sec, false, true),
    ] };
  }) };
  if (step === "prompts") {
    const film = filmShots(series, ep, has).filter((f) => f.prompt);
    const stills = stillShots(series, ep, has);
    const nn = String(a.n).padStart(2, "0");
    return { title: "Prompts", subtitle: sub, sections: [
      { header: "Take them to a video tool", footer: "Paste a prompt into Meta AI, ChatGPT or another video tool, attach the pictures it names in that order, and save the clip under the name given.", rows: [
        { title: "Share every prompt of this episode", share: { name: `prompts-ep${nn}.txt`, text: promptsText(series, ep, has) } },
        ...(stills.length ? [{ title: "Share the still pictures and typed words", share: { name: `stills-ep${nn}.txt`, text: stillsText(series, ep, has) } }] : []),
      ] },
      ...film.map((f) => ({ header: `Shot ${f.shot.shot} · film with AI · ${f.seconds} seconds · ${f.file}`, footer: f.attach.length ? `Attach: ${f.attach.map((x) => (x.image ? `Image ${x.image} ${x.name}` : `${x.name} (no picture yet)`)).join(", ")}` : undefined, rows: [
        { title: f.text, copy: f.text },
        ...f.attach.filter((x) => x.image).map((x) => ({ title: `Image ${x.image}: ${x.name}`, image: x.path })),
      ] })),
      ...stills.map((s) => ({ header: `Shot ${s.shot.shot} · ${HOW_WORDS[s.shot.coverage] ?? s.shot.coverage} · ${s.file}`, footer: s.note, rows: [
        ...(s.text ? [{ title: s.text, copy: s.text }] : []),
        ...s.words.map((w) => ({ title: w.text, detail: w.on === "black" ? "Type on a black background" : "Type over the picture", copy: w.text })),
      ] })).filter((s) => s.rows.length),
    ] };
  }
  if (step === "checks") {
    const results = episodeChecks(p, a.n);
    const rows = checkRows(results);
    return { title: "Checks", subtitle: sub, sections: [
      { header: rows.length ? "To look at" : undefined, rows: rows.length ? rows : [{ title: "Nothing to fix", badge: "OK", tone: "ok" }] },
      { header: "What was checked", rows: results.map((r) => ({ title: plain(r.name), detail: plain(r.summary), badge: r.ok ? "OK" : "Fix", tone: (r.ok ? "ok" : "bad") as Tone })) },
    ] };
  }
  if (step === "gate") {
    const gate = riskGate(series, ep, syncContinuity(p.continuity, p.arc), has);
    return { title: "Check before filming", subtitle: sub, sections: [
      { footer: "Fixed rules look at each shot before you spend time or credits on it. No AI model judges your work.", rows: gate.map((g) => ({ title: `Shot ${g.shot}`, detail: g.risks.map((r) => `${r.text} ${r.fix}`).join("\n") || "Nothing risky found.", badge: GATE_WORDS[g.verdict], tone: (g.verdict === "go" ? "ok" : g.verdict === "fix" ? "bad" : "warn") as Tone })) },
    ] };
  }
  return null;
}

/** What to show for a route: "series", "story", "people", "person:<id>", "places", "place:<id>", "checks", "ep:<n>", "ep:<n>:<step>". */
export function screen(p: Project, route: string): Screen {
  const [head, id, step] = route.split(":");
  if (head === "story") return storyScreen(p);
  if (head === "people") return peopleScreen(p);
  if (head === "places") return placesScreen(p);
  if (head === "checks") return checksScreen(p);
  const c = head === "person" && p.series.characters.find((x) => x.id === id);
  if (c) return personScreen(p, c);
  const l = head === "place" && p.series.locations.find((x) => x.id === id);
  if (l) return placeScreen(p, l);
  const a = head === "ep" && p.arc.find((x) => x.n === Number(id));
  if (a) return (step && stepScreen(p, a, step)) || episodeScreen(p, a);
  return seriesScreen(p);
}

// ------------------------------------------------------------------ changes
const list = (v: string) => v.split(",").map((x) => x.trim()).filter(Boolean);
const putEpisode = (p: Project, e: PhoneEpisode) => { p.episodes = [...p.episodes.filter((x) => x.n !== e.n), e].sort((x, y) => x.n - y.n); };
/** After the shot list changes: readable text goes to the editor, and the prompts follow the shots. */
function afterShots(p: Project, e: PhoneEpisode) {
  e.shots = forceEditorForText(e.shots).shots;
  if (e.prompts.length) e.prompts = e.shots.filter((s) => s.coverage === "generate").map((s) => buildPrompt(p.series, s));
}
/** The people and places changed: every prompt is built again, so the fixed look words are the current ones. */
function rebuildPrompts(p: Project) {
  for (const e of p.episodes) if (e.prompts.length) e.prompts = e.shots.filter((s) => s.coverage === "generate").map((s) => buildPrompt(p.series, s));
}

/** One edited field. `path` is "<thing>.<field>", as the screens give it. */
export function setField(project: Project, path: string, raw: string): Result {
  const p = clone(project);
  const value = raw.trim();
  const dot = path.lastIndexOf(".");
  const [kind, a, b] = path.slice(0, dot).split(":");
  const field = path.slice(dot + 1);
  const s = p.series as unknown as Record<string, unknown>;
  if (kind === "series") {
    if (field === "title" && !value) return { project, message: "The series needs a title." };
    s[field] = value;
    if (field === "title") p.series.format.series_title = value;
  } else if (kind === "logline") (p.series.logline as unknown as Record<string, string>)[field] = value;
  else if (kind === "style") (p.series.style as unknown as Record<string, string>)[field] = value;
  else if (kind === "person") {
    const c = p.series.characters.find((x) => x.id === a);
    if (!c) return { project };
    if (field === "identity") c.identity = list(value);
    else if (field === "voice") c.voice.direction = value;
    else (c as unknown as Record<string, string>)[field] = value;
    rebuildPrompts(p);
  } else if (kind === "place") {
    const l = p.series.locations.find((x) => x.id === a);
    if (!l) return { project };
    if (field === "keywords") l.keywords = list(value);
    else (l as unknown as Record<string, string>)[field] = value;
    rebuildPrompts(p);
  } else if (kind === "arc") {
    const e = p.arc.find((x) => x.n === Number(a));
    if (!e) return { project };
    if (field === "stakes") {
      const n = Math.round(Number(value));
      if (!(n >= 1 && n <= 5)) return { project, message: "Give a number from 1 to 5." };
      e.stakes = n;
    } else (e as unknown as Record<string, string>)[field] = value;
  } else {
    const e = clone(episode(p, Number(a)));
    const i = Number(b);
    if (kind === "beat" && e.beats[i]) (e.beats[i] as unknown as Record<string, string>)[field] = value;
    else if (kind === "line" && e.script?.lines[i]) e.script.lines[i].text = value;
    else if (kind === "shot") {
      const shot = e.shots.find((x) => x.shot === i);
      if (!shot) return { project };
      if (field === "seconds") {
        const n = Math.round(Number(value));
        if (!(n >= 1 && n <= 10)) return { project, message: "A shot is 1 to 10 seconds." };
        shot.end_sec = shot.start_sec + n;
        e.shots = retime(e.shots);
      } else (shot as unknown as Record<string, string>)[field] = value;
      const before = e.shots.find((x) => x.shot === i)?.coverage;
      afterShots(p, e);
      putEpisode(p, e);
      const now = e.shots.find((x) => x.shot === i)?.coverage;
      return { project: p, message: before !== now && now === "editor" ? "This shot shows readable text, so it is now made in the editor." : undefined };
    } else return { project };
    putEpisode(p, e);
  }
  return { project: p };
}

const freshId = (base: string, taken: string[]) => { let id = base; for (let i = 2; taken.includes(id); i++) id = `${base}-${i}`; return id; };

/** A tapped button. */
export function act(project: Project, id: string): Result {
  const p = clone(project);
  const [name, arg] = id.split(":");
  const { series } = p;
  if (name === "write") {
    const arc = p.arc.find((x) => x.n === Number(arg));
    if (!arc) return { project };
    const e = clone(episode(p, arc.n));
    const did: string[] = [];
    if (!e.beats.length) { e.beats = draftBeats(series, arc); did.push("outline"); }
    if (!e.script) { e.script = draftScript(series, arc, e.beats); did.push("script"); }
    if (!e.shots.length) { e.shots = forceEditorForText(draftShots(series, arc, e.beats, e.script)).shots; did.push("shot list"); }
    if (!e.prompts.length) { e.prompts = e.shots.filter((s) => s.coverage === "generate").map((s) => buildPrompt(series, s)); did.push("prompts"); }
    putEpisode(p, e);
    if (arc.status === "planned") arc.status = "scripted";
    return { project: p, message: did.length ? `Episode ${arc.n}: practice draft of the ${did.join(", ")}.` : "Nothing was missing." };
  }
  if (name === "clear") {
    p.episodes = p.episodes.filter((e) => e.n !== Number(arg));
    const arc = p.arc.find((x) => x.n === Number(arg));
    if (arc) arc.status = "planned";
    return { project: p, message: `Episode ${arg} is back to its outline.` };
  }
  if (name === "addEpisode") {
    if (p.arc.length >= MAX_EP) return { project, message: `A series has at most ${MAX_EP} episodes.` };
    const n = p.arc.length + 1;
    // The old last episode stops being the ending: its answer moves to the new last one.
    const grown = draftArc(series, n, p.arc.map((e) => ({ ...e, payoff: "" })));
    grown[n - 1].payoff = p.arc[n - 2]?.payoff || grown[n - 1].payoff;
    p.arc = grown;
    series.format.episode_count = n;
    return { project: p, message: `Episode ${n} added at the end.`, go: `ep:${n}` };
  }
  if (name === "removeEpisode") {
    if (p.arc.length <= MIN_EP) return { project, message: "A series needs at least one episode." };
    const n = p.arc.length;
    const payoff = p.arc[n - 1].payoff;
    p.arc = p.arc.slice(0, -1);
    p.arc[n - 2].payoff ||= payoff;
    p.episodes = p.episodes.filter((e) => e.n !== n);
    series.format.episode_count = n - 1;
    return { project: p, message: `Episode ${n} removed.` };
  }
  if (name === "addPerson") {
    const cid = freshId("person", series.characters.map((c) => c.id));
    series.characters.push({ id: cid, role: "ally", name: "", want: "", obstacle: "", flaw: "", look: "", noun: "person", identity: [], first_line: "", aliases: [], reference_image: "", voice: { direction: "" } });
    return { project: p, go: `person:${cid}` };
  }
  if (name === "removePerson") {
    if (p.episodes.some((e) => e.shots.some((s) => s.character === arg))) return { project, message: "This person is in a shot list. Take them out of the shots first." };
    series.characters = series.characters.filter((c) => c.id !== arg);
    for (const a of p.arc) if (a.cast) a.cast = a.cast.filter((x) => x !== arg);
    return { project: p, go: "back" };
  }
  if (name === "addPlace") {
    const lid = freshId("place", series.locations.map((l) => l.id));
    series.locations.push({ id: lid, name: "", description: "", lighting: "", keywords: [], backplate: "" });
    return { project: p, go: `place:${lid}` };
  }
  if (name === "removePlace") {
    if (series.locations.length < 2) return { project, message: "A series needs at least one place." };
    if (p.episodes.some((e) => e.prompts.some((x) => x.location_id === arg))) return { project, message: "This place is used in a prompt. Change those shots first." };
    series.locations = series.locations.filter((l) => l.id !== arg);
    for (const a of p.arc) if (a.places) a.places = a.places.filter((x) => x !== arg);
    return { project: p, go: "back" };
  }
  return { project };
}

/** Seconds of AI clips an episode asks for: shown nowhere yet, used by the tests to prove the prompts follow the shots. */
export const filmSeconds = (p: Project, n: number) => episode(p, n).prompts.reduce((t, x) => t + clipSeconds(x), 0);
