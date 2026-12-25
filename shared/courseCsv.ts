// Read and write the course's own file formats (labs 1 to 5 of "Create Micro Drama with AI"),
// so a learner's lab files open in LahLah Drama and the app's files pass the lab checkers.
import { parseCsv, parseRecords, recordsToCsv, toCsv } from "./csv";
import { fmtTime } from "./rules";
import type { ArcEpisode, Beat, Character, CharacterRole, Coverage, EdlRow, FormatSheet, Logline, PromptLogRow, Script, ScriptLine, Shot } from "./types";
import { slug } from "./types";

// ------------------------------------------------------------------ format sheet (field,value)
export const FORMAT_FIELDS: (keyof FormatSheet)[] = [
  "series_title", "episode_length_sec", "episode_count", "release_cadence", "aspect_ratio", "resolution", "hook_deadline_sec",
  "caption_style", "safe_zone", "platforms", "ai_label", "convention_i_keep", "convention_i_break",
];
const NUMERIC: (keyof FormatSheet)[] = ["episode_length_sec", "episode_count", "hook_deadline_sec"];
const firstInt = (v: string) => Number(/\d+/.exec(v)?.[0] ?? 0);

export function formatToCsv(f: FormatSheet): string {
  return toCsv([["field", "value"], ...FORMAT_FIELDS.map((k) => [k, f[k]])]);
}
export function formatFromCsv(text: string, base: FormatSheet): FormatSheet {
  const out: Record<string, unknown> = { ...base };
  for (const r of parseRecords(text)) {
    const k = r.field as keyof FormatSheet;
    if (FORMAT_FIELDS.includes(k)) out[k] = NUMERIC.includes(k) ? firstInt(r.value) : r.value;
  }
  return out as unknown as FormatSheet;
}

// ------------------------------------------------------------------ series bible
export const BIBLE_HEAD = ["part", "id", "name_or_title", "a", "b", "c", "d", "e"];
const BIBLE_LEGEND = [
  ["# part = logline: put the logline in name_or_title"],
  ["# part = character: id = lead, opponent or ally; name_or_title = name; a = want; b = obstacle; c = flaw; d = look; e = first_line"],
  ["# part = episode: id = 1 to N; name_or_title = episode title; a = hook; b = turn; c = cliffhanger; d = stakes (1 to 5); e = open_question"],
];

export function bibleToCsv(logline: Logline, characters: Character[], arc: ArcEpisode[]): string {
  return toCsv([
    ...BIBLE_LEGEND,
    BIBLE_HEAD,
    ["logline", "", logline.text, "", "", "", "", ""],
    ...characters.map((c) => ["character", c.role, c.name, c.want, c.obstacle, c.flaw, c.look, c.first_line]),
    ...arc.map((e) => ["episode", e.n, e.title, e.hook, e.turn, e.cliffhanger, e.stakes, e.open_question]),
  ]);
}

/** Split a "look" cell into a noun and identity words: "27, low ponytail, pale blue office shirt..." */
export function identityFromLook(look: string): string[] {
  return look
    .split(/,|;/)
    .map((s) => s.trim())
    .filter((s) => s && !/^\d{1,3}$/.test(s))
    .slice(0, 5);
}

export function bibleFromCsv(text: string, existing: Character[] = []): { logline: string; characters: Character[]; arc: ArcEpisode[] } {
  const rows = parseCsv(text)
    .filter((r) => !r[0]?.startsWith("#"))
    .slice(1)
    .map((r) => [...r, "", "", "", "", "", "", "", ""].slice(0, 8).map((v) => v.trim()));
  const logline = rows.find((r) => r[0] === "logline")?.[2] ?? "";
  const characters: Character[] = rows
    .filter((r) => r[0] === "character" && r[2])
    .map((r) => {
      const made = slug(r[2].split(" ").slice(0, 2).join(" "));
      // The same person by name first: an id need not come from the full name ("rachel" is Rachel Seah).
      const old = existing.find((c) => c.name.trim().toLowerCase() === r[2].toLowerCase()) ?? existing.find((c) => c.id === made);
      const role = (["lead", "opponent", "ally"].includes(r[1]) ? r[1] : "other") as CharacterRole;
      return {
        ...old, // the file has no pictures, extra views or voice: keep them
        id: old?.id ?? made,
        role,
        name: r[2],
        want: r[3],
        obstacle: r[4],
        flaw: r[5],
        look: r[6],
        noun: old?.noun ?? "person",
        identity: old && old.look === r[6] ? old.identity : identityFromLook(r[6]),
        first_line: r[7],
        aliases: old?.aliases ?? [],
        reference_image: old?.reference_image ?? "",
        voice: old?.voice ?? { direction: "" },
      };
    });
  const arc: ArcEpisode[] = rows
    .filter((r) => r[0] === "episode" && (r[2] || r[3]))
    .map((r) => ({ n: Number(r[1]) || 0, title: r[2], hook: r[3], turn: r[4], cliffhanger: r[5], stakes: Number(r[6]) || 0, open_question: r[7], payoff: "", status: "planned" as const }))
    .sort((a, b) => a.n - b.n);
  return { logline, characters, arc };
}

