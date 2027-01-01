// Small shared pieces: an editable table, a rule-check list, form fields, and the busy/error wrapper.
import { useRef, useState, type ReactNode } from "react";
import { FILM_TOOLS, type FilmTool } from "../shared/tools";
import { copyText } from "./clipboard";
import { SHAPES, shapeOf } from "../shared/frame";
import type { CheckResult } from "../shared/types";
import { plain, plainName } from "../shared/plain";

export interface Col<T> {
  key: keyof T & string;
  label: string;
  width?: string;
  type?: "text" | "number" | "select" | "area";
  options?: string[];
  words?: Record<string, string>; // what each option is called on screen
  readOnly?: boolean;
}

export function Grid<T extends object>({ cols, rows, onChange, blank, numbered, compact, wide }: { cols: Col<T>[]; rows: T[]; onChange: (rows: T[]) => void; blank?: () => T; numbered?: boolean; compact?: boolean; wide?: boolean }) {
  const set = (i: number, key: string, v: string | number) => onChange(rows.map((r, j) => (j === i ? { ...r, [key]: v } : r)));
  return (
    <div className="grid-wrap">
      <table className={`grid${compact ? " compact" : wide ? " wide" : ""}`}>
        <thead>
          <tr>
            {numbered && <th style={{ width: "2.2rem" }}>#</th>}
            {cols.map((c) => (
              <th key={c.key} style={{ width: c.width }}>
                {c.label}
              </th>
            ))}
            {blank && <th style={{ width: "2rem" }} aria-label="Remove" />}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i}>
              {numbered && <td className="num">{i + 1}</td>}
              {cols.map((c) => {
                const v = (r as Record<string, unknown>)[c.key];
                const label = `${c.label}, row ${i + 1}`;
                return (
                  <td key={c.key}>
                    {c.readOnly ? (
                      <span className="ro">{String(v ?? "")}</span>
                    ) : c.type === "select" ? (
                      <select aria-label={label} value={String(v ?? "")} onChange={(e) => set(i, c.key, e.target.value)}>
                        {(c.options ?? []).map((o) => (
                          <option key={o} value={o}>
                            {c.words?.[o] ?? o}
                          </option>
                        ))}
                      </select>
                    ) : c.type === "number" ? (
                      <input aria-label={label} type="number" value={Number.isFinite(v as number) ? (v as number) : ""} onChange={(e) => set(i, c.key, e.target.value === "" ? 0 : Number(e.target.value))} />
                    ) : (
                      <textarea aria-label={label} rows={c.type === "area" ? 3 : 1} value={String(v ?? "")} onChange={(e) => set(i, c.key, e.target.value)} onInput={(e) => autosize(e.currentTarget)} ref={(el) => { if (el) autosize(el); }} />
                    )}
                  </td>
                );
              })}
              {blank && (
                <td>
                  <button className="icon" title="Remove this row" aria-label={`Remove row ${i + 1}`} onClick={() => onChange(rows.filter((_, j) => j !== i))}>
                    ×
                  </button>
                </td>
              )}
            </tr>
          ))}
          {!rows.length && (
            <tr>
              <td className="empty" colSpan={cols.length + (numbered ? 1 : 0) + (blank ? 1 : 0)}>
                No rows yet.
              </td>
            </tr>
          )}
        </tbody>
      </table>
      {blank && (
        <button className="ghost small" onClick={() => onChange([...rows, blank()])}>
          + Add a row
        </button>
      )}
    </div>
  );
}
function autosize(el: HTMLTextAreaElement) {
  el.style.height = "auto";
  el.style.height = `${el.scrollHeight}px`;
}

export function Checks({ results }: { results: CheckResult[] }) {
  if (!results.length) return null;
  return (
    <div className="checks">
      {results.map((r) => (
        <details key={r.name} className={r.ok ? "ok" : "bad"} open={!r.ok}>
          <summary>
            <span className={`pill ${r.ok ? "ok" : "bad"}`}>{r.ok ? "PASS" : "FIX"}</span>
            <b>{plainName(r.name)}</b>
            <span className="muted">{plain(r.summary)}</span>
          </summary>
          <ul>
            {r.checks.map((c) => (
              <li key={c.rule} className={c.ok ? "ok" : c.level === "advice" ? "advice" : "bad"}>
                <span className="mark">{c.ok ? "PASS" : c.level === "advice" ? "TIP" : "FAIL"}</span>
                <span>
                  {plain(c.rule)}
                  {c.detail && !c.ok ? <em> ({plain(c.detail)})</em> : null}
                </span>
              </li>
            ))}
          </ul>
        </details>
      ))}
    </div>
  );
}

export function Field({ label, hint, children, wide }: { label: string; hint?: string; children: ReactNode; wide?: boolean }) {
  return (
    <label className={`field${wide ? " wide" : ""}`}>
      <span className="label">{label}</span>
      {children}
      {hint && <span className="hint">{hint}</span>}
    </label>
  );
}
export const Text = ({ value, onChange, rows, placeholder }: { value: string; onChange: (v: string) => void; rows?: number; placeholder?: string }) =>
  rows ? <textarea rows={rows} value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} /> : <input value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />;

