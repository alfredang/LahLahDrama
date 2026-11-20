// The season planner: one row per episode, the course's arc rules, and the continuity ledger
// that keeps a long series from contradicting itself.
import { useEffect, useState } from "react";
import type { ArcEpisode, CharacterState, Continuity, Fact } from "../../shared/types";
import { api, type SeriesView } from "../api";
import { Checks, Grid, Status, useAction, type Col } from "../ui";

const ARC_COLS: Col<ArcEpisode>[] = [
  { key: "title", label: "Title", width: "9%" },
  { key: "hook", label: "Hook (first image)", width: "19%" },
  { key: "turn", label: "Turn", width: "19%" },
  { key: "cliffhanger", label: "Cliffhanger", width: "19%" },
  { key: "stakes", label: "Stakes 1 to 5", width: "5.5rem", type: "number" },
  { key: "open_question", label: "Open question", width: "15%" },
  { key: "payoff", label: "Payoff (last episode)", width: "12%" },
  { key: "status", label: "Status", width: "5.5rem", readOnly: true },
];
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
    setRows(view.season.episodes);
    setCont(view.continuity);
    setCount(view.series.format.episode_count);
    setDirty(false);
    setContDirty(false);
  }, [view]);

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
          <h2>Season planner</h2>
          <p className="muted">
            {rows.length} of {view.series.format.episode_count} episodes planned. Stakes never fall; every episode ends on a question; the last one answers “{view.series.series_question || "your series question"}”.
          </p>
        </div>
        <div className="actions">
          <label className="inline">
            Episodes
            <input type="number" min={5} max={100} value={count} onChange={(e) => setCount(Number(e.target.value))} style={{ width: "4.5rem" }} />
          </label>
          <button className="ghost" disabled={!!a.busy} onClick={() => a.run("Planning the arc", async () => { const v = await api.generateArc(id, count, true); onSaved(v); return `Arc planned to ${count} episodes by ${v.by}. Rows you already wrote were kept.`; })}>
            {rows.some((r) => r.hook) ? "Fill the rest of the arc" : "Draft the arc"}
          </button>
          <a className="ghost small button" href={api.csvUrl(id, "bible")}>Export CSV</a>
          <button className="primary" disabled={!dirty || !!a.busy} onClick={() => a.run("Saving", async () => (onSaved(await api.saveSeason(id, { episodes: rows })), "Arc saved to season.json."))}>
            Save arc
          </button>
        </div>
      </header>
      <Status a={a} />
      <Checks results={view.checks.filter((c) => c.name === "Season arc")} />

      {stakes.length > 0 && (
        <div className="stakes" role="img" aria-label={`Stakes by episode: ${stakes.join(", ")}`}>
          {rows.map((r, i) => (
            <button key={i} className={`bar${i > 0 && r.stakes < rows[i - 1].stakes ? " fall" : ""}`} style={{ height: `${Math.max(1, Math.min(5, r.stakes)) * 18}%` }} title={`Episode ${r.n}: stakes ${r.stakes}. Open it.`} onClick={() => onOpen(r.n)}>
              {rows.length <= 30 ? r.n : ""}
            </button>
          ))}
        </div>
      )}

      <section className="card flush">
        <Grid cols={ARC_COLS} rows={rows} numbered blank={blank} onChange={(r) => (setRows(r.map((x, i) => ({ ...x, n: i + 1 }))), setDirty(true))} />
      </section>
      <div className="open-row">
        {rows.map((r) => (
          <button key={r.n} className="chip" onClick={() => onOpen(r.n)} title={r.title}>
            Open Ep {r.n}
          </button>
        ))}
      </div>

      <section className="card">
        <div className="card-head">
          <div>
            <h3>Continuity: the story so far</h3>
            <p className="muted">Every writing step for episode N is sent these notes for episodes 1 to N−1, so episode 37 cannot forget episode 3. Fix a line here and every later episode reads the fix.</p>
          </div>
          <button className="primary" disabled={!contDirty || !!a.busy} onClick={() => a.run("Saving", async () => (onSaved(await api.saveContinuity(id, cont)), "Continuity saved to continuity.json."))}>
            Save continuity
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
            { key: "stance", label: "Stance towards the others" },
            { key: "look_change", label: "Look change (blank = none)", width: "12%" },
          ]}
          rows={states}
          blank={() => ({ character: ids[0] ?? "", episode: 1, knows: "", has: "", stance: "", look_change: "" })}
          onChange={setStates}
        />
      </section>
    </div>
  );
}
