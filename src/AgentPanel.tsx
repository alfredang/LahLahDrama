// The AI assistant on the far left, as in LahLah Video: a chat with Claude Code or Codex that edits
// the open series. It folds to a rail.
import { useEffect, useRef, useState } from "react";
import { api } from "./api";
import { Icon } from "./icons";

type Agent = "claude" | "codex";
interface Msg {
  from: "you" | "ai" | "tool" | "error";
  text: string;
}

export function AgentPanel({ seriesId, episode, tools, onChanged }: { seriesId: string; episode: number; tools: { claude: string | null; codex: string | null }; onChanged: () => void }) {
  const [open, setOpen] = useState(localStorage.getItem("agent-open") !== "no");
  const [agent, setAgent] = useState<Agent>((localStorage.getItem("agent") as Agent) || "claude");
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [canUndo, setCanUndo] = useState(false);
  const session = useRef<Partial<Record<Agent, string>>>({});
  const stop = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement>(null);

  useEffect(() => localStorage.setItem("agent-open", open ? "yes" : "no"), [open]);
  useEffect(() => localStorage.setItem("agent", agent), [agent]);
  useEffect(() => {
    stop.current?.abort();
    session.current = {};
    setMsgs([]);
    setCanUndo(false);
  }, [seriesId]);
  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" }); // no return: Chrome gives back a promise here
  }, [msgs, busy]);

  const add = (m: Msg) => setMsgs((x) => [...x, m]);
  const send = async (message: string) => {
    if (!message.trim() || busy) return;
    setText("");
    add({ from: "you", text: message });
    setBusy(true);
    stop.current = new AbortController();
    try {
      const res = await fetch(`/api/series/${seriesId}/agent`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ agent, message, episode, session: session.current[agent] }), signal: stop.current.signal });
      if (!res.ok || !res.body) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error ?? `The server answered ${res.status}.`);
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buffer = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        const lines = (buffer + value).split("\n");
        buffer = lines.pop() ?? "";
        for (const l of lines.filter(Boolean)) {
          const o = JSON.parse(l) as { type: string; text?: string; id?: string };
          if (o.type === "session") session.current[agent] = o.id;
          else if (o.type === "text") add({ from: "ai", text: o.text! });
          else if (o.type === "tool") add({ from: "tool", text: o.text! });
          else if (o.type === "error") add({ from: "error", text: o.text! });
        }
      }
    } catch (e) {
      add({ from: "error", text: stop.current.signal.aborted ? "Stopped." : e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
      setCanUndo(true);
      onChanged();
    }
  };

  if (!open)
    return (
      <button className="panel agent-rail" onClick={() => setOpen(true)} title="Open the AI assistant">
        <Icon name="spark" />
        <span>AI assistant</span>
      </button>
    );
  const missing = !tools[agent];
  const name = agent === "claude" ? "Claude Code" : "Codex";
  return (
    <aside className="panel agent">
      <div className="panel-head">
        <span className="with-icon"><Icon name="spark" /> AI assistant</span>
        <button className="mini" onClick={() => setOpen(false)} aria-label="Collapse the assistant"><Icon name="collapse" /></button>
      </div>
      <div className="agent-pick">
        <div className="seg" role="tablist">
          {(["claude", "codex"] as Agent[]).map((x) => (
            <button key={x} className={agent === x ? "on" : ""} onClick={() => setAgent(x)} disabled={busy}>{x === "claude" ? "Claude Code" : "Codex"}</button>
          ))}
        </div>
        {canUndo && !busy && (
          <button className="linkish" onClick={() => api.undoAgent(seriesId).then(() => (add({ from: "tool", text: "Undid the last request." }), setCanUndo(false), onChanged())).catch((e: Error) => add({ from: "error", text: e.message }))}>Undo</button>
        )}
      </div>
      <div className="chat" aria-live="polite">
        {!msgs.length && (
          <div className="empty-hint">
            <p>Ask {name} to change the series.</p>
            {[`Tighten the script of episode ${episode}`, `Make the cliffhanger of episode ${episode} stronger`, "Give the opponent a sharper flaw"].map((s) => (
              <button key={s} className="btn wide" disabled={missing} onClick={() => send(s)}>{s}</button>
            ))}
          </div>
        )}
        {msgs.map((m, i) => <p key={i} className={`msg ${m.from}`}>{m.text}</p>)}
        {busy && <p className="msg tool">{name} is working…</p>}
        <div ref={end} />
      </div>
      {missing && <p className="hint pad">{name} is not installed on this computer.</p>}
      <form className="composer" onSubmit={(e) => (e.preventDefault(), send(text))}>
        <textarea rows={3} value={text} placeholder={`Ask ${name}…`} aria-label={`Ask ${name}`} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(text); } }} />
        {busy ? <button type="button" className="btn" onClick={() => stop.current?.abort()}>Stop</button> : <button className="btn primary" disabled={!text.trim() || missing}>Send</button>}
      </form>
    </aside>
  );
}
