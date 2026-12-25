// The writing steps of the episode pipeline. Each step has two halves:
//   1. a brief for a writing agent (Claude Code, Codex, or an API) that carries the course rules and
//      the story so far, and asks for JSON only;
//   2. a deterministic draft, used by the mock writer and as a fallback, so the pipeline runs with no key.
// Whatever the writer returns goes through the same rule checks before it is saved.
import { LINE_WORD_LIMIT, MAX_SHOT_SEC, forceEditorForText, shotCountRange, wordLimit } from "./rules";
import { type Kind, isDrama, kindOf, scriptTitle } from "./kinds";
import type { ArcEpisode, Beat, Coverage, Script, ScriptLine, Series, Shot } from "./types";

const an = (noun: string) => `${/^[aeiou]/i.test(noun) ? "an" : "a"} ${noun}`;
export const writerSystem = (series: Series) =>
  `You are the staff writer on ${isDrama(series) ? "a micro drama series" : an(kindOf(series).noun)} made with AI video tools. ` +
  "You write tight, concrete, filmable material: pictures first, few words, one idea per line. " +
  "Every person, shop and brand is fictional. Reply with JSON only, no prose and no code fence.";

/** What a brief says about a project that is not a micro drama. */
const kindLine = (kind: Kind) => (kind.parts ? `KIND: this is ${an(kind.noun)}, not a drama series. ${kind.about} The five parts mean: ${kind.parts}. Where a rule below says cliffhanger, write that closing message.` : "");
const round = (n: number) => Math.round(n);
/** A character's first name for draft text, or a plain stand-in while the bible is still empty. */
const shortName = (series: Series, role: string, fallback: string) => series.characters.find((c) => c.role === role)?.name.trim().split(" ")[0] || fallback;

// ------------------------------------------------------------------ season arc
export function arcBrief(series: Series, count: number, context: string, keep: ArcEpisode[] = []): string {
  return [
    context,
    "",
    kindLine(kindOf(series)),
    `TASK: plan the season arc for ${count} episodes of ${series.format.episode_length_sec} seconds each.`,
    keep.length ? `Keep episodes 1 to ${keep.length} exactly as given below and continue from there:\n${JSON.stringify(keep)}` : "",
    "RULES:",
    "- Each episode has a title, a hook (the first image, on screen by second 3), a turn (new information that changes what the lead wants) and a cliffhanger.",
    ...(isDrama(series)
      ? [
          "- stakes is a whole number 1 to 5 and never falls from one episode to the next. The last episode reaches the highest stakes.",
          "- Every cliffhanger is new. None is a fake-out: no dream, prank, joke or 'it was nothing'.",
          "- Every episode ends on an open_question that ends with a question mark.",
          `- The last episode pays off the series question: "${series.series_question}". Put how in its payoff field; other episodes have payoff "".`,
        ]
      : ['- stakes is 1 for every video. open_question is the question the video answers for the viewer. payoff is "".']),
    "- Use only the characters and locations in the bible. Nothing may contradict the story so far.",
    `OUTPUT: {"episodes":[{"n":1,"title":"","hook":"","turn":"","cliffhanger":"","stakes":1,"open_question":"","payoff":""}]} with exactly ${count} rows.`,
  ]
    .filter(Boolean)
    .join("\n");
}

/** Stakes that climb from 1 to 5 across any number of episodes and never fall. */
export function stakesRamp(count: number): number[] {
  return Array.from({ length: count }, (_, i) => (count <= 1 ? 5 : Math.min(5, 1 + Math.floor((i * 5) / count))));
}

const PRESSURES = [
  ["finds a clue", "the clue points at {opp}"],
  ["is offered a way out", "the offer has a price {lead} cannot pay"],
  ["tries alone and fails", "{ally} saw the whole thing"],
  ["accepts help", "the helper is hiding something"],
  ["confronts {opp}", "{opp} knows more than {lead} does"],
  ["loses ground", "the deadline moves closer"],
  ["learns a family secret", "the secret changes who can be trusted"],
  ["makes a risky bet", "the bet goes wrong in public"],
];

