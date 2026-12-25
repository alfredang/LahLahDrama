// One filmed shot, ready to hand to a video tool: the whole prompt, the pictures to attach in the order
// the prompt counts them, and the name to save the clip under.
import { useEffect, useState } from "react";
import { type Attachment, type FilmShot, type StillShot, changedParts } from "../../shared/prompt";
import type { PromptLogRow, PromptParts, Series } from "../../shared/types";
import { PROMPT_PART_LABELS } from "../../shared/types";
import { api } from "../api";
import { AddPicture, CopyButton } from "../ui";

export interface CardActions {
  busy: boolean;
  onClip: (f: File) => void;
  onRefine: (part: keyof PromptParts, value: string) => void;
  onGo: (tab: "characters" | "locations" | "film") => void;
}
export const cardState = (f: FilmShot, rows: PromptLogRow[]): { text: string; look: string } =>
  !f.prompt ? { text: "No prompt yet", look: "bad" } : rows.length ? { text: "Clip added", look: "ok" } : f.attach.some((x) => !x.image) ? { text: "Picture missing", look: "bad" } : { text: "Prompt ready", look: "ok" };

export function PromptCard({ f, series, rows, frame, busy, onClip, onRefine, onGo }: { f: FilmShot; series: Series; rows: PromptLogRow[]; frame: string } & CardActions) {
  const state = cardState(f, rows);
  const used = f.shot.end_sec - f.shot.start_sec;
  if (!f.prompt)
    return (
      <article className="shotcard" id={`shot-${f.shot.shot}`}>
        <header><h3>Shot {f.shot.shot}</h3><span className="pill bad">{state.text}</span><span className="muted">{f.shot.subject}: {f.shot.action}</span></header>
      </article>
    );
  return (
    <article className="shotcard" id={`shot-${f.shot.shot}`}>
      <header>
        <h3>Shot {f.shot.shot}</h3>
        <span className="secs">{f.seconds} seconds</span>
        <span className={`pill ${state.look}`}>{state.text}</span>
        {used < f.seconds && <span className="muted">The edit uses {used}. Video tools start at {f.seconds}.</span>}
        <span className="spacer" />
        <CopyButton text={f.text} label="Copy prompt" primary />
      </header>
      <div className={frame ? "cols framed" : "cols"}>
        {frame && (
          <figure>
            <img src={api.file(series.id, frame)} alt={`Storyboard frame of shot ${f.shot.shot}`} />
            <figcaption>Storyboard: your guide. Do not attach it.</figcaption>
          </figure>
        )}
        <PromptLines text={f.text} />
        <aside>
          <h4>Attach these pictures</h4>
          <Attachments series={series} attach={f.attach} onGo={onGo} />
          <h4>Save the clip as</h4>
          <p className="saveas"><code>{f.file}</code><CopyButton text={f.file} label="Copy name" /></p>
        </aside>
      </div>
      {f.prompt.pending_change && <p className="callout small">Change waiting for the next version: <b>{f.prompt.pending_change}</b></p>}
      <footer>
        <label className={`ghost small button${busy ? " off" : ""}`}>
          Add the finished clip
          <input type="file" accept="video/mp4,video/quicktime,video/webm" hidden disabled={busy} onChange={(e) => { const x = e.target.files?.[0]; if (x) onClip(x); e.target.value = ""; }} />
        </label>
        {rows.length > 0 && <button className="linkish" onClick={() => onGo("film")}>{rows.length} version{rows.length === 1 ? "" : "s"} made. Check {rows.length === 1 ? "it" : "them"} under Film the shots</button>}
      </footer>
      {rows.length > 0 && <Refine f={f} busy={busy} onRefine={onRefine} />}
    </article>
  );
}

const PromptLines = ({ text }: { text: string }) => (
  <div className="prompt-text">
    {text.split("\n").map((line) => {
      const m = /^([A-Z][A-Z ]+): (.*)$/.exec(line);
      return m ? <p key={m[1]}><b>{m[1]}:</b> {m[2]}</p> : <p key="lead">{line}</p>;
    })}
  </div>
);

