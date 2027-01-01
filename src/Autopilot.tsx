// "Generate a series": the storyline and the number of episodes in, a whole written (and filmed) series out.
import { useEffect, useRef, useState } from "react";
import { KINDS, findKind } from "../shared/kinds";
import type { AutopilotRun, ProviderInfo } from "../shared/types";
import { api } from "./api";
import { findGenre } from "../shared/genres";
import { GenrePick } from "./GenrePick";
import { ShapeSelect, Status, useAction } from "./ui";

export function GenerateDialog({ providers, onClose, onStarted }: { providers: ProviderInfo[]; onClose: () => void; onStarted: (id: string) => Promise<void> }) {
  const has = (kind: ProviderInfo["kind"], id: string) => !!providers.find((p) => p.kind === kind && p.id === id)?.available;
  const [q, setQ] = useState({ kind: KINDS[0].id as string, genre: "", idea: "", title: "", episodes: 6, produce: 6, length: 60, aspect: "9:16", writing: has("writing", "claude-code") ? "claude-code" : "codex", sheets: has("image", "codex-image"), frames: false, video: "none", allow_paid: false });
  const a = useAction();
  const set = (patch: Partial<typeof q>) => setQ((x) => ({ ...x, ...patch }));
  const kind = findKind(q.kind);
  const paid = q.video === "seedance-2.5" || q.video === "higgsfield-mcp";
  const mcp = has("video", "higgsfield-mcp");
  const noWriter = !has("writing", "claude-code") && !has("writing", "codex");
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-label="Generate a series">
      <form className="dialog generate" onSubmit={(e) => { e.preventDefault(); a.run("Starting", async () => onStarted((await api.autopilot({ ...q, genre: findGenre(q.genre)?.name ?? "" })).id)); }}>
        <h3>Generate a series</h3>
        <p className="muted">Describe the story. The app writes the characters, episodes, scenes, script, shots, storyboard and prompts, then makes the video.</p>
        <label>What are you making?
          <select value={q.kind} onChange={(e) => { const k = findKind(e.target.value); const count = k.id === "drama" ? 6 : k.count; set({ kind: k.id, episodes: count, produce: count, length: k.length, aspect: k.aspect }); }}>
            {KINDS.map((k) => <option key={k.id} value={k.id}>{k.label}</option>)}
          </select>
        </label>
        <GenrePick value={q.genre} idea={q.idea} onGenre={(genre) => set({ genre })} onScenario={(idea) => set({ idea })} />
        <textarea autoFocus rows={4} value={q.idea} aria-label="Your storyline" placeholder="Your rough storyline, e.g. A hawker's daughter comes home to save her father's stall and finds out who has been paying his rent for ten years." onChange={(e) => set({ idea: e.target.value })} />
        <div className="gen-grid">
          <label>{kind.unit === "episode" ? "Episodes" : "Videos"} <input type="number" min={1} max={100} value={q.episodes} onChange={(e) => { const v = Number(e.target.value); set({ episodes: v, produce: v }); }} /></label>
          <label>Write in full now <input type="number" min={1} max={q.episodes} value={q.produce} onChange={(e) => set({ produce: Number(e.target.value) })} /></label>
          <label>Seconds each <input type="number" min={kind.range[0]} max={kind.range[1]} value={q.length} onChange={(e) => set({ length: Number(e.target.value) })} /></label>
          <label>Writer
            <select value={q.writing} onChange={(e) => set({ writing: e.target.value })}>
              <option value="claude-code" disabled={!has("writing", "claude-code")}>Claude Code</option>
              <option value="codex" disabled={!has("writing", "codex")}>Codex</option>
            </select>
          </label>
          <label className="wide">Shape <ShapeSelect value={q.aspect} onChange={(aspect) => set({ aspect })} /></label>
          <label className="wide">Title (optional) <input value={q.title} placeholder="The writer names it" onChange={(e) => set({ title: e.target.value })} /></label>
          <label className="wide">Video
            <select value={q.video} onChange={(e) => set({ video: e.target.value })}>
              <option value="none">No video yet, write everything first</option>
              <option value="higgsfield-mcp">Higgsfield MCP{mcp ? "" : " (sign in needed)"}</option>
              <option value="seedance-2.5" disabled={!has("video", "seedance-2.5")}>Higgsfield CLI</option>
              <option value="paste">I'll film the prompts myself in Meta Muse, Higgsfield or ChatGPT</option>
              <option value="mock">Placeholder clips (free, for a timing check)</option>
            </select>
          </label>
        </div>
        <label className="tick"><input type="checkbox" checked={q.sheets} disabled={!has("image", "codex-image")} onChange={(e) => set({ sheets: e.target.checked })} /> Draw the character sheets and places with Codex</label>
        <label className="tick"><input type="checkbox" checked={q.frames} disabled={!has("image", "codex-image")} onChange={(e) => set({ frames: e.target.checked })} /> Draw every storyboard frame with Codex (about a minute per shot)</label>
        {q.video === "higgsfield-mcp" && !mcp && <p className="callout small">Higgsfield MCP needs a one-time sign-in. <button type="button" className="linkish" disabled={!!a.busy} onClick={() => a.run("Finish signing in to Higgsfield in your browser", async () => (await api.higgsfieldLogin(), "Higgsfield is connected."))}>Sign in now</button></p>}
        {paid && <label className="tick"><input type="checkbox" checked={q.allow_paid} onChange={(e) => set({ allow_paid: e.target.checked })} /> Allow Higgsfield credits. You see the total and confirm before anything is filmed.</label>}
        {noWriter && <p className="err">Install Claude Code or Codex first.</p>}
        <Status a={a} />
        <div className="actions end">
          <button type="button" className="btn" onClick={onClose}>Cancel</button>
          <button className="btn cta" disabled={!!a.busy || noWriter || q.idea.trim().length < 10 || (paid && !q.allow_paid)}>Generate</button>
        </div>
      </form>
    </div>
  );
}