/** A placeholder arc that already satisfies the rules. It is scaffolding to rewrite, not a story. */
export function draftArc(series: Series, count: number, keep: ArcEpisode[] = []): ArcEpisode[] {
  const lead = shortName(series, "lead", "the lead");
  const opp = shortName(series, "opponent", "the opponent");
  const ally = shortName(series, "ally", "an ally");
  const fill = (s: string) => s.replace(/\{lead\}/g, lead).replace(/\{opp\}/g, opp).replace(/\{ally\}/g, ally);
  const ramp = stakesRamp(count);
  const out: ArcEpisode[] = keep.filter((e) => e.n <= count).map((e) => ({ ...e }));
  let floor = out.length ? Math.max(...out.map((e) => e.stakes)) : 1;
  for (let n = out.length + 1; n <= count; n++) {
    const [move, twist] = PRESSURES[(n - 1) % PRESSURES.length];
    const stakes = Math.max(floor, ramp[n - 1]);
    floor = stakes;
    const last = n === count;
    out.push({
      n,
      title: !isDrama(series) ? (count === 1 ? series.title : `Video ${n}`) : last ? "The Answer" : `Episode ${n}`,
      hook: !isDrama(series) ? "DRAFT: the first image, the one that stops the viewer" : fill(`DRAFT: a close image that shows ${lead} ${fill(move)} (episode ${n})`),
      turn: !isDrama(series) ? "DRAFT: the answer or the main idea, shown in one action" : fill(`DRAFT: ${lead} ${move}; ${twist} (episode ${n})`),
      cliffhanger: !isDrama(series) ? "DRAFT: the closing message, said in one line" : last ? fill(`DRAFT: the series question is answered, and one new door opens for ${lead} (episode ${n})`) : fill(`DRAFT: ${twist}, seen for the first time in episode ${n}`),
      stakes,
      open_question: !isDrama(series) ? "What should the viewer do or remember?" : last ? "What happens next season?" : fill(`What will ${lead} do now that ${twist}?`),
      payoff: last && isDrama(series) ? `DRAFT: answers "${series.series_question}"` : "",
      status: "planned",
    });
  }
  if (out.length && isDrama(series)) out[out.length - 1].payoff ||= `DRAFT: answers "${series.series_question}"`;
  return out;
}

// ------------------------------------------------------------------ beat sheet
export function beatsBrief(series: Series, arc: ArcEpisode, context: string): string {
  const L = series.format.episode_length_sec;
  return [
    context,
    ...(kindLine(kindOf(series)) ? ["", kindLine(kindOf(series))] : [""]),
    `TASK: write the beat sheet for Episode ${arc.n}, "${arc.title}" (${L} seconds).`,
    `ARC ROW: hook = ${arc.hook} | turn = ${arc.turn} | cliffhanger = ${arc.cliffhanger} | open question = ${arc.open_question}`,
    "RULES:",
    `- Exactly five beats in this order: hook, setup, turn, escalation, cliffhanger. The hook runs from second 0 to second ${series.format.hook_deadline_sec} or less.`,
    `- Beats run in order with no gaps and end at second ${L}. The turn lands in the first half.`,
    "- what_happens is what we SEE, in one line. purpose says why the beat is there.",
    'OUTPUT: {"beats":[{"beat":"hook","start_sec":0,"end_sec":3,"what_happens":"","purpose":""}]}',
  ].join("\n");
}

export function draftBeats(series: Series, arc: ArcEpisode): Beat[] {
  const L = series.format.episode_length_sec;
  const h = Math.min(3, series.format.hook_deadline_sec || 3);
  const t1 = round(L / 3);
  const t2 = round(L * 0.57);
  const t3 = round(L * 0.87);
  const lead = shortName(series, "lead", "the lead");
  if (!isDrama(series))
    return [
      { beat: "hook", start_sec: 0, end_sec: h, what_happens: arc.hook, purpose: "the image that stops the viewer" },
      { beat: "setup", start_sec: h, end_sec: t1, what_happens: "DRAFT: the problem or the subject, seen in one place", purpose: "why this matters to the viewer" },
      { beat: "turn", start_sec: t1, end_sec: t2, what_happens: arc.turn, purpose: "the main idea" },
      { beat: "escalation", start_sec: t2, end_sec: t3, what_happens: "DRAFT: the proof, or the next step, seen up close", purpose: "why the viewer should believe it" },
      { beat: "cliffhanger", start_sec: t3, end_sec: L, what_happens: arc.cliffhanger, purpose: "what to do or remember" },
    ];
  return [
    { beat: "hook", start_sec: 0, end_sec: h, what_happens: arc.hook, purpose: "an image that asks a question" },
    { beat: "setup", start_sec: h, end_sec: t1, what_happens: `${lead} alone with the problem from the last episode`, purpose: "where we are and what is missing" },
    { beat: "turn", start_sec: t1, end_sec: t2, what_happens: arc.turn, purpose: "new information changes what she wants" },
    { beat: "escalation", start_sec: t2, end_sec: t3, what_happens: `${lead} reacts; the cost of the turn becomes personal`, purpose: "the stakes rise" },
    { beat: "cliffhanger", start_sec: t3, end_sec: L, what_happens: `${arc.cliffhanger}; cut to black, end card`, purpose: "an open question that is not answered" },
  ];
}