// ------------------------------------------------------------------ beat sheet
export const BEAT_HEAD = ["beat", "start_sec", "end_sec", "what_happens", "purpose"];
export const beatsToCsv = (b: Beat[]) => recordsToCsv(BEAT_HEAD, b as unknown as Record<string, unknown>[]);
export const beatsFromCsv = (text: string): Beat[] =>
  parseRecords(text)
    .filter((r) => r.beat)
    .map((r) => ({ beat: r.beat, start_sec: Number(r.start_sec) || 0, end_sec: Number(r.end_sec) || 0, what_happens: r.what_happens ?? "", purpose: r.purpose ?? "" }));

// ------------------------------------------------------------------ shot list
export const SHOT_HEAD = ["shot", "start_sec", "end_sec", "framing", "subject", "action", "location", "sound", "coverage"];
/** withCharacter adds the app's extra "character" column; the course checker ignores extra columns. */
export const shotsToCsv = (s: Shot[], withCharacter = true) => recordsToCsv(withCharacter ? [...SHOT_HEAD, "character"] : SHOT_HEAD, s as unknown as Record<string, unknown>[]);
export const shotsFromCsv = (text: string): Shot[] =>
  parseRecords(text)
    .filter((r) => (r.start_sec ?? "") !== "" || r.subject)
    .map((r, i) => ({
      shot: Number(r.shot) || i + 1,
      start_sec: Number(r.start_sec) || 0,
      end_sec: Number(r.end_sec) || 0,
      framing: r.framing ?? "",
      subject: r.subject ?? "",
      action: r.action ?? "",
      location: r.location ?? "",
      sound: r.sound ?? "",
      coverage: (["generate", "imply", "editor"].includes((r.coverage ?? "").toLowerCase()) ? r.coverage.toLowerCase() : "generate") as Coverage,
      character: r.character ?? "",
    }));

// ------------------------------------------------------------------ prompt log
export const LOG_HEAD = ["shot", "version", "tool", "prompt", "result_vs_script", "change_made", "accepted"];
export const logToCsv = (rows: PromptLogRow[], withAsset = true) => recordsToCsv(withAsset ? [...LOG_HEAD, "asset"] : LOG_HEAD, rows as unknown as Record<string, unknown>[]);
export const logFromCsv = (text: string): PromptLogRow[] =>
  parseRecords(text)
    .filter((r) => r.shot)
    .map((r) => ({ shot: r.shot, version: r.version ?? "", tool: r.tool ?? "", prompt: r.prompt ?? "", result_vs_script: r.result_vs_script ?? "", change_made: r.change_made ?? "", accepted: r.accepted ?? "", asset: r.asset ?? "" }));

// ------------------------------------------------------------------ edit decision list
export const EDL_HEAD = ["shot", "in_sec", "out_sec", "length_sec", "reason_for_the_cut", "continuity_fix"];
export const edlToCsv = (rows: EdlRow[]) => recordsToCsv(EDL_HEAD, rows as unknown as Record<string, unknown>[]);
export const edlFromCsv = (text: string): EdlRow[] =>
  parseRecords(text)
    .filter((r) => r.shot)
    .map((r) => ({ shot: r.shot, in_sec: r.in_sec ?? "", out_sec: r.out_sec ?? "", length_sec: r.length_sec ?? "", reason_for_the_cut: r.reason_for_the_cut ?? "", continuity_fix: r.continuity_fix ?? "" }));

// ------------------------------------------------------------------ script (the course's plain-text layout)
// 0:03  VO (Mei Lin)        Ah Ma left me forty-one recipes.
export function scriptToText(s: Script): string {
  const spoken = s.lines.filter((l) => l.kind === "VO" || l.kind === "DIALOGUE").reduce((n, l) => n + l.text.trim().split(/\s+/).filter(Boolean).length, 0);
  const rows = s.lines.map((l) => {
    const who = `${l.kind}${l.speaker ? ` (${l.speaker})` : ""}`;
    return `${fmtTime(l.time_sec)}  ${who.padEnd(24)}  ${l.text}`;
  });
  return `${s.title}  (${spoken} words)\n\n${rows.join("\n")}\n`;
}
export function scriptFromText(text: string): Script {
  const all = text.replace(/\r/g, "").split("\n");
  const title = (all.find((l) => l.trim() && !/^\d+:\d\d/.test(l.trim())) ?? "").replace(/\s*\(\d+ words\)\s*$/, "").trim();
  const lines: ScriptLine[] = [];
  for (const raw of all) {
    const m = /^(\d+):(\d\d)\s+(VO|DIALOGUE|END CARD|SFX)\s*(?:\(([^)]*)\))?\s+(.*)$/.exec(raw.trim());
    if (m) lines.push({ time_sec: Number(m[1]) * 60 + Number(m[2]), kind: m[3] as ScriptLine["kind"], speaker: (m[4] ?? "").trim(), text: m[5].trim() });
  }
  return { title, lines };
}
