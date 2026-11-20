import { useCallback, useEffect, useState } from "react";
import { api, type AppState, type SeriesView } from "./api";
import { Status, useAction } from "./ui";
import { BibleView } from "./views/BibleView";
import { EpisodeView } from "./views/EpisodeView";
import { SeasonView } from "./views/SeasonView";
import { SettingsView } from "./views/SettingsView";

type Tab = "season" | "bible" | "episode" | "settings";
const readHash = () => {
  const q = new URLSearchParams(window.location.hash.slice(1));
  return { id: q.get("s") ?? "", tab: (q.get("t") as Tab) || "season", ep: Number(q.get("ep")) || 1 };
};

export function App() {
  const [state, setState] = useState<AppState | null>(null);
  const [view, setView] = useState<SeriesView | null>(null);
  const [nav, setNav] = useState(readHash());
  const [creating, setCreating] = useState(false);
  const [draft, setDraft] = useState({ title: "", episodes: 12, length: 60 });
  const a = useAction();

  const go = useCallback((patch: Partial<ReturnType<typeof readHash>>) => {
    const next = { ...readHash(), ...patch };
    window.location.hash = `s=${next.id}&t=${next.tab}&ep=${next.ep}`;
  }, []);
  const loadState = useCallback(() => a.run("", async () => setState(await api.state())), []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const on = () => setNav(readHash());
    window.addEventListener("hashchange", on);
    loadState();
    return () => window.removeEventListener("hashchange", on);
  }, [loadState]);
  useEffect(() => {
    if (state && !nav.id && state.series.length) go({ id: (state.series.find((s) => s.id === state.sample) ?? state.series[0]).id });
  }, [state, nav.id, go]);
  useEffect(() => {
    if (!nav.id) return setView(null);
    a.run("Opening the series", async () => setView(await api.series(nav.id)));
  }, [nav.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const saved = (v: SeriesView) => {
    setView(v);
    loadState();
  };
  const eps = view?.season.episodes ?? [];

  return (
    <div className="app">
      <aside className="side">
        <div className="brand">
          <span className="logo" aria-hidden="true" />
          <div>
            <h1>Lahlah Drama</h1>
            <p>Long vertical series, one episode at a time</p>
          </div>
        </div>
        <nav aria-label="Series">
          <h2>Your series</h2>
          {state?.series.map((s) => (
            <button key={s.id} className={`series${s.id === nav.id ? " on" : ""}`} onClick={() => go({ id: s.id, tab: "season", ep: 1 })}>
              <b>{s.title}</b>
              <span>{s.episodes} episodes</span>
            </button>
          ))}
          {creating ? (
            <form
              className="new"
              onSubmit={(e) => {
                e.preventDefault();
                a.run("Creating", async () => {
                  const r = await api.newSeries(draft.title, draft.episodes, draft.length);
                  await loadState();
                  setCreating(false);
                  setDraft({ title: "", episodes: 12, length: 60 });
                  go({ id: r.id, tab: "bible", ep: 1 });
                });
              }}
            >
              <input autoFocus placeholder="Series title" aria-label="Series title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
              <label>
                Episodes
                <input type="number" min={5} max={100} value={draft.episodes} onChange={(e) => setDraft({ ...draft, episodes: Number(e.target.value) })} />
              </label>
              <label>
                Seconds each
                <input type="number" min={45} max={180} value={draft.length} onChange={(e) => setDraft({ ...draft, length: Number(e.target.value) })} />
              </label>
              <div className="actions">
                <button type="button" className="ghost small" onClick={() => setCreating(false)}>Cancel</button>
                <button className="primary small" disabled={!draft.title.trim()}>Create</button>
              </div>
            </form>
          ) : (
            <button className="ghost small" onClick={() => setCreating(true)}>+ New series</button>
          )}
        </nav>
        {view && (
          <nav aria-label="Episodes" className="eps">
            <h2>Episodes</h2>
            <div className="ep-list">
              {eps.map((e) => (
                <button key={e.n} className={`ep ${e.status}${nav.tab === "episode" && nav.ep === e.n ? " on" : ""}`} onClick={() => go({ tab: "episode", ep: e.n })} title={`${e.title} (${e.status})`}>
                  {e.n}
                </button>
              ))}
              {!eps.length && <p className="muted">Plan the season to add episodes.</p>}
            </div>
            <p className="legend"><i className="ep planned" />planned <i className="ep scripted" />scripted <i className="ep generated" />generated <i className="ep cut" />cut</p>
          </nav>
        )}
        <footer>
          <p>Companion tool for the course Create Micro Drama with AI. Tertiary Infotech Academy.</p>
          <p>AI-generated fiction. Fictional people and brands only. Label it as AI when you publish.</p>
          <p className="powered-by">Powered by <a href="https://www.tertiaryinfotech.com/" target="_blank" rel="noopener">Tertiary Infotech Academy Pte Ltd</a></p>
        </footer>
      </aside>

      <main>
        {view && state ? (
          <>
            <div className="tabs" role="tablist">
              {(["season", "bible", "episode", "settings"] as Tab[]).map((t) => (
                <button key={t} role="tab" aria-selected={nav.tab === t} className={nav.tab === t ? "on" : ""} onClick={() => go({ tab: t })}>
                  {t === "season" ? "Season planner" : t === "bible" ? "Series bible" : t === "episode" ? `Episode ${nav.ep}` : "Providers and safeguards"}
                </button>
              ))}
              <span className="where">{view.series.title}</span>
            </div>
            {nav.tab === "season" && <SeasonView view={view} onSaved={saved} onOpen={(n) => go({ tab: "episode", ep: n })} />}
            {nav.tab === "bible" && <BibleView view={view} onSaved={saved} />}
            {nav.tab === "episode" && <EpisodeView key={`${view.series.id}-${nav.ep}`} series={view.series} n={nav.ep} onSeriesChanged={() => api.series(view.series.id).then(saved)} />}
            {nav.tab === "settings" && <SettingsView state={state} view={view} onSaved={saved} onState={loadState} />}
          </>
        ) : (
          <div className="view">
            <h2>Lahlah Drama</h2>
            <Status a={a} />
            {state && !state.series.length && <p>No series yet. Create one on the left.</p>}
          </div>
        )}
      </main>
    </div>
  );
}