// ------------------------------------------------------------------ script
export function scriptBrief(series: Series, arc: ArcEpisode, beats: Beat[], context: string): string {
  const L = series.format.episode_length_sec;
  return [
    context,
    ...(kindLine(kindOf(series)) ? ["", kindLine(kindOf(series))] : [""]),
    `TASK: write the script for Episode ${arc.n}, "${arc.title}".`,
    `BEATS: ${JSON.stringify(beats)}`,
    "RULES:",
    `- At most ${wordLimit(L, kindOf(series))} spoken words in total (VO and DIALOGUE). Aim for a third fewer.`,
    `- Every line is ${LINE_WORD_LIMIT} words or fewer. Never say what the picture already shows. One job per line: plot or character.`,
    "- kind is VO, DIALOGUE, SFX or END CARD. time_sec is when the line starts. The first spoken line waits for the hook image.",
    isDrama(series)
      ? "- Finish with one END CARD line (speaker \"typed in the editor\") that names the next episode."
      : "- Finish with one END CARD line (speaker \"typed in the editor\") that carries the closing message in a few words.",
    "- Speakers are characters from the bible, in their own voice.",
    'OUTPUT: {"lines":[{"time_sec":3,"kind":"VO","speaker":"","text":""}]}',
  ].join("\n");
}

export function draftScript(series: Series, arc: ArcEpisode, beats: Beat[]): Script {
  const by = (name: string) => beats.find((b) => b.beat === name);
  const lead = series.characters.find((c) => c.role === "lead");
  const other = series.characters.find((c) => c.role !== "lead");
  const leadName = lead?.name.trim().split(" ")[0] || "Lead";
  const otherName = other?.name.trim().split(" ")[0] || "Other";
  const cut = (s: string, n = LINE_WORD_LIMIT) => s.trim().split(/\s+/).slice(0, n).join(" ");
  const setup = by("setup")?.start_sec ?? 3;
  const turn = by("turn")?.start_sec ?? 20;
  const esc = by("escalation")?.start_sec ?? 34;
  const cliff = by("cliffhanger")?.start_sec ?? 52;
  const L = series.format.episode_length_sec;
  const lines: ScriptLine[] = [
    { time_sec: setup, kind: "VO", speaker: leadName, text: cut(lead?.first_line || "I can fix this.") },
    { time_sec: turn, kind: "DIALOGUE", speaker: otherName, text: cut(other?.first_line || "You are out of time.") },
    { time_sec: turn + 6, kind: "DIALOGUE", speaker: leadName, text: "Says who?" },
    { time_sec: esc + 4, kind: "VO", speaker: leadName, text: cut(`Then I knew. ${arc.open_question}`) },
    { time_sec: cliff + 2, kind: "SFX", speaker: "", text: "silence, then one hard sound" },
    { time_sec: L - 2, kind: "END CARD", speaker: "typed in the editor", text: !isDrama(series) ? "TYPE YOUR CLOSING MESSAGE" : arc.n >= series.format.episode_count ? "THE END" : `EP ${arc.n + 1} · TOMORROW 8PM` },
  ];
  return { title: scriptTitle(series, arc.n, arc.title), lines };
}

