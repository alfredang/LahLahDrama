// Production (stage "film"): the learner films each prompt in Muse, Higgsfield or ChatGPT and adds the clips.
// Post-Production (stage "post"): LahLah Video joins, cuts, checks and publishes them.
import { useEffect, useState } from "react";
import { clipName, readClipName } from "../../shared/clipName";
import { shapeOf } from "../../shared/frame";
import { Unit } from "../../shared/kinds";
import { chatgptMessage } from "../../shared/prompt";
import { FILM_TOOLS, toolInfo } from "../../shared/tools";
import type { Series } from "../../shared/types";
import { api, type Ready } from "../api";
import { useTool } from "../tool";
import { CopyButton, Status, ToolPick, savedAs, useAction } from "../ui";

interface Picked {
  file: File;
  to: string; // "1-2" = episode 1, shot 2; "" = not matched yet
}
const list = (notes: string[]) => (notes.length ? ` ${notes.join(" ")}` : "");

export function ExportFlow({ stage, series, n, onChanged, onGo }: { stage: "film" | "post"; series: Series; n: number; onChanged: () => void; onGo: (tab: "characters" | "locations" | "prompts" | "check" | "film") => void }) {
  const id = series.id;
  const [all, setAll] = useState(false);
  const [ready, setReady] = useState<Ready | null>(null);
  const [toolId, setTool] = useTool(); // where the clips are filmed; it is written in the results and the AI label note
  const tool = toolInfo(toolId);
  const [other, setOther] = useState(false); // the clips came from somewhere else
  const [picked, setPicked] = useState<Picked[]>([]);
  const [replaces, setReplaces] = useState("");
  const a = useAction();
  const load = async () => setReady(await api.ready(id));
  useEffect(() => {
    load().catch((e: Error) => a.setError(e.message)); // quietly: a refresh must not wipe the last message
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, series]);

  const eps = (ready?.episodes ?? []).filter((e) => all || e.n === n);
  const chosen = eps.map((e) => e.n);
  const sum = (k: "frames" | "clips") => eps.reduce((t, e) => ({ have: t.have + e[k].have, of: t.of + e[k].of }), { have: 0, of: 0 });
  const [frames, clips] = [sum("frames"), sum("clips")];
  const unwritten = eps.filter((e) => e.missing.length);
  const written = eps.length > 0 && !unwritten.length;
  const pictures = ready?.pictures ?? { have: 0, of: 0 };
  const unit = Unit(series).toLowerCase();
  const which = all ? "the whole series" : `${unit} ${n}`;
  const busy = !!a.busy || !ready;

  const zip = () =>
    a.run("Making the ZIP", async () => {
      if (toolId === "chatgpt") {
        const r = await api.everythingZip(id);
        return `${savedAs(r.file)} ${r.files} files, ${Math.max(1, Math.round(r.bytes / 1e6))} MB.${list(r.notes)}`;
      }
      const r = await api.toolZip(id, chosen, toolId);
      return `${savedAs(r.file)} ${r.clips} clips to make.${list(r.notes)}`;
    });
  const pick = (files: File[]) =>
    setPicked(files.map((file) => {
      const m = readClipName(file.name);
      const known = m && ready?.episodes.find((e) => e.n === m.episode)?.film.some((f) => f.shot === m.shot);
      return { file, to: known ? `${m.episode}-${m.shot}` : "" };
    }));
  const add = () =>
    a.run("Adding the clips", async () => {
      const todo = picked.filter((p) => p.to);
      try {
        for (const p of todo) {
          const [ep, shot] = p.to.split("-").map(Number);
          await api.addClip(id, ep, shot, other ? "other" : toolId, p.file);
          setPicked((x) => x.filter((y) => y !== p));
        }
      } finally {
        await load();
        onChanged();
      }
      return `${todo.length} clip${todo.length === 1 ? "" : "s"} added.`;
    });
  const open = (replace: boolean) => {
    setReplaces("");
    a.run("Opening LahLah Video", async () => {
      const r = await api.openInVideo(id, chosen, replace);
      onChanged();
      if (!r.opened) return setReplaces(r.replaces || "Untitled");
      return `“${r.title}” is open in LahLah Video.${list(r.notes)}`;
    });
  };

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h2>{stage === "film" ? "Film the shots" : "Edit and publish"}</h2>
          <p className="muted">{stage === "film" ? "Turn each prompt into one clip in the video tool you have, then bring the clips back here." : "LahLah Video joins the clips, cuts them, adds sound and captions, checks the quality and exports the finished video."} Shape: {shapeOf(series.format.aspect_ratio).label}.</p>
        </div>
        <div className="seg" role="group" aria-label="What to make">
          <button className={all ? "" : "on"} aria-pressed={!all} onClick={() => setAll(false)}>{Unit(series)} {n}</button>
          <button className={all ? "on" : ""} aria-pressed={all} onClick={() => setAll(true)}>Whole series</button>
        </div>
      </header>
      <section className="card">
        <Status a={a} />
        <ol className="flow">
          {stage === "film" && (
            <>
              <li className={written && pictures.have === pictures.of && frames.have === frames.of ? "done" : ""}>
                <span className="n">1</span>
                <div>
                  <h3>Check the pictures</h3>
                  <p className="muted">
                    {unwritten.length ? `Still to write: ${unwritten.map((e) => `${unit} ${e.n} (${e.missing.join(", ")})`).join("; ")}. ` : ""}{pictures.have} of {pictures.of} characters and places have a picture, {frames.have} of {frames.of} storyboard frames are drawn.
                  </p>
                </div>
                <div className="actions">
                  <button className="ghost small" onClick={() => onGo("characters")}>Character Set</button>
                  <button className="ghost small" onClick={() => onGo("locations")}>Location Set</button>
                  <button className="ghost small" onClick={() => onGo("check")}>Pre-Production check</button>
                </div>
              </li>
              <li className={clips.of > 0 && clips.have === clips.of ? "done" : ""}>
                <span className="n">2</span>
                <div>
                  <h3>Film one clip per shot</h3>
                  <p className="muted">Every site gets the same prompts and pictures. Choose the one you have.</p>
                </div>
                <ToolPick chips value={toolId} onChange={setTool} />
                <div className="more">
                  <ol className="how">
                    <li>Press Download everything for {tool.short}. The ZIP has the prompts, the character set, the location set and the storyboard.{toolId !== "chatgpt" && " Unzip it."}</li>
                    {toolId === "chatgpt" ? (
                      <li>Open ChatGPT, start a new chat, attach the ZIP, then paste the message. Or copy one prompt at a time from Prompts.</li>
                    ) : (
                      <li>Open {tool.short}. For each shot: {tool.how[0].toLowerCase()}{tool.how.slice(1)}</li>
                    )}
                    <li>Save each clip under the name beside its prompt, such as {clipName(n, 1)}.mp4.</li>
                  </ol>
                  <p className="muted">{tool.limit}</p>
                  <div className="actions">
                    <button className="primary" disabled={busy || eps.length === unwritten.length} onClick={zip}>Download everything for {tool.short}</button>
                    <button className="ghost" disabled={busy} onClick={() => a.run("", async () => void (await api.openSite(toolId)))}>Open {tool.short}</button>
                    {toolId === "chatgpt" && <CopyButton text={chatgptMessage(n, series)} label="Copy the message" />}
                    <button className="linkish" onClick={() => onGo("prompts")}>Copy one prompt at a time</button>
                  </div>
                </div>
              </li>
              <li className={clips.of > 0 && clips.have === clips.of ? "done" : ""}>
                <span className="n">3</span>
                <div>
                  <h3>Add the finished clips</h3>
                  <p className="muted">{clips.have} of {clips.of} clips are in for {which}. Choose them all at once: the file name says which shot each one is.</p>
                </div>
                <div className="actions">
                  <label className={`ghost button${busy ? " off" : ""}`}>
                    Choose clips
                    <input type="file" multiple accept="video/mp4,video/quicktime,video/webm" hidden disabled={busy} onChange={(e) => { pick([...(e.target.files ?? [])]); e.target.value = ""; }} />
                  </label>
                </div>
                {picked.length > 0 && (
                  <div className="more">
                    {picked.map((p, i) => (
                      <div className="match" key={`${p.file.name}-${i}`}>
                        <span title={p.file.name}>{p.file.name}</span>
                        <select aria-label={`Shot for ${p.file.name}`} value={p.to} onChange={(e) => setPicked(picked.map((x, j) => (j === i ? { ...x, to: e.target.value } : x)))}>
                          <option value="">Which shot is this?</option>
                          {ready?.episodes.map((ep) => (
                            <optgroup key={ep.n} label={`${Unit(series)} ${ep.n}: ${ep.title}`}>
                              {ep.film.map((f) => <option key={f.shot} value={`${ep.n}-${f.shot}`}>{f.label}</option>)}
                            </optgroup>
                          ))}
                        </select>
                        <button className="icon" aria-label={`Leave out ${p.file.name}`} onClick={() => setPicked(picked.filter((_, j) => j !== i))}>×</button>
                      </div>
                    ))}
                    <label className="made">
                      Made with
                      <select value={other ? "other" : toolId} onChange={(e) => { const t = FILM_TOOLS.find((x) => x.id === e.target.value); setOther(!t); if (t) setTool(t.id); }}>
                        {FILM_TOOLS.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                        <option value="other">Another tool</option>
                      </select>
                    </label>
                    <div className="actions">
                      <button className="primary" disabled={busy || !picked.some((p) => p.to)} onClick={add}>Add {picked.filter((p) => p.to).length || ""} clip{picked.filter((p) => p.to).length === 1 ? "" : "s"}</button>
                    </div>
                  </div>
                )}
              </li>
            </>
          )}
          {stage === "post" && (
            <>
              <li>
                <span className="n">1</span>
                <div>
                  <h3>Open it in LahLah Video</h3>
                  <p className="muted">{clips.have} of {clips.of} clips are in for {which}. Clips, captions and typed cards arrive in order. A shot with no clip yet shows its storyboard frame, so you can check the timing first.</p>
                  <p className="muted">Does it not open? In LahLah Video, switch on Settings &gt; API &gt; Allow API control. Or press Build editor folder below, then choose File &gt; Open edit… in LahLah Video and pick lahlah-edit.json.</p>
                </div>
                <div className="actions">
                  {clips.have < clips.of && <button className="ghost" onClick={() => onGo("film")}>Film the shots</button>}
                  <button className="primary" disabled={busy || !eps.some((e) => e.film.length)} onClick={() => open(false)}>Open {which} in LahLah Video</button>
                </div>
              </li>
              <li>
                <span className="n">2</span>
                <div>
                  <h3>Join, cut, add sound and check</h3>
                  <p className="muted">In LahLah Video, trim each clip to the edit list below, set the sound and captions, run the quality check, then export.</p>
                </div>
              </li>
              <li>
                <span className="n">3</span>
                <div>
                  <h3>Publish to YouTube, TikTok or Instagram</h3>
                  <p className="muted">Share from LahLah Video when the edit is done. Switch on each platform's AI label.</p>
                </div>
              </li>
            </>
          )}
        </ol>
      </section>
      {replaces && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="Replace the open project">
          <div className="dialog">
            <h3>LahLah Video has unsaved work open</h3>
            <p>“{replaces}” has not been saved to a file. Save it there first if you want to keep it. Opening {which} replaces it.</p>
            <div className="actions end">
              <button className="btn" autoFocus onClick={() => setReplaces("")}>Cancel</button>
              <button className="btn primary" onClick={() => open(true)}>Replace it</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
