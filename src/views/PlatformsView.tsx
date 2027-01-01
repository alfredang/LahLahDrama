// Video platforms: every place the shots can be filmed, and the editor they go to afterwards.
// Three ways in: a site connected with your own key (the app sends each prompt and brings the clip back),
// Higgsfield through its own sign-in, or by hand from the ZIP. A key typed here is saved on this computer
// only and is never shown again.
import { useEffect, useState, type CSSProperties } from "react";
import { FILM_TOOLS } from "../../shared/tools";
import { api, type AppState, type Connection, type SeriesView, type VideoApp } from "../api";
import { useTool } from "../tool";
import { Status, useAction, writerName } from "../ui";

const STATUS_LABEL = { verified: "tested here", unverified: "built, not tried yet", stub: "not built yet" } as const;
const hueOf = (s: string) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 7);
const Logo = ({ name }: { name: string }) => <span className="logo" style={{ "--hue": hueOf(name) } as CSSProperties} aria-hidden="true">{name.replace(/[^A-Za-z ]/g, "").split(" ").slice(0, 2).map((w) => w[0]).join("").toUpperCase()}</span>;

export function PlatformsView({ state, view, onSaved, onState, onGo }: { state: AppState; view: SeriesView; onSaved: (v: SeriesView) => void; onState: () => void; onGo: (tab: "film" | "post" | "settings") => void }) {
  const series = view.series;
  const [list, setList] = useState<Connection[] | null>(null);
  const [video, setVideo] = useState<VideoApp | null>(null);
  const [typed, setTyped] = useState<Record<string, string>>({}); // "platform|ENV" -> what is in the box; cleared on save
  const [rates, setRates] = useState<Record<string, string>>({});
  const [toolId, setTool] = useTool();
  const a = useAction();
  const load = async () => {
    const r = await api.connections();
    setList(r.platforms);
    setRates(Object.fromEntries(r.platforms.map((p) => [p.id, p.rate ? String(p.rate) : ""])));
  };
  useEffect(() => {
    load().catch((e: Error) => a.setError(e.message));
    api.videoApp().then(setVideo).catch(() => undefined);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const current = series.providers.video;
  const use = (provider: string, name: string) => a.run("", async () => { onSaved(await api.saveSeries({ ...series, providers: { ...series.providers, video: provider } })); return `${name} now films the shots of “${series.title}”.`; });
  const save = (p: Connection) =>
    a.run("Saving", async () => {
      const keys = Object.fromEntries(p.keys.map((k) => [k.env, typed[`${p.id}|${k.env}`] ?? ""]).filter(([, v]) => v));
      const r = await api.saveConnection(p.id, { keys, rate: Number(rates[p.id]) || 0 });
      setList(r.platforms);
      setTyped((t) => Object.fromEntries(Object.entries(t).filter(([k]) => !k.startsWith(`${p.id}|`))));
      onState();
      return `${p.name} saved. The key stays on this computer.`;
    });
  const forget = (p: Connection) => a.run("", async () => { setList((await api.saveConnection(p.id, { forget: true })).platforms); setRates((r) => ({ ...r, [p.id]: "" })); onState(); return `${p.name} is disconnected and its key is removed.`; });
  const own = state.providers.filter((p) => p.kind === "video" && ["mock", "higgsfield-mcp", "seedance-2.5"].includes(p.id));

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h2>Video platforms</h2>
          <p className="muted">Choose where the shots of “{series.title}” are filmed. Connect a site with your own key and the app sends each prompt and brings the clip back. Or film by hand: download the prompts and pictures, and upload them on any site.</p>
        </div>
        <div className="actions">
          <button className="ghost" onClick={() => onGo("settings")}>Spending limits</button>
          <button className="primary" onClick={() => onGo("film")}>Film the shots</button>
        </div>
      </header>
      <Status a={a} />

      <section className="card">
        <div className="card-head">
          <div>
            <h3>Film from this app</h3>
            <p className="muted">You see the cost and confirm before anything is filmed. Paid tools stay off until you switch them on under Spending limits{state.settings.allow_paid ? "" : " (they are off now)"}.</p>
          </div>
        </div>
        <div className="platforms">
          {own.map((p, i) => (
            <article key={p.id} className={`platform${current === p.id ? " on" : ""}`} style={{ "--i": i } as CSSProperties}>
              <header>
                <Logo name={writerName(p.id)} />
                <div><h3>{p.id === "mock" ? "Practice clips" : p.id === "seedance-2.5" ? "Higgsfield CLI" : writerName(p.id)}</h3><span className="muted small-line">{p.paid ? "Your Higgsfield sign-in and credits" : "Free placeholders, for a timing check"}</span></div>
                <span className={`pill ${p.status === "verified" ? "ok" : ""}`}>{STATUS_LABEL[p.status]}</span>
              </header>
              <p className="hint">{p.note}</p>
              <div className="actions">
                <button className={current === p.id ? "primary" : "ghost"} disabled={!!a.busy || !p.available || current === p.id} onClick={() => use(p.id, writerName(p.id))}>{current === p.id ? "Filming this series" : "Use for this series"}</button>
                {p.id === "higgsfield-mcp" && !p.available && <button className="ghost" disabled={!!a.busy} onClick={() => a.run("Finish signing in to Higgsfield in your browser", async () => (await api.higgsfieldLogin(), onState(), "Higgsfield is connected."))}>Sign in</button>}
                {p.id === "seedance-2.5" && !p.available && <span className="muted small-line">Install the Higgsfield CLI first.</span>}
              </div>
            </article>
          ))}
          {(list ?? []).map((p, i) => (
            <article key={p.id} className={`platform${current === p.provider ? " on" : ""}`} style={{ "--i": i + own.length } as CSSProperties}>
              <header>
                <Logo name={p.name} />
                <div><h3>{p.name}</h3><span className="muted small-line">{p.best}</span></div>
                <span className={`pill ${p.connected ? "ok" : ""}`}>{p.connected ? "Connected" : "Not connected"}</span>
              </header>
              <form onSubmit={(e) => { e.preventDefault(); save(p); }}>
                {p.keys.map((k) => (
                  <label key={k.env}>{k.label}
                    <input type="password" autoComplete="off" spellCheck={false} value={typed[`${p.id}|${k.env}`] ?? ""} placeholder={k.has ? "Saved. Type a new one to replace it" : "Paste it here"} onChange={(e) => setTyped({ ...typed, [`${p.id}|${k.env}`]: e.target.value })} />
                  </label>
                ))}
                <label>What one second of video costs there ({p.unit})
                  <input type="number" min={0} step="any" value={rates[p.id] ?? ""} placeholder="Read it from your plan" onChange={(e) => setRates({ ...rates, [p.id]: e.target.value })} />
                </label>
                <div className="actions">
                  <button className="ghost small" disabled={!!a.busy}>Save</button>
                  <button type="button" className="linkish" onClick={() => a.run("", async () => void (await api.openSite(`keys-${p.id}`)))}>Get a key</button>
                  {p.keys.some((k) => k.has) && <button type="button" className="linkish" disabled={!!a.busy} onClick={() => forget(p)}>Disconnect</button>}
                </div>
              </form>
              <p className="hint"><span className="pill">{STATUS_LABEL[p.status]}</span> {p.note}</p>
              <div className="actions">
                <button className={current === p.provider ? "primary" : "ghost"} disabled={!!a.busy || !p.connected || p.status === "stub" || current === p.provider} onClick={() => use(p.provider, p.name)}>{current === p.provider ? "Filming this series" : "Use for this series"}</button>
                {p.connected && !p.rate && <span className="muted small-line">Enter the cost of one second, or the cost check cannot add it up.</span>}
              </div>
            </article>
          ))}
          {!list && <p className="muted">Reading your connections…</p>}
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <div>
            <h3>Film by hand, on any site</h3>
            <p className="muted">No key needed. Download everything for the site you use, make one clip per prompt there, then add the clips under Film the shots. Every site gets the same prompts, Character Set, Location Set and storyboard.</p>
          </div>
        </div>
        <div className="platforms">
          {FILM_TOOLS.map((t, i) => (
            <article key={t.id} className={`platform${toolId === t.id ? " on" : ""}`} style={{ "--i": Math.min(i, 12) } as CSSProperties}>
              <header>
                <Logo name={t.name} />
                <div><h3>{t.name}</h3><span className="muted small-line">{t.best}</span></div>
                {toolId === t.id && <span className="pill ok">Chosen</span>}
              </header>
              <p className="hint">{t.how}</p>
              <div className="actions">
                <button className={toolId === t.id ? "primary" : "ghost"} onClick={() => { setTool(t.id); onGo("film"); }}>{toolId === t.id ? "Film the shots" : `Film in ${t.short}`}</button>
                <button className="linkish" onClick={() => a.run("", async () => void (await api.openSite(t.id)))}>Open {t.short}</button>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="card">
        <div className="card-head">
          <div>
            <h3>After filming: LahLah Video</h3>
            <p className="muted">The free editor from the same course. It takes the clips, captions and typed cards of an episode in order, so you only trim, add sound and export. It must be installed on this computer.</p>
          </div>
          <div className="actions">
            <span className={`pill ${video?.running ? "ok" : video && !video.installed ? "bad" : ""}`}>{!video ? "Checking…" : video.running ? (video.project ? `Open: ${video.project}` : "Open and ready") : video.installed ? "Installed, not open" : "Not installed"}</span>
            {video && !video.installed && <button className="ghost" onClick={() => a.run("", async () => void (await api.openSite("lahlah-video")))}>Download LahLah Video</button>}
            <button className="primary" onClick={() => onGo("post")}>Edit and publish</button>
          </div>
        </div>
      </section>
    </div>
  );
}
