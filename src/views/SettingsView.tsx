// Providers per step, the paid-generation switch and the per-run caps. No key is ever shown or stored here.
import { useEffect, useState } from "react";
import type { ProviderInfo, Series, Settings, StepProviders } from "../../shared/types";
import { api, type AppState, type SeriesView } from "../api";
import { Status, useAction } from "../ui";
import { THEME_NAMES, type ThemeControl } from "../theme";
import { UpdatesCard } from "../updates";

const STEPS: [keyof StepProviders, ProviderInfo["kind"], string, string][] = [
  ["writing", "writing", "Writing", "Episode plan, outline, script and shots"],
  ["image", "image", "Images", "Characters and places"],
  ["video", "video", "Video", "Every shot you film with AI"],
  ["voice", "voice", "Voice", "Voice-over and dialogue lines"],
];
const STATUS_LABEL = { verified: "tested here", unverified: "built, not tried yet", stub: "not built yet" } as const;

export function SettingsView({ theme, state, view, onSaved, onState }: { theme: ThemeControl; state: AppState; view: SeriesView; onSaved: (v: SeriesView) => void; onState: () => void }) {
  const [p, setP] = useState<StepProviders>(view.series.providers);
  const [s, setS] = useState<Settings>(state.settings);
  const a = useAction();
  useEffect(() => setP(view.series.providers), [view.series.providers]);
  useEffect(() => setS(state.settings), [state.settings]);
  const series: Series = view.series;
  const paidChosen = STEPS.some(([k, kind]) => state.providers.find((x) => x.kind === kind && x.id === p[k])?.paid);

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h2>AI tools and spending</h2>
          <p className="muted">Choose the tool for each step of “{series.title}”. The practice tools are free: they fill every step with sample text and placeholder pictures.</p>
        </div>
        <div className="actions">
          <button
            className="primary"
            disabled={!!a.busy}
            onClick={() =>
              a.run("Saving", async () => {
                const { theme: _, ...limits } = s; // the theme saves itself when you pick it
                await api.saveSettings(limits);
                onSaved(await api.saveSeries({ ...series, providers: p }));
                onState();
                return "Saved.";
              })
            }
          >
            Save settings
          </button>
          <button className="ghost" disabled={!!a.busy} onClick={() => a.run("Finish signing in to Higgsfield in your browser", async () => (await api.higgsfieldLogin(), onState(), "Higgsfield MCP is connected."))}>
            Connect Higgsfield MCP
          </button>
        </div>
      </header>
      <Status a={a} />

      <section className="card">
        <h3>Theme</h3>
        <div className="seg" role="group" aria-label="Theme" style={{ justifySelf: "start" }}>
          {(["light", "dark", "system"] as const).map((t) => (
            <button key={t} className={theme.theme === t ? "on" : ""} aria-pressed={theme.theme === t} onClick={() => theme.set(t)}>{THEME_NAMES[t]}</button>
          ))}
        </div>
        <p className="hint">System follows this computer. Your choice is saved straight away.</p>
      </section>

      <section className="card">
        <h3>Who does each step</h3>
        <div className="providers">
          {STEPS.map(([k, kind, label, what]) => {
            const list = state.providers.filter((x) => x.kind === kind);
            const cur = list.find((x) => x.id === p[k]);
            return (
              <div className="provider" key={k}>
                <label>
                  <span className="label">{label}</span>
                  <span className="hint">{what}</span>
                  <select value={p[k]} onChange={(e) => setP({ ...p, [k]: e.target.value })}>
                    {list.map((x) => (
                      <option key={x.id} value={x.id} disabled={!x.available}>
                        {x.label}
                        {x.available ? "" : " (not available on this computer)"}
                      </option>
                    ))}
                  </select>
                </label>
                {cur && (
                  <p className="hint">
                    <span className={`pill ${cur.status === "verified" ? "ok" : cur.status === "stub" ? "bad" : ""}`}>{STATUS_LABEL[cur.status]}</span> {cur.paid ? "Costs credits or usage. " : "Free. "}
                    {cur.note}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="card">
        <h3>Spending limits</h3>
        <label className="check">
          <input type="checkbox" checked={s.allow_paid} onChange={(e) => setS({ ...s, allow_paid: e.target.checked })} />
          <span>
            <b>Allow paid tools.</b> Off by default. While it is off, nothing can cost credits. When it is on, you still see the cost and confirm each time.
          </span>
        </label>
        {paidChosen && !s.allow_paid && <p className="callout small">You chose a paid tool, but paid tools are off. Filming stops at the cost check until you switch them on.</p>}
        <div className="form two tight" style={{ maxWidth: "34rem" }}>
          <label className="field">
            <span className="label">Most items in one go</span>
            <input type="number" min={1} max={100} value={s.max_jobs_per_run} onChange={(e) => setS({ ...s, max_jobs_per_run: Number(e.target.value) })} />
          </label>
          <label className="field">
            <span className="label">Most credits in one go</span>
            <input type="number" min={0} value={s.max_credits_per_run} onChange={(e) => setS({ ...s, max_credits_per_run: Number(e.target.value) })} />
          </label>
        </div>
        <p className="muted">Writing with Claude Code, Codex or an API key uses your own plan or key. Each writing step is one request.</p>
      </section>

      <UpdatesCard />

      <section className="card">
        <h3>What this computer has</h3>
        <ul className="tools">
          <li><b>Claude Code</b> {state.tools.claude ?? "not found"}</li>
          <li><b>Codex CLI</b> {state.tools.codex ?? "not found"}</li>
          <li><b>Higgsfield CLI</b> {state.tools.higgsfield ?? "not found"}</li>
          <li><b>ffmpeg</b> {state.tools.ffmpeg ? "found: practice clips and the preview video are real MP4 files" : "not found: practice clips are still pictures and there is no preview video"}</li>
          <li><b>API keys</b> read from your environment or from the .env file beside package.json. LahLah Drama never writes a key into a series folder, a log or this page.</li>
          <li><b>Series folder</b> <code>{state.home}</code></li>
        </ul>
      </section>
    </div>
  );
}
