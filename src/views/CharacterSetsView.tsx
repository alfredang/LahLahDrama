// Character reference sets: the sheet, the extra views and the backplates that keep one face per person.
import { SHEET_PANELS } from "../../shared/prompt";
import type { Series } from "../../shared/types";
import { api, type SeriesView } from "../api";
import { useBatch } from "../generate";
import { Status, useAction } from "../ui";

/** "a mid-30s woman, high bun" -> "A mid-30s woman, high bun." */
const sentence = (s: string) => (s.trim() ? `${s.trim()[0].toUpperCase()}${s.trim().slice(1).replace(/\.$/, "")}.` : "Describe the look under Episodes > Story and characters first.");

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
          <h2>Characters and places</h2>
          <p className="muted">One sheet per person: front, back and face on plain grey. Every storyboard frame and video prompt uses it, so the person never changes. The words in the pills go into every prompt.</p>
        </div>
        <div className="actions">
          <button className="primary" disabled={busy} onClick={() => batch.ask("refs")}>Draw missing sheets and places</button>
        </div>
      </div>
      <Status a={a} />
      <Status a={batch.a} />
      {series.characters.map((c) => (
        <section key={c.id} className="card">
          <div className="sheet">
            <div className="frame">{c.reference_image ? <img src={api.file(id, c.reference_image)} alt={`${c.name}: ${SHEET_PANELS.join(", ")}`} /> : <span className="no-frame">No sheet yet</span>}</div>
            <div>
              <h3>{c.name || c.role}</h3>
              <p className="look">{sentence(c.look)}</p>
              <p className="chips">{c.identity.map((w) => <span key={w} className="pill">{w}</span>)}</p>
              <div className="actions">
                <button className={c.reference_image ? "ghost" : "primary"} disabled={busy || !c.look} onClick={() => batch.ask("refs", [`char-${c.id}`])}>{c.reference_image ? "Draw the sheet again" : "Draw the sheet"}</button>
                <button className="ghost" disabled={busy || !c.name} onClick={() => write(c.id, c.name)}>{c.reference_set?.length ? "Rewrite the extra views" : `Add extra views with ${writerLabel}`}</button>
                {!!c.reference_set?.length && <button className="ghost" disabled={busy} onClick={() => batch.ask("views", [`char-${c.id}`])}>Draw the extra views</button>}
              </div>
            </div>
          </div>
          {!!c.reference_set?.length && <div className="refset">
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
          </div>}
        </section>
      ))}
      <section className="card">
        <h3>Locations</h3>
        <div className="refset">
          {series.locations.map((l) => (
            <figure key={l.id}>
              <div className="frame">{l.backplate ? <img src={api.file(id, l.backplate)} alt={`Background picture of ${l.name}`} /> : <span className="no-frame">No picture yet</span>}</div>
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
