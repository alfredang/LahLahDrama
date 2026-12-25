// The shell, laid out like LahLah Video: top bar, AI assistant on the far left, the studio tabs,
// the workspace, and the episode's shots along the bottom.
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { framingWord } from "../shared/plain";
import type { Episode } from "../shared/types";
import { AutopilotBar, GenerateDialog } from "./Autopilot";
import { editing } from "./clipboard";
import { AgentPanel } from "./AgentPanel";
import { api, type AppState, type SeriesView } from "./api";
import { Icon, type IconName } from "./icons";
import { ShapeSelect, Status, useAction, writerName } from "./ui";
import { shapeOf } from "../shared/frame";
import { BibleView } from "./views/BibleView";
import { CharacterSetsView } from "./views/CharacterSetsView";
import { EpisodeView } from "./views/EpisodeView";
import { ExportFlow } from "./views/ExportFlow";
import { SeasonView } from "./views/SeasonView";
import { SettingsView } from "./views/SettingsView";
import { StoryboardView } from "./views/StoryboardView";

const TABS = [
  ["episodes", "Episodes"],
  ["storyboard", "Storyboard"],
  ["characters", "Character Sets"],
  ["scripts", "Scripts"],
  ["shots", "Shots"],
  ["prompts", "Prompts"],
] as const;
type Tab = (typeof TABS)[number][0] | "settings";
type Sub = "season" | "bible" | "export";
const readHash = () => {
  const q = new URLSearchParams(window.location.hash.slice(1));
  return { id: q.get("s") ?? "", tab: (q.get("t") as Tab) || "episodes", ep: Number(q.get("ep")) || 1, sub: (q.get("v") as Sub) || "season" };
};
const EPISODE_STEPS: Partial<Record<Tab, number[]>> = { scripts: [0, 1], shots: [2], prompts: [3, 4] };