/** The shape of the picture. Vertical is first and the default. */
export const ShapeSelect = ({ value, onChange }: { value: string; onChange: (v: string) => void }) => (
  <select value={shapeOf(value).id} onChange={(e) => onChange(e.target.value)}>
    {SHAPES.map((s) => <option key={s.id} value={s.id}>{s.label}</option>)}
  </select>
);

/** Copies at once and says so on the button itself. */
export function CopyButton({ text, label, primary, disabled }: { text: string; label: string; primary?: boolean; disabled?: boolean }) {
  const [done, setDone] = useState(false);
  const click = () => {
    copyText(text);
    setDone(true);
    window.setTimeout(() => setDone(false), 1600);
  };
  return <button className={primary ? "primary" : "ghost small"} disabled={disabled} onClick={click}>{done ? "Copied" : label}</button>;
}
/** Pick a picture made anywhere and hand it over. */
export const AddPicture = ({ busy, small, onPick }: { busy: boolean; small?: boolean; onPick: (f: File) => void }) => (
  <label className={`ghost${small ? " small" : ""} button${busy ? " off" : ""}`}>
    Add a picture
    <input type="file" accept="image/png,image/jpeg,image/webp" hidden disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) onPick(f); e.target.value = ""; }} />
  </label>
);
/** Where to film by hand. `chips` shows every site as a button; without it, a menu that fits a toolbar. */
export const ToolPick = ({ value, onChange, chips }: { value: FilmTool; onChange: (t: FilmTool) => void; chips?: boolean }) =>
  chips ? (
    <div className="tool-chips" role="group" aria-label="Where to film">
      {FILM_TOOLS.map((t) => <button key={t.id} className={t.id === value ? "on" : ""} aria-pressed={t.id === value} title={t.best} onClick={() => onChange(t.id)}>{t.name}</button>)}
    </div>
  ) : (
    <select aria-label="Where to film" style={{ width: "auto" }} value={value} onChange={(e) => onChange(e.target.value as FilmTool)}>
      {FILM_TOOLS.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
    </select>
  );
/** Name the file, not the whole path: the folder is always Downloads. */
export const savedAs = (file: string) => `Saved in your Downloads folder: ${file.split(/[\\/]/).pop()}.`;

/** Run an async action with a busy flag and a visible error. */
export function useAction() {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [note, setNote] = useState("");
  const run = async (label: string, fn: () => Promise<string | void>) => {
    setBusy(label);
    setError("");
    setNote("");
    try {
      const msg = await fn();
      if (msg) setNote(msg);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy("");
    }
  };
  return { busy, error, note, run, setError, setNote };
}
export function Status({ a }: { a: ReturnType<typeof useAction> }) {
  return (
    <div className="status" aria-live="polite">
      {a.busy && <span className="busy">{a.busy}…</span>}
      {a.error && <span className="err" role="alert">{a.error}</span>}
      {a.note && !a.error && <span className="note">{a.note}</span>}
    </div>
  );
}

/** Pick a file from disk and hand its text to the caller. */
export function FilePick({ label, accept, onText }: { label: string; accept: string; onText: (text: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  return (
    <>
      <button className="ghost small" onClick={() => ref.current?.click()}>
        {label}
      </button>
      <input
        ref={ref}
        type="file"
        accept={accept}
        hidden
        onChange={async (e) => {
          const f = e.target.files?.[0];
          if (f) onText(await f.text());
          e.target.value = "";
        }}
      />
    </>
  );
}

export function Media({ src, label }: { src: string; label: string }) {
  if (/\.(mp4|webm|mov)(\?|$)/i.test(src)) return <video className="media" src={src} controls muted playsInline preload="metadata" aria-label={label} />;
  if (/\.(wav|mp3|m4a)(\?|$)/i.test(src)) return <audio src={src} controls preload="none" aria-label={label} />;
  return <img className="media" src={src} alt={label} loading="lazy" />;
}

const NAMES: Record<string, string> = { mock: "Practice (no AI)", "claude-code": "Claude Code", codex: "Codex", "codex-image": "Codex", higgsfield: "Higgsfield", "higgsfield-mcp": "Higgsfield MCP", "higgsfield-voice": "Higgsfield", "seedance-2.5": "Higgsfield (Seedance 2.5)", "seedance-ark": "Seedance direct", "kling-api": "Kling AI", "heygen-api": "HeyGen", "openart-api": "OpenArt", "runway-api": "Runway", "luma-api": "Luma", "minimax-api": "Hailuo (MiniMax)", "gemini-api": "Gemini Omni", "fal-api": "fal.ai", "vidu-api": "Vidu", "pixverse-api": "PixVerse", "anthropic-api": "Claude API", "openai-api": "OpenAI API" };
/** The short name of a provider, as shown on buttons and menus. */
export const writerName = (id: string) => NAMES[id] ?? id;
