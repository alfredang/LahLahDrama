// From storyboard to a published episode: Muse or ChatGPT makes the clips from a ZIP (no credits needed), LahLah Video joins and publishes them.
import { useEffect, useState } from "react";
import { clipName, readClipName } from "../../shared/clipName";
import { shapeOf } from "../../shared/frame";
import { chatgptMessage } from "../../shared/prompt";
import type { Series } from "../../shared/types";
import { api, type Ready } from "../api";
import { copyText } from "../clipboard";
import { Status, useAction } from "../ui";

interface Picked {
  file: File;
  to: string; // "1-2" = episode 1, shot 2; "" = not matched yet
}
type Tool = "meta" | "chatgpt" | "other";
const list = (notes: string[]) => (notes.length ? ` ${notes.join(" ")}` : "");

export function ExportFlow({ series, n, onChanged, onGo }: { series: Series; n: number; onChanged: () => void; onGo: (tab: "storyboard" | "characters" | "scripts") => void }) {
  const id = series.id;
  const [all, setAll] = useState(false);
  const [ready, setReady] = useState<Ready | null>(null);
  const [tool, setTool] = useState<Tool>("meta"); // where the clips are filmed; it is written in the results and the AI label note
  const [saved, setSaved] = useState("");
  const [picked, setPicked] = useState<Picked[]>([]);
  const [replaces, setReplaces] = useState("");
  const a = useAction();
  const load = async () => setReady(await api.ready(id));
  useEffect(() => {
    load().catch((e: Error) => a.setError(e.message)); // quietly: a refresh must not wipe the last message
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, series]);
  useEffect(() => setSaved(""), [n, all, tool]);

  const eps = (ready?.episodes ?? []).filter((e) => all || e.n === n);
  const chosen = eps.map((e) => e.n);
  const sum = (k: "frames" | "clips") => eps.reduce((t, e) => ({ have: t.have + e[k].have, of: t.of + e[k].of }), { have: 0, of: 0 });
  const [frames, clips] = [sum("frames"), sum("clips")];
  const unwritten = eps.filter((e) => e.missing.length);
  const written = eps.length > 0 && !unwritten.length;
  const pictures = ready?.pictures ?? { have: 0, of: 0 };
  const which = all ? "the whole series" : `episode ${n}`;
  const busy = !!a.busy || !ready;

  const zip = () => a.run("Making the ZIP", async () => { const r = await api.museZip(id, chosen); setSaved(r.file); return `${r.clips} clips to make.${list(r.notes)}`; });
  const everything = () => a.run("Making the ZIP", async () => { const r = await api.everythingZip(id); setSaved(r.file); return `${r.files} files, ${Math.max(1, Math.round(r.bytes / 1e6))} MB.${list(r.notes)}`; });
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
          await api.addClip(id, ep, shot, tool, p.file);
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
          <h2>Make the video</h2>
          <p className="muted">LahLah Drama writes it, Meta Muse or ChatGPT helps you film it, LahLah Video edits and publishes it. Shape: {shapeOf(series.format.aspect_ratio).label}.</p>
        </div>
        <div className="seg" role="group" aria-label="What to make">
          <button className={all ? "" : "on"} aria-pressed={!all} onClick={() => setAll(false)}>Episode {n}</button>
          <button className={all ? "on" : ""} aria-pressed={all} onClick={() => setAll(true)}>Whole series</button>
        </div>
      </header>
      <section className="card">
        <Status a={a} />
        <ol className="flow">
          <li className={written && pictures.have === pictures.of && frames.have === frames.of ? "done" : ""}>
            <span className="n">1</span>
            <div>
              <h3>Check the storyboard and pictures</h3>
              <p className="muted">
                {unwritten.length ? `Still to write: ${unwritten.map((e) => `episode ${e.n} (${e.missing.join(", ")})`).join("; ")}.` : "Scenes, shots, script and prompts are written."} {pictures.have} of {pictures.of} character sheets and places drawn, {frames.have} of {frames.of} storyboard frames.
              </p>
            </div>
            <div className="actions">
              <button className="ghost small" onClick={() => onGo("characters")}>Character Sets</button>
              <button className="ghost small" onClick={() => onGo("storyboard")}>Storyboard</button>
            </div>
          </li>
          <li className={clips.of > 0 && clips.have === clips.of ? "done" : ""}>
            <span className="n">2</span>
            <div>
              <h3>Film the shots</h3>
              <p className="muted">You do not need Higgsfield credits. Choose the app you have.</p>
            </div>
            <div className="actions">
              <div className="seg" role="group" aria-label="Where to film">
                <button className={tool === "chatgpt" ? "" : "on"} aria-pressed={tool !== "chatgpt"} onClick={() => setTool("meta")}>Meta Muse</button>
                <button className={tool === "chatgpt" ? "on" : ""} aria-pressed={tool === "chatgpt"} onClick={() => setTool("chatgpt")}>ChatGPT</button>
              </div>
            </div>
            <div className="more">
              {tool === "chatgpt" ? (
                <ol className="how">
                  <li>Save the ZIP. It goes to your Downloads folder with the whole series: story, scripts, prompts and pictures.</li>
                  <li>Open ChatGPT, choose GPT-6.3 Astra, start a new chat and attach the ZIP.</li>
                  <li>Copy the message, paste it in and send it.</li>
                  <li>Save each clip under the name in the brief, such as {clipName(n, 1)}.mp4.</li>
                </ol>
              ) : (
                <ol className="how">
                  <li>Save the ZIP. It goes to your Downloads folder with the storyboard, the pictures and one prompt per clip. Unzip it.</li>
                  <li>Open Muse. For each clip in prompts.txt, attach the pictures it names and paste the prompt.</li>
                  <li>Save each clip under the name in its prompt, such as {clipName(n, 1)}.mp4.</li>
                </ol>
              )}
              <p className="muted">
                {tool === "chatgpt"
                  ? "ChatGPT can make clips only if your account has a video app connected. If not, it checks the story and improves the prompts, and you film them in Muse."
                  : "Muse limits how many clips you can make. Try one first."}
              </p>
              <div className="actions">
                {tool === "chatgpt" ? (
                  <>
                    <button className="primary" disabled={busy} onClick={everything}>Save the ChatGPT ZIP</button>
                    <button className="ghost" disabled={busy} onClick={() => a.run("", async () => (copyText(chatgptMessage(n)), "Message copied. Paste it in ChatGPT."))}>Copy the message</button>
                    <button className="ghost" disabled={busy} onClick={() => a.run("", async () => void (await api.openSite("chatgpt")))}>Open ChatGPT</button>
                  </>
                ) : (
                  <>
                    <button className="primary" disabled={busy || eps.length === unwritten.length} onClick={zip}>Save the Muse ZIP</button>
                    <button className="ghost" disabled={busy} onClick={() => a.run("", async () => void (await api.openSite("meta")))}>Open Muse</button>
                  </>
                )}
              </div>
            </div>
            {saved && <p className="more file note">Saved: {saved}</p>}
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
                        <optgroup key={ep.n} label={`Episode ${ep.n}: ${ep.title}`}>
                          {ep.film.map((f) => <option key={f.shot} value={`${ep.n}-${f.shot}`}>{f.label}</option>)}
                        </optgroup>
                      ))}
                    </select>
                    <button className="icon" aria-label={`Leave out ${p.file.name}`} onClick={() => setPicked(picked.filter((_, j) => j !== i))}>×</button>
                  </div>
                ))}
                <label className="made">
                  Made with
                  <select value={tool} onChange={(e) => setTool(e.target.value as Tool)}>
                    <option value="meta">Meta Muse</option>
                    <option value="chatgpt">ChatGPT</option>
                    <option value="other">Another tool</option>
                  </select>
                </label>
                <div className="actions">
                  <button className="primary" disabled={busy || !picked.some((p) => p.to)} onClick={add}>Add {picked.filter((p) => p.to).length || ""} clip{picked.filter((p) => p.to).length === 1 ? "" : "s"}</button>
                </div>
              </div>
            )}
          </li>
          <li>
            <span className="n">4</span>
            <div>
              <h3>Edit in LahLah Video</h3>
              <p className="muted">Clips, captions and typed cards arrive in order. A shot with no clip yet shows its storyboard frame, so you can check the timing first.</p>
            </div>
            <div className="actions">
              <button className="primary" disabled={busy || !eps.some((e) => e.film.length)} onClick={() => open(false)}>Open {which} in LahLah Video</button>
            </div>
          </li>
          <li>
            <span className="n">5</span>
            <div>
              <h3>Publish to YouTube, TikTok or Instagram</h3>
              <p className="muted">Share from LahLah Video when the edit is done. Switch on each platform's AI label.</p>
            </div>
          </li>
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