// ------------------------------------------------------------------ shot list
export function shotsBrief(series: Series, arc: ArcEpisode, beats: Beat[], script: Script | null, context: string): string {
  const L = series.format.episode_length_sec;
  const [lo, hi] = shotCountRange(L, kindOf(series));
  return [
    context,
    ...(kindLine(kindOf(series)) ? ["", kindLine(kindOf(series))] : [""]),
    `TASK: write the shot list for Episode ${arc.n}, "${arc.title}".`,
    `BEATS: ${JSON.stringify(beats)}`,
    `SCRIPT: ${JSON.stringify(script?.lines ?? [])}`,
    `LOCATIONS YOU MAY USE: ${series.locations.map((l) => l.name).join("; ")}`,
    `CHARACTER IDS: ${series.characters.map((c) => `${c.id} = ${c.name}`).join("; ")}`,
    "RULES:",
    `- ${lo} to ${hi} shots, in order with no gaps, ${L} seconds in total. Shot 1 is ${series.format.hook_deadline_sec} seconds or less. No shot is longer than ${MAX_SHOT_SEC} seconds.`,
    "- ONE character and ONE action per shot. Two people talking is two single shots. Never write 'then', 'and then' or ';' in an action.",
    "- coverage is one of: generate (the video model makes it), imply (sound or a reaction tells it), editor (built in the editor).",
    "- Anything with readable text is coverage = editor: notices, signs, phone screens, waveforms, title cards, the end card.",
    `- At least one shot is imply or editor, and at least two thirds of the shots are generate: this is a filmed ${isDrama(series) ? "drama" : kindOf(series).noun}. Use editor for two shots at most.`,
    "- Tell the story with faces, hands and objects. In a generate shot never mention lettering, a notice, a sign, a document's words or a screen: show the person's reaction to it instead.",
    "- framing is ECU, CU, MCU, MS, WS or insert.",
    "- character is the id of the one bible character in frame, or \"\".",
    'OUTPUT: {"shots":[{"shot":1,"start_sec":0,"end_sec":3,"framing":"ECU","subject":"","action":"","location":"","sound":"","coverage":"generate","character":""}]}',
  ].join("\n");
}

export function draftShots(series: Series, arc: ArcEpisode, beats: Beat[], script: Script | null): Shot[] {
  const L = series.format.episode_length_sec;
  const h = Math.min(3, series.format.hook_deadline_sec || 3);
  const lead = series.characters.find((c) => c.role === "lead");
  const other = series.characters.find((c) => c.role !== "lead");
  const loc = series.locations[0]?.name ?? "the main location";
  const leadShort = lead?.name.trim().split(" ")[0] || "the lead";
  const count = shotCountRange(L)[1]; // shot 1 is the hook; the rest share the remaining time evenly
  const edge = (i: number) => (i === 0 ? 0 : round(h + ((L - h) * (i - 1)) / (count - 1)));
  const beatAt = (t: number) => beats.find((b) => t >= b.start_sec && t < b.end_sec) ?? beats[beats.length - 1];
  const lineAt = (a: number, z: number) => (script?.lines ?? []).find((l) => l.time_sec >= a && l.time_sec < z && (l.kind === "VO" || l.kind === "DIALOGUE"));
  const shots: Shot[] = [];
  const seen = new Set<string>();
  for (let i = 0; i < count; i++) {
    const a = edge(i);
    const z = i === count - 1 ? L : edge(i + 1);
    const b = beatAt((a + z) / 2);
    const nextBeat = i === count - 1 ? "" : beatAt((edge(i + 1) + (i + 1 === count - 1 ? L : edge(i + 2))) / 2)?.beat;
    const first = !seen.has(b.beat);
    seen.add(b.beat);
    const line = lineAt(a, z);
    const sound = line ? `${line.kind} ${line.speaker}`.trim() : "room tone";
    const base = { shot: i + 1, start_sec: a, end_sec: z, location: loc };
    if (i === 0) shots.push({ ...base, framing: "ECU", subject: `${leadShort}'s hands`, action: firstClause(arc.hook), sound: "SFX", coverage: "generate", character: lead?.id ?? "" });
    else if (b.beat === "turn" && first && other) shots.push({ ...base, framing: "MS", subject: other.name.trim().split(" ")[0] || "the other character", action: firstClause(b.what_happens), sound, coverage: "generate", character: other.id });
    else if (b.beat === "escalation" && nextBeat !== "escalation") shots.push({ ...base, framing: "CU", subject: `${leadShort}'s reaction`, action: "eyes lift from the object in hand", sound, coverage: "imply", character: lead?.id ?? "" });
    else shots.push({ ...base, framing: i % 2 ? "CU" : "MCU", subject: leadShort, action: firstClause(b.what_happens), sound, coverage: "generate", character: lead?.id ?? "" });
  }
  if (!shots.some((s) => s.coverage !== "generate") && shots.length > 1) shots[shots.length - 2].coverage = "imply";
  return forceEditorForText(retime(shots)).shots; // readable text is always the editor's job
}