const Attachments = ({ series, attach, onGo }: { series: Series; attach: Attachment[]; onGo: CardActions["onGo"] }) => (
  <>
    {attach.map((x) =>
      x.image ? (
        <div className="attach" key={x.kind}>
          <img className={x.kind} src={api.file(series.id, x.path)} alt={`Image ${x.image}: ${x.name}`} />
          <div>
            <b>Image {x.image}</b>
            <span>{x.name}</span>
            <code>{x.file}</code>
            <a className="linkish" href={api.download(series.id, x.path, x.file)}>Download</a>
          </div>
        </div>
      ) : (
        <p className="nopic" key={x.kind}>
          <b>No picture yet for {x.name}.</b> The prompt uses words only, so the {x.kind === "person" ? "face" : "place"} may change.{" "}
          <button className="linkish" onClick={() => onGo(x.kind === "person" ? "characters" : "locations")}>Open {x.kind === "person" ? "Character Set" : "Location Set"}</button>
        </p>
      ),
    )}
    {!attach.length && <p className="muted">None needed.</p>}
  </>
);

/** A shot nobody films: the picture prompt behind it, the exact words to type, and the way back for a finished picture. */
export function StillPart({ still, series, frame, busy, canAdd, onFrame, onGo }: { still: StillShot; series: Series; frame: string; busy: boolean; canAdd: boolean; onFrame: (f: File) => void; onGo: CardActions["onGo"] }) {
  const words = still.words.map((w) => (
    <p className="towrite" key={w.on}>
      <span>{w.on === "black" ? "Type on a black background" : "Type over the picture"}</span>
      <b>{w.text}</b>
      <CopyButton text={w.text} label="Copy words" />
    </p>
  ));
  if (!still.text) return <div className="still">{words}</div>;
  return (
    <div className="still">
      <div className="line">
        <b>Prompt for a still picture</b>
        <span className="muted">{still.note}</span>
        <CopyButton text={still.text} label="Copy picture prompt" />
      </div>
      <div className={frame ? "cols framed" : "cols"}>
        {frame && (
          <figure>
            <img src={api.file(series.id, frame)} alt={`Picture for shot ${still.shot.shot}`} />
            <figcaption>Storyboard: the edit uses this picture.</figcaption>
          </figure>
        )}
        <PromptLines text={still.text} />
        <aside>
          <h4>Attach these pictures</h4>
          <Attachments series={series} attach={still.attach} onGo={onGo} />
          <h4>Save the picture as</h4>
          <p className="saveas"><code>{still.file}</code><CopyButton text={still.file} label="Copy name" /></p>
        </aside>
      </div>
      {words}
      <footer>
        <AddPicture small busy={busy || !canAdd} onPick={onFrame} />
        <span className="muted">{canAdd ? "It becomes the storyboard frame, which the edit uses for this shot." : "Write the storyboard first, then you can add a picture here."}</span>
      </footer>
    </div>
  );
}

/** After the first clip: one labelled part at a time, so the learner sees what each change did. */
function Refine({ f, busy, onRefine }: { f: FilmShot; busy: boolean; onRefine: CardActions["onRefine"] }) {
  const p = f.prompt!;
  const [part, setPart] = useState<keyof PromptParts>("action");
  const [value, setValue] = useState(p.parts.action);
  useEffect(() => setValue(p.parts[part]), [part, p]);
  const diff = changedParts(p.generated_parts ?? p.parts, { ...p.parts, [part]: value });
  return (
    <div className="refine">
      <label>
        Change ONE part
        <select value={part} onChange={(e) => setPart(e.target.value as keyof PromptParts)}>
          {PROMPT_PART_LABELS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
        </select>
      </label>
      <textarea aria-label={`New text for shot ${f.shot.shot}`} rows={2} value={value} onChange={(e) => setValue(e.target.value)} />
      <button className="ghost" disabled={busy || diff.length !== 1} onClick={() => onRefine(part, value)} title={diff.length > 1 ? `You would change ${diff.join(" and ")}` : ""}>
        Save this one change
      </button>
    </div>
  );
}
