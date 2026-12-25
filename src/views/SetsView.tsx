// The two picture sets of Pre-Production: one sheet per person, one picture per place. Each has its
// prompt in full, so a learner with no image tool can make the picture elsewhere and add it here.
// Both can have extra views: the same person or the same empty place from other sides. They are optional.
import { SHEET_PANELS, backplatePrompt, characterSheetPrompt, isPicture, pictureName } from "../../shared/prompt";
import { PLACE_VIEWS, REFERENCE_VIEWS, referencePictures } from "../../shared/studio";
import type { Series } from "../../shared/types";
import { api, type SeriesView } from "../api";
import { useBatch } from "../generate";
import { AddPicture, CopyButton, Status, useAction } from "../ui";

/** "a mid-30s woman, high bun" -> "A mid-30s woman, high bun." */
const sentence = (s: string, blank: string) => (s.trim() ? `${s.trim()[0].toUpperCase()}${s.trim().slice(1).replace(/\.$/, "")}.` : blank);

export function SetsView({ which, series, n, writerLabel, onSaved }: { which: "characters" | "locations"; series: Series; n: number; writerLabel: string; onSaved: (v: SeriesView) => void }) {
  const id = series.id;
  const people = which === "characters";
  const a = useAction();
  const reload = async () => onSaved(await api.series(id));
  const batch = useBatch(id, n, reload);
  const busy = !!a.busy || !!batch.a.busy;
  const writeViews = async (kind: "char" | "place", key: string) => { const v = await (kind === "char" ? api.generateRefSet(id, key) : api.generatePlaceSet(id, key)); onSaved(v); return `Extra views written by ${v.by}.`; };
  const write = (key: string, name: string) => a.run(`Writing more views of ${name} with ${writerLabel}`, () => writeViews(people ? "char" : "place", key));
  const add = (kind: "char" | "place", key: string, name: string, f: File) => a.run(`Adding the picture of ${name}`, async () => { onSaved(await api.addPicture(id, kind, key, f)); return `Picture added for ${name}. Every prompt that needs it now names it.`; });
  const addView = (key: string, name: string, view: number, f: File) => a.run(`Adding a picture of ${name}`, async () => { onSaved(await api.addPicture(id, people ? "char" : "place", key, f, view)); return `Picture added for ${name}.`; });
  const rows = people
    ? series.characters.map((c) => ({ key: c.id, target: `char-${c.id}`, name: c.name || c.role, words: c.look, rel: c.reference_image, prompt: characterSheetPrompt(series, c) }))
    : series.locations.map((l) => ({ key: l.id, target: `bg-${l.id}`, name: l.name, words: l.description, rel: l.backplate, prompt: backplatePrompt(series, l) }));
  // With the practice image tool a placeholder is as good as it gets, so only empty ones are missing.
  const missing = rows.filter((r) => r.words.trim() && (series.providers.image === "mock" ? !r.rel : !isPicture(r.rel)));
  // One action for both sets: write the prompts of the extra views that have none, then draw. The server
  // puts the main pictures first, and every batch shows its cost and waits for a yes.
  const every = referencePictures(series);
  const undrawn = every.filter((r) => (series.providers.image === "mock" ? !r.image : !r.rel)).length;
  const unwritten = [
    ...series.characters.filter((c) => !c.reference_set?.length && c.look.trim() && c.identity.length > 0).map((c) => ({ kind: "char" as const, key: c.id, name: c.name || c.role, views: REFERENCE_VIEWS.length })),
    ...series.locations.filter((l) => !l.reference_set?.length && l.description.trim() && l.lighting.trim()).map((l) => ({ kind: "place" as const, key: l.id, name: l.name, views: PLACE_VIEWS.length })),
  ];
  const toMake = undrawn + unwritten.reduce((t, x) => t + x.views, 0);
  const makeAll = async () => {
    for (const [i, x] of unwritten.entries()) {
      let ok = false;
      await a.run(`Writing the extra views of ${x.name} with ${writerLabel} (${i + 1} of ${unwritten.length})`, async () => { await writeViews(x.kind, x.key); ok = true; });
      if (!ok) return; // the reason is on screen
    }
    await batch.ask("sets");
  };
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
          {toMake > 0 && <p className="muted">Make every missing picture works on both sets: main pictures first, then the extra views that copy them. Extra views are optional.</p>}
        </div>
        {(missing.length > 0 || toMake > 0) && (
          <div className="actions">
            {missing.length > 0 && <button className="primary" disabled={busy} onClick={() => batch.ask("refs", missing.map((r) => r.target))}>Draw the missing pictures</button>}
            {toMake > 0 && <button className="ghost" disabled={busy} onClick={makeAll}>Make every missing picture ({toMake})</button>}
          </div>
        )}
      </div>
      <Status a={a} />
      <Status a={batch.a} />
      {rows.map((r) => {
        const real = isPicture(r.rel);
        const c = people ? series.characters.find((x) => x.id === r.key) : undefined;
        const l = people ? undefined : series.locations.find((x) => x.id === r.key);
        const set = (c ?? l)?.reference_set ?? [];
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
                  <AddPicture busy={busy} onPick={(f) => add(people ? "char" : "place", r.key, r.name, f)} />
                  <button className="linkish" disabled={busy || (c ? !c.name : !l?.description.trim() || !l.lighting.trim())} onClick={() => write(r.key, r.name)}>{set.length ? "Rewrite the extra views" : `Add extra views with ${writerLabel}`}</button>
                  {set.length > 0 && <button className="linkish" disabled={busy} onClick={() => batch.ask("views", [r.target])}>Draw the extra views</button>}
                </div>
              </div>
            </div>
            {set.length > 0 && (
              <div className="refset">
                {set.map((view, i) => {
                  const key = `${people ? "view" : "place"}-${r.key}-${i + 1}`;
                  const p = every.find((x) => x.key === key);
                  const text = p?.text ?? view.prompt;
                  return (
                    <figure key={view.view}>
                      <div className="frame">{view.image ? <img src={api.file(id, view.image)} alt={`${r.name}, ${view.view}`} /> : <span className="no-frame">Not drawn</span>}</div>
                      <figcaption>
                        <b>{view.view}</b>
                        {p?.rel && <a className="linkish" href={api.download(id, p.rel, p.file)}>Download</a>}
                        <details><summary>Prompt</summary><p className="mono">{text}</p>{p?.attach && <p className="muted">Attach <code>{p.attach}</code></p>}</details>
                        <CopyButton text={text} label="Copy prompt" />
                        <button className="linkish" disabled={busy} onClick={() => batch.ask("views", [key])}>{view.image ? "Draw again" : "Draw"}</button>
                        <AddPicture small busy={busy} onPick={(f) => addView(r.key, `${r.name}, ${view.view.toLowerCase()}`, i + 1, f)} />
                      </figcaption>
                    </figure>
                  );
                })}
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