/** One action for one shot: the first clause only, without the words that signal a two-person frame. */
const firstClause = (s: string) =>
  s
    .split(/;|\bthen\b|\band then\b/i)[0]
    .replace(/\bboth\b/gi, "the two")
    .replace(/\btogether\b/gi, "side by side")
    .replace(/\btwo-shot\b/gi, "single")
    .trim()
    .replace(/\.$/, "");

/** Close rounding gaps so shots run in order with no holes. */
export function retime(shots: Shot[]): Shot[] {
  return shots.map((s, i, all) => ({ ...s, shot: i + 1, start_sec: i === 0 ? 0 : all[i - 1].end_sec }));
}

// ------------------------------------------------------------------ reading what a writer sent back
export function extractJson(text: string): unknown {
  const t = text.trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  try {
    return JSON.parse(t);
  } catch {
    /* fall through: find the outermost braces */
  }
  const a = t.indexOf("{");
  const b = t.lastIndexOf("}");
  if (a >= 0 && b > a) return JSON.parse(t.slice(a, b + 1));
  throw new Error("The writer did not return JSON.");
}

const str = (v: unknown) => (v === null || v === undefined ? "" : String(v)).trim();
const num = (v: unknown) => (Number.isFinite(Number(v)) ? Number(v) : 0);

export function readArc(json: unknown): ArcEpisode[] {
  const rows = (json as { episodes?: unknown[] })?.episodes;
  if (!Array.isArray(rows) || !rows.length) throw new Error("The writer returned no episodes.");
  return rows.map((r, i) => {
    const o = r as Record<string, unknown>;
    return { n: num(o.n) || i + 1, title: str(o.title), hook: str(o.hook), turn: str(o.turn), cliffhanger: str(o.cliffhanger), stakes: Math.round(num(o.stakes)), open_question: str(o.open_question), payoff: str(o.payoff), status: "planned" as const };
  });
}
export function readBeats(json: unknown): Beat[] {
  const rows = (json as { beats?: unknown[] })?.beats;
  if (!Array.isArray(rows) || !rows.length) throw new Error("The writer returned no beats.");
  return rows.map((r) => {
    const o = r as Record<string, unknown>;
    return { beat: str(o.beat).toLowerCase(), start_sec: num(o.start_sec), end_sec: num(o.end_sec), what_happens: str(o.what_happens), purpose: str(o.purpose) };
  });
}
export function readScript(json: unknown, title: string): Script {
  const rows = (json as { lines?: unknown[] })?.lines;
  if (!Array.isArray(rows) || !rows.length) throw new Error("The writer returned no script lines.");
  const kinds = ["VO", "DIALOGUE", "END CARD", "SFX"];
  return {
    title,
    lines: rows.map((r) => {
      const o = r as Record<string, unknown>;
      const kind = str(o.kind).toUpperCase();
      return { time_sec: num(o.time_sec), kind: (kinds.includes(kind) ? kind : "DIALOGUE") as ScriptLine["kind"], speaker: str(o.speaker), text: str(o.text) };
    }),
  };
}
export function readShots(json: unknown): Shot[] {
  const rows = (json as { shots?: unknown[] })?.shots;
  if (!Array.isArray(rows) || !rows.length) throw new Error("The writer returned no shots.");
  const shots = rows.map((r, i) => {
    const o = r as Record<string, unknown>;
    const cov = str(o.coverage).toLowerCase();
    return {
      shot: num(o.shot) || i + 1,
      start_sec: num(o.start_sec),
      end_sec: num(o.end_sec),
      framing: str(o.framing),
      subject: str(o.subject),
      action: str(o.action),
      location: str(o.location),
      sound: str(o.sound),
      coverage: (["generate", "imply", "editor"].includes(cov) ? cov : "generate") as Coverage,
      character: str(o.character),
    };
  });
  return forceEditorForText(shots).shots; // readable text is the editor's job, whatever the writer chose
}
