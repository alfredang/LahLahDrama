// The two picture sets of Pre-Production: one sheet per person, one picture per place. Each has its
// prompt in full, so a learner with no image tool can make the picture elsewhere and add it here.
import { SHEET_PANELS, backplatePrompt, characterSheetPrompt, isPicture, pictureName } from "../../shared/prompt";
import type { Series } from "../../shared/types";
import { api, type SeriesView } from "../api";
import { useBatch } from "../generate";
import { CopyButton, Status, useAction } from "../ui";

/** "a mid-30s woman, high bun" -> "A mid-30s woman, high bun." */
const sentence = (s: string, blank: string) => (s.trim() ? `${s.trim()[0].toUpperCase()}${s.trim().slice(1).replace(/\.$/, "")}.` : blank);

export function SetsView({ which, series, n, writerLabel, onSaved }: { which: "characters" | "locations"; series: Series; n: number; writerLabel: string; onSaved: (v: SeriesView) => void }) {
  const id = series.id;
  const people = which === "characters";
  const a = useAction();
  const reload = async () => onSaved(await api.series(id));
  const batch = useBatch(id, n, reload);
  const busy = !!a.busy || !!batch.a.busy;
  const write = (cid: string, name: string) => a.run(`Writing more views of ${name} with ${writerLabel}`, async () => { const v = await api.generateRefSet(id, cid); onSaved(v); return `Extra views written by ${v.by}.`; });
  const add = (kind: "char" | "place", key: string, name: string, f: File) => a.run(`Adding the picture of ${name}`, async () => { onSaved(await api.addPicture(id, kind, key, f)); return `Picture added for ${name}. Every prompt that needs it now names it.`; });
  const rows = people
    ? series.characters.map((c) => ({ key: c.id, target: `char-${c.id}`, name: c.name || c.role, words: c.look, rel: c.reference_image, prompt: characterSheetPrompt(series, c) }))
    : series.locations.map((l) => ({ key: l.id, target: `bg-${l.id}`, name: l.name, words: l.description, rel: l.backplate, prompt: backplatePrompt(series, l) }));
  // With the practice image tool a placeholder is as good as it gets, so only empty ones are missing.
  const missing = rows.filter((r) => r.words.trim() && (series.providers.image === "mock" ? !r.rel : !isPicture(r.rel)));
  const done = rows.filter((r) => isPicture(r.rel)).length;

  return (
    <div className="view">
      <div className="view-head">
        <div>
          <h2>{people ? "Character Set" : "Location Set"}</h2>
          <p className="muted">
            {people
              ? "One picture per person: front, back and face on plain grey. Attach it to every shot with that person, so the face, hair and clothes never change."
              : "One picture per place, with nobody in it. Attach it to every shot filmed there, so the room and the light never change."}{" "}
            <b>{done} of {rows.length} {people ? "people" : "places"} have a picture.</b>
          </p>
        </div>
        {missing.length > 0 && (
          <div className="actions">
            <button className="primary" disabled={busy} onClick={() => batch.ask("refs", missing.map((r) => r.target))}>Draw the missing pictures</button>
          </div>
        )}
      </div>
      <Status a={a} />
      <Status a={batch.a} />
      {rows.map((r) => {
        const real = isPicture(r.rel);
        const c = people ? series.characters.find((x) => x.id === r.key) : undefined;
        const l = people ? undefined : series.locations.find((x) => x.id === r.key);
        const file = pictureName(people ? "person" : "place", r.key, r.rel);
        return (
          <section key={r.key} className="card">
            <div className={people ? "sheet" : "sheet place"}>
              <div className="pic">
                <div className="frame">{r.rel ? <img src={api.file(id, r.rel)} alt={people ? `${r.name}: ${SHEET_PANELS.join(", ")}` : `Picture of ${r.name}`} /> : <span className="no-frame">No picture yet</span>}</div>
                {real ? <p className="filename"><code>{file}</code> <a className="linkish" href={api.download(id, r.rel, file)}>Download</a></p> : r.rel && <p className="muted">Practice placeholder, not a picture.</p>}
              </div>
              <div className="about">
                <h3>{r.name}</h3>
                <p className="look">{sentence(r.words, people ? "Describe the look under Episodes > Story and characters first." : "Describe the empty place under Episodes > Story and characters first.")}</p>
                {c && c.identity.length > 0 && <p className="chips">{c.identity.map((w) => <span key={w} className="pill">{w}</span>)}</p>}
                {l?.lighting && <p><b>Lighting</b> {l.lighting}</p>}
                <div className="picture-prompt">
                  <div className="line"><b>Prompt for this picture</b><CopyButton text={r.prompt} label="Copy prompt" disabled={!r.words.trim()} /></div>
                  <p>{r.words.trim() ? r.prompt : "The prompt appears here once the description is written."}</p>
                </div>
                <div className="actions">
                  <button className={r.rel ? "ghost" : "primary"} disabled={busy || !r.words.trim()} onClick={() => batch.ask("refs", [r.target])}>{r.rel ? "Draw again" : "Draw"}</button>
                  <label className={`ghost button${busy ? " off" : ""}`}>
                    Add a picture
                    <input type="file" accept="image/png,image/jpeg,image/webp" hidden disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) add(people ? "char" : "place", r.key, r.name, f); e.target.value = ""; }} />
                  </label>
                  {c && <button className="linkish" disabled={busy || !c.name} onClick={() => write(c.id, c.name)}>{c.reference_set?.length ? "Rewrite the extra views" : `Add extra views with ${writerLabel}`}</button>}
                  {!!c?.reference_set?.length && <button className="linkish" disabled={busy} onClick={() => batch.ask("views", [`char-${c.id}`])}>Draw the extra views</button>}
                </div>
              </div>
            </div>
            {!!c?.reference_set?.length && (
              <div className="refset">
                {c.reference_set.map((view, i) => (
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
            )}
          </section>
        );
      })}
      {!rows.length && <p className="empty card">{people ? "Nobody is on screen yet. Add a character" : "No places yet. Add a place"} under Episodes &gt; Story and characters.</p>}
      {!people && <p className="muted">To change what a place looks like or its light, open Episodes &gt; Story and characters.</p>}
      {batch.dialog}
    </div>
  );
}