/** Progress of the run for the open series, with Stop, Continue and the video cost confirmation. */
export function AutopilotBar({ seriesId, onProgress }: { seriesId: string; onProgress: () => void }) {
  const [run, setRun] = useState<AutopilotRun | null>(null);
  const [hidden, setHidden] = useState(false);
  const [count, setCount] = useState(1);
  const a = useAction();
  const seen = useRef("");
  const latest = useRef(onProgress);
  latest.current = onProgress;
  const take = (r: AutopilotRun | null) => {
    setRun(r);
    const key = r ? `${r.done}|${r.status}` : "none"; // most series have no run: that is not a change
    if (seen.current && key !== seen.current) latest.current();
    seen.current = key;
  };
  useEffect(() => {
    seen.current = "";
    setRun(null);
    setHidden(false);
    let off = false;
    let timer = 0;
    const poll = async () => {
      const r = await api.autopilotStatus(seriesId).catch(() => null);
      if (off) return;
      if (r) take(r.run);
      timer = window.setTimeout(poll, r?.run?.status === "running" ? 2000 : 6000);
    };
    poll();
    return () => {
      off = true;
      clearTimeout(timer);
    };
  }, [seriesId]);
  const quote = run?.quote;
  useEffect(() => {
    if (!quote) return;
    // Start from what the cap and the balance allow.
    const limit = Math.min(quote.cap, quote.balance ?? quote.cap);
    let sum = 0;
    let k = 0;
    while (k < quote.shots.length && sum + quote.shots[k].credits <= limit) sum += quote.shots[k++].credits;
    setCount(Math.max(1, k));
  }, [quote?.shots.length, quote?.cap, quote?.balance]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!run || (hidden && run.status !== "running" && run.status !== "confirm")) return null;
  const act = (what: "stop" | "resume" | "film", data?: unknown) => a.run("", async () => take((await api.autopilotDo(seriesId, what, data)).run));
  const total = quote?.shots.slice(0, count).reduce((t, s) => t + s.credits, 0) ?? 0;
  const over = quote ? (total > quote.cap ? `Over your cap of ${quote.cap} credits per run (change it under the gear icon).` : quote.balance !== null && total > quote.balance ? `You have ${quote.balance} credits.` : "") : "";
  return (
    <section className={`autopilot ${run.status}`} aria-live="polite">
      <div className="auto-line">
        <b>{run.status === "running" ? "Generating" : run.status === "confirm" ? "Ready to film" : run.status === "done" ? "Finished" : run.status === "failed" ? "Needs attention" : "Paused"}</b>
        <span>{run.stage}</span>
        <span className="spacer" />
        <span className="muted">{run.done} of {run.total}</span>
        {run.status === "running" && <button className="btn" onClick={() => act("stop")}>Stop</button>}
        {(run.status === "stopped" || run.status === "failed") && <button className="btn primary" onClick={() => act("resume")}>Continue</button>}
        {run.status !== "running" && run.status !== "confirm" && <button className="btn ghost" onClick={() => setHidden(true)}>Hide</button>}
      </div>
      <progress max={run.total} value={run.done} />
      {quote && (
        <div className="auto-line">
          <label>Film the first <input type="number" min={1} max={quote.shots.length} value={count} onChange={(e) => setCount(Math.max(1, Math.min(quote.shots.length, Number(e.target.value) || 1)))} /> of {quote.shots.length} shots</label>
          <b>{total} credits</b>
          {quote.balance !== null && <span className="muted">Balance {quote.balance}</span>}
          {over && <span className="err">{over}</span>}
          <span className="spacer" />
          <button className="btn" onClick={() => act("stop")}>Not now</button>
          <button className="btn cta" disabled={!!over || !!a.busy} onClick={() => act("film", { count, credits: total })}>Spend {total} credits and film</button>
        </div>
      )}
      {run.notes.length > 0 && <details><summary className="muted">{run.notes.length} note{run.notes.length === 1 ? "" : "s"}</summary><ul>{run.notes.map((x, i) => <li key={i}>{x}</li>)}</ul></details>}
      <Status a={a} />
    </section>
  );
}
