// Character reference sets: the sheet, the extra views and the backplates that keep one face per person.
import type { Series } from "../../shared/types";
import { api, type SeriesView } from "../api";
import { useBatch } from "../generate";
import { Status, useAction } from "../ui";

export function CharacterSetsView({ series, n, writerLabel, onSaved }: { series: Series; n: number; writerLabel: string; onSaved: (v: SeriesView) => void }) {
  const id = series.id;
  const a = useAction();
  const reload = async () => onSaved(await api.series(id));
  const batch = useBatch(id, n, reload);
  const busy = !!a.busy || !!batch.a.busy;
  const write = (cid: string, name: string) => a.run(`Writing ${name}'s reference set with ${writerLabel}`, async () => { const v = await api.generateRefSet(id, cid); onSaved(v); return `Reference set written by ${v.by}.`; });
  return (
    <div className="view">
      <div className="view-head">
        <div>
          <h2>Character reference sets</h2>
          <p className="muted">Draw each character sheet first: the other views use it as their reference. Identity words never change.</p>
        </div>
        <div className="actions">
          <button className="ghost" disabled={busy} onClick={() => batch.ask("refs")}>Draw missing sheets and backplates</button>
          <button className="primary" disabled={busy || !series.characters.some((c) => c.reference_set?.length)} onClick={() => batch.ask("views")}>Draw missing views</button>
        </div>
      </div>
      <Status a={a} />
      <Status a={batch.a} />
      {series.characters.map((c) => (
        <section key={c.id} className="card">
          <div className="card-head">
            <div>
              <h3>{c.name || c.role} <span className="pill">{c.role}</span></h3>
              <p className="muted">{c.look}</p>
              <p className="chips">{c.identity.map((w) => <span key={w} className="pill">{w}</span>)}</p>
            </div>
            <div className="actions">
              <button className="ghost small" disabled={busy} onClick={() => batch.ask("refs", [`char-${c.id}`])}>{c.reference_image ? "Redraw sheet" : "Draw sheet"}</button>
              <button className="ghost small" disabled={busy || !c.name} onClick={() => write(c.id, c.name)}>{c.reference_set?.length ? "Rewrite" : "Generate"} set with {writerLabel}</button>
              <button className="ghost small" disabled={busy || !c.reference_set?.length} onClick={() => batch.ask("views", [`char-${c.id}`])}>Draw all views</button>
            </div>
          </div>
          <div className="refset">
            <figure>
              <div className="frame">{c.reference_image ? <img src={api.file(id, c.reference_image)} alt={`${c.name} character sheet`} /> : <span className="no-frame">No sheet yet</span>}</div>
              <figcaption><b>Character sheet</b></figcaption>
            </figure>
            {c.reference_set?.map((view, i) => (
              <figure key={view.view}>
                <div className="frame">{view.image ? <img src={api.file(id, view.image)} alt={`${c.name}, ${view.view}`} /> : <span className="no-frame">Not drawn</span>}</div>
                <figcaption>
                  <b>{view.view}</b>
                  <details><summary>Prompt</summary><p className="mono">{view.prompt}</p></details>
                  <button className="linkish" disabled={busy} onClick={() => batch.ask("views", [`view-${c.id}-${i + 1}`])}>{view.image ? "Draw again" : "Draw"}</button>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      ))}
      <section className="card">
        <h3>Locations</h3>
        <div className="refset">
          {series.locations.map((l) => (
            <figure key={l.id}>
              <div className="frame">{l.backplate ? <img src={api.file(id, l.backplate)} alt={`${l.name} backplate`} /> : <span className="no-frame">No backplate yet</span>}</div>
              <figcaption>
                <b>{l.name}</b>
                <p className="muted">{l.lighting}</p>
                <button className="linkish" disabled={busy} onClick={() => batch.ask("refs", [`bg-${l.id}`])}>{l.backplate ? "Draw again" : "Draw"}</button>
              </figcaption>
            </figure>
          ))}
        </div>
      </section>
      {batch.dialog}
    </div>
  );
}
