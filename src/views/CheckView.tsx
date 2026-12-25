// The Pre-Production check: everything filming needs, on one screen. It informs and never blocks.
import { useEffect, useState } from "react";
import { Unit } from "../../shared/kinds";
import type { ReadyId } from "../../shared/readiness";
import type { Series } from "../../shared/types";
import { api, type EpisodeView } from "../api";
import { Status, savedAs, useAction } from "../ui";

const FIX: Record<ReadyId, [tab: string, label: string]> = { story: ["episodes", "Episodes"], script: ["scripts", "Scripts"], shots: ["shots", "Shots"], characters: ["characters", "Character Set"], locations: ["locations", "Location Set"], prompts: ["prompts", "Prompts"] };

export function CheckView({ series, n, onGo }: { series: Series; n: number; onGo: (tab: string) => void }) {
  const id = series.id;
  const [v, setV] = useState<EpisodeView | null>(null);
  const a = useAction();
  useEffect(() => {
    // Quietly: a refresh must not wipe the last message.
    api.episode(id, n).then(setV).catch((e: Error) => a.setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, n, series]);
  if (!v) return <div className="view"><Status a={a} /></div>;
  const ok = v.ready.filter((r) => r.ok).length;
  const all = ok === v.ready.length;
  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h2>Pre-Production check: {Unit(series).toLowerCase()} {n}{v.episode.arc?.title ? `, ${v.episode.arc.title}` : ""}</h2>
          <p className="muted">Everything the video tool needs before you film. You can go on with gaps, but faces and places may change from clip to clip.</p>
        </div>
      </header>
      <section className="card">
        <p className={`verdict ${all ? "ok" : ""}`}><b>{ok} of {v.ready.length} parts pass.</b> {all ? "You are ready to film." : "Fix the ones marked Not yet."}</p>
        <ul className="ready">
          {v.ready.map((r) => (
            <li key={r.id}>
              <span className={`pill ${r.ok ? "ok" : "bad"}`}>{r.ok ? "Pass" : "Not yet"}</span>
              <b>{r.label}</b>
              <span>{r.count}</span>
              <span className="muted">{r.detail}</span>
              <button className={r.ok ? "linkish" : "ghost small"} onClick={() => onGo(FIX[r.id][0])}>Open {FIX[r.id][1]}</button>
            </li>
          ))}
        </ul>
        <div className="actions">
          <button className="primary" disabled={!!a.busy} onClick={() => a.run("Making the PDF", async () => { const r = await api.pack(id, n); return `${savedAs(r.file)} ${r.pages} pages.${r.notes.length ? ` ${r.notes.join(" ")}` : ""}`; })}>Download the Pre-Production Pack (PDF)</button>
          <button className="ghost" onClick={() => onGo("film")}>Go to 2 Production</button>
          <span className="muted">Story, script, shot list, both picture sets and every prompt in one file.</span>
        </div>
        <Status a={a} />
      </section>
    </div>
  );
}
