// The season planner: one row per episode, the course's arc rules, and the continuity ledger
// that keeps a long series from contradicting itself.
import { useEffect, useState } from "react";
import { Unit, isDrama } from "../../shared/kinds";
import type { ArcEpisode, CharacterState, Continuity, Fact } from "../../shared/types";
import { api, type SeriesView } from "../api";
import { editing } from "../clipboard";
import { Checks, Grid, Status, useAction, type Col } from "../ui";

const ARC_COLS: Col<ArcEpisode>[] = [
  { key: "title", label: "Title", width: "11%" },
  { key: "hook", label: "First image (hook)", width: "17%" },
  { key: "turn", label: "Surprise (turn)", width: "19%" },
  { key: "cliffhanger", label: "Ending (cliffhanger)", width: "19%" },
  { key: "stakes", label: "Tension 1 to 5", width: "5.5rem", type: "number" },
  { key: "open_question", label: "Question left open", width: "15%" },
  { key: "payoff", label: "Answer (last episode)", width: "12%" },
  { key: "status", label: "Status", width: "5.5rem", readOnly: true },
];
const OTHER: Record<string, string> = { hook: "First image", turn: "Main idea", cliffhanger: "Closing message" };
type StateRow = CharacterState & { character: string };

export function SeasonView({ view, onSaved, onOpen }: { view: SeriesView; onSaved: (v: SeriesView) => void; onOpen: (n: number) => void }) {
  const id = view.series.id;
  const [rows, setRows] = useState<ArcEpisode[]>(view.season.episodes);
  const [cont, setCont] = useState<Continuity>(view.continuity);
  const [count, setCount] = useState(view.series.format.episode_count);
  const [dirty, setDirty] = useState(false);
  const [contDirty, setContDirty] = useState(false);
  const a = useAction();
  useEffect(() => {
    // Saving one table must not wipe what is being typed in the other.
    if (!dirty) setRows(view.season.episodes);
    if (!contDirty) setCont(view.continuity);
    setCount(view.series.format.episode_count);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view]);
  useEffect(() => {
    editing.dirty = dirty || contDirty;
    return () => void (editing.dirty = false);
  }, [dirty, contDirty]);

  const blank = (): ArcEpisode => ({ n: rows.length + 1, title: "", hook: "", turn: "", cliffhanger: "", stakes: rows.length ? rows[rows.length - 1].stakes : 1, open_question: "", payoff: "", status: "planned" });
  const states: StateRow[] = Object.entries(cont.states).flatMap(([character, ss]) => ss.map((x) => ({ character, ...x })));
  const setStates = (list: StateRow[]) => {
    const next: Continuity["states"] = {};
    for (const { character, ...st } of [...list].sort((x, y) => x.episode - y.episode)) (next[character] ??= []).push(st);
    setCont({ ...cont, states: next });
    setContDirty(true);
  };
  const summaries = Object.entries(cont.summaries).map(([n, text]) => ({ n: Number(n), text })).sort((x, y) => x.n - y.n);
  const ids = view.series.characters.map((c) => c.id);
  const stakes = rows.map((r) => r.stakes);

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h2>{Unit(view.series)} plan</h2>
          <p className="muted">
            {rows.length} of {view.series.format.episode_count} {Unit(view.series).toLowerCase()}s planned.{isDrama(view.series) && <> Tension never drops. Every episode ends on a question. The last one answers “{view.series.series_question || "your series question"}”.</>}
          </p>
        </div>
        <div className="actions">
          <label className="inline">
            {Unit(view.series)}s
            <input type="number" min={isDrama(view.series) ? 5 : 1} max={100} value={count} onChange={(e) => setCount(Number(e.target.value))} style={{ width: "4.5rem" }} />
          </label>
          <button className="ghost" disabled={!!a.busy} onClick={() => a.run("Planning the episodes", async () => { if (dirty) await api.saveSeason(id, { episodes: rows }); const v = await api.generateArc(id, count, true); setDirty(false); onSaved(v); return `${count} episodes planned by ${v.by}. Rows you already wrote were kept.`; })}>
            {rows.some((r) => r.hook) ? `Plan the remaining ${Unit(view.series).toLowerCase()}s` : `Plan the ${Unit(view.series).toLowerCase()}s`}
          </button>
          <a className="ghost small button" href={api.csvUrl(id, "bible")}>Export CSV</a>
          <button className="primary" disabled={!dirty || !!a.busy} onClick={() => a.run("Saving", async () => { const v = await api.saveSeason(id, { episodes: rows }); setDirty(false); onSaved(v); return "Episode plan saved."; })}>
            Save plan
          </button>
        </div>
      </header>
      <Status a={a} />
      <Checks results={view.checks.filter((c) => c.name === "Season arc")} />

      {isDrama(view.series) && stakes.length > 0 && (
        <div className="stakes" role="img" aria-label={`Tension by episode: ${stakes.join(", ")}`}>
          {rows.map((r, i) => (
            <button key={i} className={`bar${i > 0 && r.stakes < rows[i - 1].stakes ? " fall" : ""}`} style={{ height: `${Math.max(1, Math.min(5, r.stakes)) * 18}%` }} title={`Episode ${r.n}: tension ${r.stakes}. Open it.`} onClick={() => onOpen(r.n)}>
              {rows.length <= 30 ? r.n : ""}
            </button>
          ))}
        </div>
      )}

      <section className="card flush">
        <Grid cols={isDrama(view.series) ? ARC_COLS : ARC_COLS.filter((c) => !["stakes", "open_question", "payoff"].includes(c.key)).map((c) => ({ ...c, width: undefined, label: OTHER[c.key] ?? c.label }))} rows={rows} numbered blank={blank} onChange={(r) => (setRows(r.map((x, i) => ({ ...x, n: i + 1 }))), setDirty(true))} />
      </section>
      <div className="open-row">
        {rows.map((r) => (
          <button key={r.n} className="chip" onClick={() => onOpen(r.n)} title={r.title}>
            Open Ep {r.n}
          </button>
        ))}
      </div>

      {isDrama(view.series) && <section className="card">
        <div className="card-head">
          <div>
            <h3>The story so far</h3>
            <p className="muted">The writer reads these notes before each new episode, so episode 37 does not forget episode 3. Correct a line here and every later episode uses it.</p>
          </div>
          <button className="primary" disabled={!contDirty || !!a.busy} onClick={() => a.run("Saving", async () => { const v = await api.saveContinuity(id, cont); setContDirty(false); onSaved(v); return "Story so far saved."; })}>
            Save notes
          </button>
        </div>
        <Checks results={view.checks.filter((c) => c.name === "Continuity")} />
        <h4>What happened in each episode</h4>
        <Grid
          compact
          cols={[
            { key: "n", label: "Ep", width: "3.5rem", readOnly: true },
            { key: "text", label: "Summary (one or two lines)" },
          ]}
          rows={summaries}
          onChange={(list) => (setCont({ ...cont, summaries: Object.fromEntries(list.map((x) => [x.n, x.text])) }), setContDirty(true))}
        />
        <h4>Facts the story has established</h4>
        <Grid<Fact>
          compact
          cols={[
            { key: "text", label: "Fact" },
            { key: "established", label: "Since Ep", width: "5.5rem", type: "number" },
            { key: "retired", label: "Ends in Ep (0 = still true)", width: "9rem", type: "number" },
          ]}
          rows={cont.facts.map((f) => ({ ...f, retired: f.retired ?? 0 }))}
          blank={() => ({ id: `fact-${cont.facts.length + 1}`, text: "", established: 1, retired: 0 })}
          onChange={(list) => (setCont({ ...cont, facts: list.map((f) => ({ ...f, retired: f.retired ? f.retired : null })) }), setContDirty(true))}
        />
        <h4>Open questions</h4>
        <Grid
          compact
          cols={[
            { key: "opened", label: "Opened in Ep", width: "6.5rem", readOnly: true },
            { key: "question", label: "Question", readOnly: true },
            { key: "answered", label: "Answered in Ep (0 = open)", width: "10rem", type: "number" },
          ]}
          rows={cont.threads.map((t) => ({ ...t, answered: t.answered ?? 0 }))}
          onChange={(list) => (setCont({ ...cont, threads: list.map((t) => ({ ...t, answered: t.answered ? t.answered : null })) }), setContDirty(true))}
        />
        <h4>Where each character stands</h4>
        <Grid<StateRow>
          compact
          cols={[
            { key: "character", label: "Character", width: "8rem", type: "select", options: ids },
            { key: "episode", label: "After Ep", width: "5rem", type: "number" },
            { key: "knows", label: "Knows" },
            { key: "has", label: "Has" },
            { key: "stance", label: "How they feel about the others" },
            { key: "look_change", label: "Look change (blank = none)", width: "12%" },
          ]}
          rows={states}
          blank={() => ({ character: ids[0] ?? "", episode: 1, knows: "", has: "", stance: "", look_change: "" })}
          onChange={setStates}
        />
      </section>}
    </div>
  );
}