export function App() {
  const [state, setState] = useState<AppState | null>(null);
  const [view, setView] = useState<SeriesView | null>(null);
  const [strip, setStrip] = useState<{ id: string; n: number; episode: Episode } | null>(null);
  const [nav, setNav] = useState(readHash());
  const [rev, setRev] = useState(0); // bumped when files changed underneath an open view
  const [creating, setCreating] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [asking, setAsking] = useState<{ text: string; yes: () => void; label?: string } | null>(null); // the app window has no window.confirm
  const [draft, setDraft] = useState({ title: "", episodes: 12, length: 60, aspect: "9:16" });
  const [premise, setPremise] = useState("");
  const [dark, setDark] = useState(() => (localStorage.getItem("theme") ?? (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light")) === "dark");
  const a = useAction();

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.setItem("theme", dark ? "dark" : "light");
  }, [dark]);

  const go = useCallback((patch: Partial<ReturnType<typeof readHash>>) => {
    const now = readHash();
    const next = { ...now, ...patch };
    const leave = () => void (window.location.hash = `s=${next.id}&t=${next.tab}&ep=${next.ep}&v=${next.sub}`);
    // Scripts, Shots and Prompts are one view, so moving between them keeps what was typed.
    const place = (x: typeof now) => [x.id, x.ep, EPISODE_STEPS[x.tab] ? "steps" : x.tab, x.tab === "episodes" ? x.sub : ""].join("|");
    if (!editing.dirty || place(now) === place(next)) return leave();
    setAsking({ text: "You have changes that are not saved. Leave this page without saving them?", yes: leave, label: "Leave without saving" });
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
  const loadStrip = useCallback(() => {
    const at = readHash();
    const still = () => readHash().id === at.id && readHash().ep === at.ep;
    if (at.id) api.episode(at.id, at.ep).then((x) => still() && setStrip({ id: at.id, n: at.ep, episode: x.episode })).catch(() => still() && setStrip(null));
  }, []);
  useEffect(loadStrip, [nav.id, nav.ep, nav.tab, rev, loadStrip]);

  const saved = (v: SeriesView) => {
    setView(v);
    loadState();
    loadStrip();
  };
  const changed = () => {
    if (!nav.id) return;
    a.run("", async () => saved(await api.series(nav.id)));
  };

  // Files changed underneath: refresh the open view, unless it holds unsaved edits.
  const refresh = () => {
    if (editing.dirty) return loadStrip();
    changed();
    setRev((r) => r + 1);
  };

  if (!view || !state)
    return (
      <div className="splash">
        <span className="mark big" />
        <h1>LahLah Drama</h1>
        <Status a={a} />
      </div>
    );

  const series = view.series;
  const id = series.id;
  const episode = strip?.id === id && strip.n === nav.ep ? strip.episode : null; // never another series' shots
  const writers = state.providers.filter((p) => p.kind === "writing");
  const images = state.providers.filter((p) => p.kind === "image");
  const writerLabel = series.providers.writing === "mock" ? "the practice writer" : writerName(series.providers.writing);
  const setProvider = (kind: "writing" | "image", value: string) => a.run("", async () => saved(await api.saveSeries({ ...series, providers: { ...series.providers, [kind]: value } })));
  const eps = view.season.episodes;
  const steps = EPISODE_STEPS[nav.tab];
  const episodic = nav.tab === "storyboard" || !!steps || (nav.tab === "episodes" && nav.sub === "export");

  const writeBible = () =>
    a.run(`${writerLabel} is writing the story and characters`, async () => {
      const v = await api.generateBible(id, premise);
      saved(v);
      setRev((r) => r + 1);
      return `Story and characters written by ${v.by}.`;
    });
  const draftEpisode = () => {
    a.run("", async () => {
      const chain = [["beats/generate", "outline"], ["script/generate", "script"], ["shots/generate", "shot list"], ["storyboard/generate", "storyboard"], ["prompts/build", "prompts"], ...(series.providers.writing === "mock" ? [] : [["prompts/polish", "prompt polish"]])];
      try {
        for (let i = 0; i < chain.length; i++) {
          a.setNote(`${writerLabel} is writing the ${chain[i][1]} (${i + 1} of ${chain.length})…`);
          await api.post(id, nav.ep, chain[i][0]);
        }
      } finally {
        saved(await api.series(id));
        setRev((r) => r + 1);
      }
      return `Episode ${nav.ep} drafted: script, shots, storyboard and prompts.`;
    });
  };

  return (
    <div className="shell" style={{ "--shape": shapeOf(series.format.aspect_ratio).id.replace(":", " / ") } as CSSProperties}>
      <header className="topbar">
        <div className="brand">
          <span className="mark" />
          <span className="brand-name">LahLah Drama</span>
        </div>
        <select className="series-pick" aria-label="Series" value={id} onChange={(e) => go({ id: e.target.value, ep: 1 })}>
          {state.series.map((s) => <option key={s.id} value={s.id}>{s.title}</option>)}
        </select>
        <button className="btn primary" onClick={() => setGenerating(true)}><Icon name="spark" /> Generate series</button>
        <button className="btn ghost" onClick={() => setCreating(true)}>Blank series</button>
        <span className="spacer" />
        <label className="pick">Writer
          <select value={series.providers.writing} onChange={(e) => setProvider("writing", e.target.value)}>
            {writers.map((p) => <option key={p.id} value={p.id} disabled={!p.available}>{writerName(p.id)}</option>)}
          </select>
        </label>
        <label className="pick">Images
          <select value={series.providers.image} onChange={(e) => setProvider("image", e.target.value)}>
            {images.map((p) => <option key={p.id} value={p.id} disabled={!p.available}>{writerName(p.id)}</option>)}
          </select>
        </label>
        <button className="btn ghost" onClick={() => setDark(!dark)} aria-label="Light or dark theme"><Icon name="theme" /></button>
        <button className={`btn ghost${nav.tab === "settings" ? " active" : ""}`} onClick={() => go({ tab: "settings" })} aria-label="AI tools and spending"><Icon name="gear" /></button>
        <button className="btn cta" onClick={() => go({ tab: "episodes", sub: "export" })}><Icon name="export" /> Export</button>
      </header>

      <div className="workspace">
        <AgentPanel seriesId={id} episode={nav.ep} tools={state.tools} onChanged={refresh} />

        <nav className="panel studio" aria-label="Studio">
          <div className="studio-tabs" role="tablist">
            {TABS.map(([key, label]) => (
              <button key={key} role="tab" aria-selected={nav.tab === key} className={nav.tab === key ? "on" : ""} onClick={() => go({ tab: key })}>
                <Icon name={key as IconName} size={18} /> {label}
              </button>
            ))}
          </div>
          <div className="panel-head">Episodes <span className="muted">{eps.length}</span></div>
          <div className="ep-list">
            {eps.map((e) => (
              <button key={e.n} className={nav.ep === e.n ? "on" : ""} onClick={() => go({ ep: e.n, ...(nav.tab === "settings" || nav.tab === "characters" || (nav.tab === "episodes" && nav.sub !== "export") ? { tab: "scripts" } : {}) })}>
                <i className={`dot ${e.status}`} title={e.status} />
                <b>{e.n}</b>
                <span>{e.title}</span>
              </button>
            ))}
            {!eps.length && <p className="hint pad">Open Episode plan to add episodes.</p>}
          </div>
        </nav>

        <main className="panel main">
          <AutopilotBar seriesId={id} onProgress={refresh} />
          {nav.tab === "episodes" && (
            <div className="subbar">
              <div className="seg">
                {([["bible", "Story and characters"], ["season", "Episode plan"], ["export", "Make the video"]] as const).map(([k, l]) => (
                  <button key={k} className={nav.sub === k ? "on" : ""} onClick={() => go({ sub: k })}>{l}</button>
                ))}
              </div>
            </div>
          )}
          {episodic && (
            <div className="subbar">
              <span className="muted">{series.title} · Episode {nav.ep}</span>
              <span className="spacer" />
              <button className="btn" disabled={!!a.busy || !eps.some((e) => e.n === nav.ep)} onClick={() => (episode?.shots.length ? setAsking({ text: `Episode ${nav.ep} already has material. Write its scenes, script, shots, storyboard and prompts again? Prompts with generated versions are kept.`, yes: draftEpisode }) : draftEpisode())}><Icon name="spark" /> Draft the whole episode with {writerLabel}</button>
            </div>
          )}
          <Status a={a} />

          {nav.tab === "episodes" && nav.sub === "season" && <SeasonView key={`${id}-${rev}`} view={view} onSaved={saved} onOpen={(n) => go({ tab: "scripts", ep: n })} />}
          {nav.tab === "episodes" && nav.sub === "bible" && (
            <>
              <form className="premise card" onSubmit={(e) => { e.preventDefault(); if (series.characters[0]?.name) setAsking({ text: "Replace the story, characters, places and style with new ones?", yes: writeBible }); else writeBible(); }}>
                <input className="text-field" value={premise} onChange={(e) => setPremise(e.target.value)} placeholder="Your story in a sentence or two, e.g. A night-shift nurse finds her late father's unsent letters…" aria-label="Your story in a sentence or two" />
                <button className="btn primary" disabled={!!a.busy || !premise.trim() || series.providers.writing === "mock"}>Write the story and characters with {writerLabel}</button>
              </form>
              <BibleView key={`${id}-${rev}`} view={view} onSaved={saved} />
            </>
          )}
          {nav.tab === "episodes" && nav.sub === "export" && <ExportFlow key={`flow-${id}`} series={series} n={nav.ep} onChanged={refresh} onGo={(tab) => go({ tab })} />}
          {nav.tab === "episodes" && nav.sub === "export" && <EpisodeView key={`export-${id}-${nav.ep}-${rev}`} series={series} n={nav.ep} steps={[5]} onSeriesChanged={changed} />}
          {nav.tab === "storyboard" && <StoryboardView key={`${id}-${nav.ep}-${rev}`} series={series} n={nav.ep} writerLabel={writerLabel} onChanged={changed} />}
          {nav.tab === "characters" && <CharacterSetsView key={id} series={series} n={nav.ep} writerLabel={writerLabel} onSaved={saved} />}
          {steps && <EpisodeView key={`${id}-${nav.ep}-${rev}`} series={series} n={nav.ep} steps={steps} onSeriesChanged={changed} />}
          {nav.tab === "settings" && <SettingsView state={state} view={view} onSaved={saved} onState={loadState} />}
        </main>
      </div>

      <footer className="panel strip" aria-label={`Shots of episode ${nav.ep}`}>
        <span className="strip-label">EP {nav.ep}</span>
        <div className="clips">
          {episode?.shots.map((s) => {
            const frame = episode.storyboard.find((p) => p.shot === s.shot)?.image;
            return (
              <button key={s.shot} className={`clip ${s.coverage}`} style={{ flexGrow: Math.max(1, s.end_sec - s.start_sec) }} onClick={() => go({ tab: "storyboard" })} title={`Shot ${s.shot}: ${s.action}`}>
                {frame && <img src={api.file(id, frame)} alt="" />}
                <b>{s.shot} · {framingWord(s.framing)}</b>
                <span>{s.end_sec - s.start_sec}s {s.subject}</span>
              </button>
            );
          })}
          {!episode?.shots.length && <p className="hint">No shots yet for this episode.</p>}
        </div>
        <span className="credit">AI-generated fiction. Label it as AI when you publish. Powered by Tertiary Infotech Academy Pte Ltd</span>
      </footer>

      {generating && <GenerateDialog providers={state.providers} onClose={() => setGenerating(false)} onStarted={async (newId) => { await loadState(); setGenerating(false); go({ id: newId, tab: "episodes", sub: "season", ep: 1 }); }} />}
      {asking && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="Confirm">
          <div className="dialog">
            <p>{asking.text}</p>
            <div className="actions end">
              <button className="btn" onClick={() => setAsking(null)}>Cancel</button>
              <button className="btn primary" autoFocus onClick={() => { asking.yes(); setAsking(null); }}>{asking.label ?? "Write again"}</button>
            </div>
          </div>
        </div>
      )}
      {creating && (
        <div className="overlay" role="dialog" aria-modal="true" aria-label="New series">
          <form className="dialog" onSubmit={(e) => { e.preventDefault(); a.run("Creating", async () => { const r = await api.newSeries(draft.title, draft.episodes, draft.length, draft.aspect); await loadState(); setCreating(false); setDraft({ title: "", episodes: 12, length: 60, aspect: "9:16" }); go({ id: r.id, tab: "episodes", sub: "bible", ep: 1 }); }); }}>
            <h3>New series</h3>
            <input autoFocus className="text-field" placeholder="Series title" aria-label="Series title" value={draft.title} onChange={(e) => setDraft({ ...draft, title: e.target.value })} />
            <label>Episodes <input type="number" min={1} max={100} value={draft.episodes} onChange={(e) => setDraft({ ...draft, episodes: Number(e.target.value) })} /></label>
            <label>Seconds each <input type="number" min={45} max={180} value={draft.length} onChange={(e) => setDraft({ ...draft, length: Number(e.target.value) })} /></label>
            <label>Shape <ShapeSelect value={draft.aspect} onChange={(aspect) => setDraft({ ...draft, aspect })} /></label>
            <div className="actions end">
              <button type="button" className="btn" onClick={() => setCreating(false)}>Cancel</button>
              <button className="btn primary" disabled={!draft.title.trim()}>Create</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
