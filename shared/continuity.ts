// Continuity for a long series. Episode 37 must not contradict episode 3, so every writing step
// receives a compact "story so far": what happened, which facts still hold, which questions are
// open, and where each character stands.
import type { ArcEpisode, CharacterState, Check, CheckResult, Continuity, Series } from "./types";

export const emptyContinuity = (): Continuity => ({ summaries: {}, facts: [], threads: [], states: {} });

/** One line per episode from the arc row, used until a human writes a better summary. */
export const autoSummary = (e: ArcEpisode) => `${e.turn.trim().replace(/\.$/, "")}. Ends on: ${e.cliffhanger.trim().replace(/\.$/, "")}.`;

/** Fill in what the arc already tells us: a summary and an open thread per episode. Human edits are kept. */
export function syncContinuity(c: Continuity, arc: ArcEpisode[]): Continuity {
  const out: Continuity = { ...c, summaries: { ...c.summaries }, threads: [...c.threads] };
  for (const e of arc) {
    if (!out.summaries[e.n] && e.turn.trim() && e.cliffhanger.trim()) out.summaries[e.n] = autoSummary(e);
    const q = e.open_question.trim();
    if (q && !out.threads.some((t) => t.opened === e.n)) out.threads.push({ question: q, opened: e.n, answered: null });
    const t = out.threads.find((x) => x.opened === e.n);
    if (t && q && t.question !== q && t.answered === null) t.question = q;
  }
  out.threads = out.threads.filter((t) => arc.some((e) => e.n === t.opened)).sort((a, b) => a.opened - b.opened);
  return out;
}

export function stateBefore(c: Continuity, characterId: string, episode: number): CharacterState | undefined {
  return [...(c.states[characterId] ?? [])].filter((s) => s.episode < episode).sort((a, b) => b.episode - a.episode)[0];
}

/**
 * The context block for episode n. Recent episodes in full, older ones squeezed to the turn only,
 * so the block stays small enough to send with every request even at episode 100.
 */
export function storySoFar(series: Series, arc: ArcEpisode[], c: Continuity, n: number, recent = 5): string {
  const before = arc.filter((e) => e.n < n).sort((a, b) => a.n - b.n);
  const lines: string[] = [];
  lines.push(`SERIES: ${series.title}. LOGLINE: ${series.logline.text}`);
  if (series.genre) lines.push(`GENRE: ${series.genre}`);
  lines.push(`SERIES QUESTION: ${series.series_question}`);
  if (!before.length) lines.push("STORY SO FAR: this is the first episode.");
  else {
    lines.push("STORY SO FAR:");
    for (const e of before) {
      const full = e.n >= n - recent;
      const s = c.summaries[e.n] ?? autoSummary(e);
      lines.push(`- Ep ${e.n} "${e.title}" (stakes ${e.stakes}): ${full ? s : s.split(". Ends on:")[0] + "."}`);
    }
  }
  const facts = c.facts.filter((f) => f.established < n && (f.retired === null || f.retired >= n));
  if (facts.length) lines.push("FACTS THAT STILL HOLD:", ...facts.map((f) => `- ${f.text} (since Ep ${f.established})`));
  const gone = c.facts.filter((f) => f.retired !== null && f.retired < n);
  if (gone.length) lines.push("NO LONGER TRUE:", ...gone.map((f) => `- ${f.text} (ended in Ep ${f.retired})`));
  const open = c.threads.filter((t) => t.opened < n && (t.answered === null || t.answered >= n));
  if (open.length) lines.push("OPEN QUESTIONS:", ...open.map((t) => `- ${t.question} (opened in Ep ${t.opened})`));
  lines.push("CHARACTERS NOW:");
  for (const ch of series.characters) {
    const s = stateBefore(c, ch.id, n);
    const now = s ? ` After Ep ${s.episode}: knows ${s.knows || "nothing new"}; has ${s.has || "nothing new"}; ${s.stance || "no change of stance"}${s.look_change ? `; look: ${s.look_change}` : ""}.` : "";
    lines.push(`- ${ch.name} (${ch.role}). Wants ${ch.want}. Flaw: ${ch.flaw}. Always looks like: ${ch.identity.join(", ")}.${now}`);
  }
  return lines.join("\n");
}

export function checkContinuity(series: Series, arc: ArcEpisode[], c: Continuity): CheckResult {
  const lastN = Math.max(0, ...arc.map((e) => e.n));
  const ids = new Set(series.characters.map((x) => x.id));
  const strayStates = Object.keys(c.states).filter((id) => !ids.has(id));
  const badFacts = c.facts.filter((f) => f.established < 1 || f.established > lastN || (f.retired !== null && f.retired < f.established));
  const badThreads = c.threads.filter((t) => t.answered !== null && t.answered <= t.opened);
  const dangling = c.threads.filter((t) => t.answered === null && t.opened < lastN);
  const noSummary = arc.filter((e) => e.status !== "planned" && !c.summaries[e.n]).map((e) => e.n);
  const outOfOrder = Object.entries(c.states).filter(([, ss]) => ss.some((s, i) => i > 0 && s.episode <= ss[i - 1].episode)).map(([id]) => id);
  const checks: Check[] = [
    { rule: "every fact names the episode that establishes it", ok: badFacts.length === 0, detail: badFacts.map((f) => f.text).slice(0, 3).join("; ") || undefined },
    { rule: "a question is answered after it is opened, never before", ok: badThreads.length === 0, detail: badThreads.map((t) => t.question).slice(0, 3).join("; ") || undefined },
    { rule: "character states belong to characters in the bible, in episode order", ok: strayStates.length === 0 && outOfOrder.length === 0, detail: [...strayStates, ...outOfOrder].join(", ") || undefined },
    { rule: "every finished episode has a summary", ok: noSummary.length === 0, detail: noSummary.length ? `Ep ${noSummary.join(", ")}` : undefined },
    {
      rule: "questions from earlier episodes are answered or carried on purpose",
      ok: dangling.length <= Math.max(3, Math.ceil(lastN / 5)),
      detail: `${dangling.length} still open before the last episode`,
      level: "advice",
    },
  ];
  const bad = checks.filter((k) => !k.ok && k.level !== "advice").length;
  return { name: "Continuity", checks, ok: bad === 0, summary: bad === 0 ? "CONTINUITY OK" : `${bad} rule(s) to fix` };
}
