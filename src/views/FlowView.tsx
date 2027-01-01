// The story flow: the whole series on one sideways map. Story -> Character Set and Location Set ->
// one card per episode -> film -> edit -> publish. Every card shows the people and places it uses,
// and every box opens the page that does that step. Drag the background to move, or use the zoom buttons.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent } from "react";
import { flowProgress, type FlowEpisode, type FlowStep } from "../../shared/flow";
import { shapeOf } from "../../shared/frame";
import { genreOf } from "../../shared/genres";
import { Unit, isDrama } from "../../shared/kinds";
import { framingWord } from "../../shared/plain";
import { toolInfo } from "../../shared/tools";
import type { Character, Location } from "../../shared/types";
import { api, type SeriesView, type VideoApp } from "../api";
import { Icon } from "../icons";
import { useTool } from "../tool";
import { Status, useAction } from "../ui";

type Go = (to: { tab: string; ep?: number; sub?: "season" | "bible" }) => void;
interface Edge {
  from: string;
  to: string;
  kind: "spine" | "set" | "hot" | "drop";
  live?: boolean; // the line moves: this is where the work is now
}
interface Hot {
  kind: "cast" | "place";
  id: string;
}
const PICTURE = /\.(png|jpe?g|webp)$/i;
const hueOf = (s: string) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 7);
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";
const STATUS_WORD: Record<string, string> = { planned: "Planned", scripted: "Written", generated: "Filmed", cut: "Edited" };

/** A face: the right-hand panel of the character sheet, or the initials until there is a picture. */
function Face({ seriesId, c, size = 28 }: { seriesId: string; c: Character; size?: number }) {
  const style = { width: size, height: size, "--hue": hueOf(c.id) } as CSSProperties;
  return PICTURE.test(c.reference_image) ? <img className="face-dot face" style={style} src={api.file(seriesId, c.reference_image)} alt="" loading="lazy" /> : <span className="face-dot none" style={style} aria-hidden="true">{initials(c.name)}</span>;
}
function Place({ seriesId, l }: { seriesId: string; l: Location }) {
  return PICTURE.test(l.backplate) ? <img className="place-dot" src={api.file(seriesId, l.backplate)} alt="" loading="lazy" /> : <span className="place-dot none" style={{ "--hue": hueOf(l.id) } as CSSProperties} aria-hidden="true" />;
}
function Ring({ value, label }: { value: number; label: string }) {
  const r = 15;
  const c = 2 * Math.PI * r;
  return (
    <svg className="ring" viewBox="0 0 36 36" width="36" height="36" role="img" aria-label={label}>
      <circle cx="18" cy="18" r={r} className="ring-track" />
      <circle cx="18" cy="18" r={r} className={`ring-fill${value >= 1 ? " full" : ""}`} strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, value)))} transform="rotate(-90 18 18)" />
      <text x="18" y="21.5" textAnchor="middle">{Math.round(value * 100)}</text>
    </svg>
  );
}
const stepState = (s: FlowStep) => (s.done ? "done" : s.have > 0 ? "part" : "todo");

// One empty list for every render: a new one each time restarts the measuring.
const NONE: FlowEpisode[] = [];

export function FlowView({ view, ep, rev, onSelect, onGo }: { view: SeriesView; ep: number; rev: number; onSelect: (n: number) => void; onGo: Go }) {
  const series = view.series;
  const id = series.id;
  const unit = Unit(series);
  const [eps, setEps] = useState<FlowEpisode[] | null>(null);
  const [video, setVideo] = useState<VideoApp | null>(null);
  const [hot, setHot] = useState<Hot | null>(null);
  const [scale, setScale] = useState(() => Number(localStorage.getItem("flowZoom")) || 1);
  const [paths, setPaths] = useState<{ d: string; e: Edge }[]>([]);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [laneLeft, setLaneLeft] = useState(0);
  const [toolId] = useTool();
  const tool = toolInfo(toolId);
  const a = useAction();
  const scroll = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const nodes = useRef(new Map<string, HTMLElement>());
  const node = (key: string) => (el: HTMLElement | null) => void (el ? nodes.current.set(key, el) : nodes.current.delete(key));

  useEffect(() => {
    let off = false;
    api.flow(id).then((f) => !off && setEps(f.episodes)).catch((e: Error) => !off && a.setError(e.message));
    api.videoApp().then((v) => !off && setVideo(v)).catch(() => undefined);
    return () => {
      off = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, rev, view]);
  useEffect(() => {
    localStorage.setItem("flowZoom", String(scale));
  }, [scale]);

  const list = eps ?? NONE;
  const selected = list.find((e) => e.n === ep) ?? list[0] ?? null;
  const uses = useCallback((e: FlowEpisode) => !hot || (hot.kind === "cast" ? e.cast : e.places).includes(hot.id), [hot]);
  const people = series.characters.filter((c) => c.name);
  const places = series.locations.filter((l) => l.name);
  const totals = useMemo(() => {
    const sum = (step: string) => list.reduce((t, e) => { const s = e.steps.find((x) => x.id === step); return { have: t.have + (s?.have ?? 0), of: t.of + (s?.of ?? 0) }; }, { have: 0, of: 0 });
    return { film: sum("film"), edited: list.filter((e) => e.steps.find((s) => s.id === "edit")?.done).length };
  }, [list]);

  const edges = useMemo<Edge[]>(() => {
    const out: Edge[] = [{ from: "series", to: "cast", kind: "set" }, { from: "series", to: "places", kind: "set" }];
    const first = list.length ? `ep-${list[0].n}` : "plan";
    out.push({ from: "cast", to: first, kind: "set" }, { from: "places", to: first, kind: "set" });
    list.forEach((e, i) => i > 0 && out.push({ from: `ep-${list[i - 1].n}`, to: `ep-${e.n}`, kind: "spine", live: list[i - 1].next === "" && e.next !== "" }));
    const last = list.length ? `ep-${list[list.length - 1].n}` : "plan";
    out.push({ from: last, to: "film", kind: "spine" }, { from: "film", to: "video", kind: "spine", live: totals.film.of > 0 && totals.film.have === totals.film.of }, { from: "video", to: "publish", kind: "spine" });
    if (selected) out.push({ from: `ep-${selected.n}`, to: "lane", kind: "drop", live: true });
    if (hot) for (const e of list) if (uses(e)) out.push({ from: `${hot.kind}-${hot.id}`, to: `ep-${e.n}`, kind: "hot", live: true });
    return out;
  }, [list, selected, hot, uses, totals]);

  // Where each box is, measured from the canvas, so zooming never moves a line off its box.
  const measure = useCallback(() => {
    const root = canvas.current;
    if (!root) return;
    const box = (el: HTMLElement) => {
      let x = 0, y = 0;
      for (let e: HTMLElement | null = el; e && e !== root; e = e.offsetParent as HTMLElement | null) { x += e.offsetLeft; y += e.offsetTop; }
      return { x, y, w: el.offsetWidth, h: el.offsetHeight };
    };
    const next: { d: string; e: Edge }[] = [];
    for (const e of edges) {
      const f = nodes.current.get(e.from), t = nodes.current.get(e.to);
      if (!f || !t) continue;
      const A = box(f), B = box(t);
      if (e.kind === "drop") {
        const x = A.x + A.w / 2, y1 = A.y + A.h, y2 = B.y;
        const x2 = Math.max(B.x + 28, Math.min(B.x + B.w - 28, x));
        next.push({ e, d: `M${x},${y1} C${x},${y1 + (y2 - y1) * 0.6} ${x2},${y2 - (y2 - y1) * 0.6} ${x2},${y2}` });
      } else if (e.kind === "hot") {
        const x1 = A.x + A.w / 2, y1 = A.y, x2 = B.x + B.w / 2, y2 = B.y;
        const lift = Math.min(y1, y2) - 26 - Math.min(40, Math.abs(x2 - x1) / 40);
        next.push({ e, d: `M${x1},${y1} C${x1},${lift} ${x2},${lift} ${x2},${y2}` });
      } else {
        // The story line runs along the top of the cards, which are not all the same height.
        const top = (b: typeof A, id: string) => (/^(series|cast|places)$/.test(id) ? b.y + b.h / 2 : b.y + Math.min(46, b.h / 2));
        const x1 = A.x + A.w, y1 = top(A, e.from), x2 = B.x, y2 = top(B, e.to);
        const bend = Math.max(18, (x2 - x1) / 2);
        next.push({ e, d: `M${x1},${y1} C${x1 + bend},${y1} ${x2 - bend},${y2} ${x2},${y2}` });
      }
    }
    // The detail lane hangs under the chosen card.
    const chosen = selected && nodes.current.get(`ep-${selected.n}`);
    const want = chosen ? Math.max(0, box(chosen).x - 36) : 0;
    setLaneLeft((cur) => (Math.abs(cur - want) > 1 ? want : cur));
    setPaths((cur) => (cur.length === next.length && cur.every((p, i) => p.d === next[i].d && p.e.kind === next[i].e.kind && p.e.live === next[i].e.live) ? cur : next));
    const w = root.scrollWidth, h = root.scrollHeight;
    setSize((cur) => (cur.w === w && cur.h === h ? cur : { w, h }));
  }, [edges, selected]);
  useLayoutEffect(() => {
    measure();
  }, [measure, eps, laneLeft]);
  useEffect(() => {
    if (!canvas.current || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(canvas.current);
    return () => ro.disconnect();
  }, [measure]);

  // Bring the chosen episode into view, once the cards exist.
  const shown = useRef("");
  useEffect(() => {
    const key = `${id}-${selected?.n ?? 0}-${list.length}`;
    if (!selected || shown.current === key) return;
    shown.current = key;
    nodes.current.get(`ep-${selected.n}`)?.scrollIntoView({ inline: "nearest", block: "nearest", behavior: "smooth" });
  }, [id, selected, list.length]);

  // Drag the background to move the map.
  const drag = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const down = (e: RPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button, a, input, select, .node")) return;
    const el = scroll.current!;
    drag.current = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop };
    el.setPointerCapture(e.pointerId);
    el.classList.add("dragging");
  };
  const move = (e: RPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    scroll.current!.scrollLeft = d.left - (e.clientX - d.x);
    scroll.current!.scrollTop = d.top - (e.clientY - d.y);
  };
  const up = () => {
    drag.current = null;
    scroll.current?.classList.remove("dragging");
  };
  const zoom = (to: number) => setScale(Math.max(0.2, Math.min(1.3, Math.round(to * 20) / 20)));
  const fit = () => {
    const el = scroll.current, root = canvas.current;
    if (!el || !root) return;
    zoom(Math.floor(((el.clientWidth - 8) / root.scrollWidth) * 20) / 20);
    el.scrollTo({ left: 0, top: 0 });
  };
  const step = (dir: number) => {
    const i = list.findIndex((e) => e.n === selected?.n);
    const next = list[i + dir];
    if (next) onSelect(next.n);
  };

  const genre = genreOf(series.genre);
  const shape = shapeOf(series.format.aspect_ratio);
  const written = list.filter((e) => e.steps[1].done).length;
  const castOf = (e: FlowEpisode) => e.cast.map((cid) => people.find((c) => c.id === cid)).filter((c): c is Character => !!c);
  const placesOf = (e: FlowEpisode) => e.places.map((lid) => places.find((l) => l.id === lid)).filter((l): l is Location => !!l);

  return (
    <div className="view flowpage">
      <header className="view-head">
        <div>
          <h2>Story flow</h2>
          <p className="muted">The whole {isDrama(series) ? "series" : "project"} from left to right. Choose {unit.toLowerCase() === "episode" ? "an episode" : "a video"} to see its steps and shots. Point at a person or a place to see where they appear.</p>
        </div>
        <div className="actions">
          <span className="legend"><i className="lg done" /> Done <i className="lg part" /> Started <i className="lg todo" /> To do</span>
          <div className="seg" role="group" aria-label="Zoom">
            <button onClick={() => zoom(scale - 0.1)} aria-label="Zoom out">−</button>
            <button onClick={() => zoom(1)} aria-label="Actual size">{Math.round(scale * 100)}%</button>
            <button onClick={() => zoom(scale + 0.1)} aria-label="Zoom in">+</button>
            <button onClick={fit}>Fit</button>
          </div>
        </div>
      </header>
      <Status a={a} />

      <div className="flow-scroll" ref={scroll} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} tabIndex={0} aria-label="Story flow map" onKeyDown={(e) => { if (e.target !== e.currentTarget) return; if (e.key === "ArrowRight") step(1); else if (e.key === "ArrowLeft") step(-1); }}>
        <div className="flow-size" style={{ width: size.w * scale || undefined, height: size.h * scale || undefined }}>
          <div className={`flow-canvas${hot ? " hot" : ""}`} ref={canvas} style={{ transform: `scale(${scale})`, "--shape": shape.id.replace(":", " / ") } as CSSProperties}>
            <svg className="flow-edges" width={size.w} height={size.h} aria-hidden="true">
              {paths.map(({ d, e }) => <path key={`${e.from}>${e.to}`} d={d} className={`edge ${e.kind}${e.live ? " live" : ""}`} />)}
            </svg>

            <div className="flow-row">
              <button ref={node("series")} className="node story" style={{ "--i": 0, "--hue": genre?.hue ?? 18 } as CSSProperties} onClick={() => onGo({ tab: "episodes", sub: "bible" })}>
                <span className="node-kind"><Icon name="scripts" size={14} /> Story</span>
                <b className="node-title">{series.title}</b>
                {series.genre && <span className="tag genre">{series.genre}</span>}
                <span className="clamp">{series.logline.text || series.brief || "Write the story in a sentence, then the people and the places."}</span>
                <span className="muted small-line">{list.length || series.format.episode_count} {unit.toLowerCase()}{(list.length || series.format.episode_count) === 1 ? "" : "s"} · {series.format.episode_length_sec} s · {shape.id}</span>
              </button>

              <div className="flow-col">
                <div ref={node("cast")} className="node set" style={{ "--i": 1 } as CSSProperties}>
                  <button className="node-kind linkish" onClick={() => onGo({ tab: "characters" })}><Icon name="characters" size={14} /> Character Set <span className="muted">{people.length}</span></button>
                  <div className="set-list">
                    {people.map((c) => (
                      <button key={c.id} ref={node(`cast-${c.id}`)} className={`set-item${hot?.kind === "cast" && hot.id === c.id ? " on" : ""}`} onMouseEnter={() => setHot({ kind: "cast", id: c.id })} onMouseLeave={() => setHot(null)} onFocus={() => setHot({ kind: "cast", id: c.id })} onBlur={() => setHot(null)} onClick={() => onGo({ tab: "characters" })} title={`${c.name}: in ${list.filter((e) => e.cast.includes(c.id)).length} of ${list.length}`}>
                        <Face seriesId={id} c={c} size={34} />
                        <span><b>{c.name}</b><small>{c.role}</small></span>
                      </button>
                    ))}
                    {!people.length && <span className="muted small-line">Nobody yet. Write the story first.</span>}
                  </div>
                </div>
                <div ref={node("places")} className="node set" style={{ "--i": 2 } as CSSProperties}>
                  <button className="node-kind linkish" onClick={() => onGo({ tab: "locations" })}><Icon name="locations" size={14} /> Location Set <span className="muted">{places.length}</span></button>
                  <div className="set-list">
                    {places.map((l) => (
                      <button key={l.id} ref={node(`place-${l.id}`)} className={`set-item${hot?.kind === "place" && hot.id === l.id ? " on" : ""}`} onMouseEnter={() => setHot({ kind: "place", id: l.id })} onMouseLeave={() => setHot(null)} onFocus={() => setHot({ kind: "place", id: l.id })} onBlur={() => setHot(null)} onClick={() => onGo({ tab: "locations" })} title={`${l.name}: in ${list.filter((e) => e.places.includes(l.id)).length} of ${list.length}`}>
                        <Place seriesId={id} l={l} />
                        <span><b>{l.name}</b><small>{l.lighting}</small></span>
                      </button>
                    ))}
                    {!places.length && <span className="muted small-line">No places yet.</span>}
                  </div>
                </div>
              </div>

              {eps && !list.length && (
                <button ref={node("plan")} className="node plan" style={{ "--i": 3 } as CSSProperties} onClick={() => onGo({ tab: "episodes", sub: "season" })}>
                  <span className="node-kind"><Icon name="episodes" size={14} /> {unit} plan</span>
                  <b className="node-title">Plan the {unit.toLowerCase()}s</b>
                  <span className="muted">No {unit.toLowerCase()} is planned yet. Open the plan to add them.</span>
                </button>
              )}
              {!eps && <div className="node plan ghosted" ref={node("plan")}><span className="muted">Reading the {unit.toLowerCase()}s…</span></div>}

              {list.map((e, i) => {
                const frames = e.shots.filter((s) => s.frame).slice(0, 3);
                const p = flowProgress(e);
                const next = e.steps.find((s) => s.id === e.next);
                return (
                  <article key={e.n} ref={node(`ep-${e.n}`)} className={`node ep${selected?.n === e.n ? " on" : ""}${uses(e) ? "" : " dim"}${p >= 1 ? " complete" : ""}`} style={{ "--i": Math.min(i, 14) + 3 } as CSSProperties}>
                    <button className="ep-hit" aria-pressed={selected?.n === e.n} aria-label={`${unit} ${e.n}: ${e.title || "untitled"}`} onClick={() => onSelect(e.n)} onDoubleClick={() => onGo({ tab: next?.tab ?? "scripts", ep: e.n })} />
                    <header>
                      <span className="ep-n">{unit === "Video" ? "VIDEO" : "EP"} {e.n}</span>
                      <span className={`tag st-${e.status}`}>{STATUS_WORD[e.status] ?? e.status}</span>
                      <span className="spacer" />
                      <Ring value={p} label={`${Math.round(p * 100)} percent done`} />
                    </header>
                    <b className="node-title">{e.title || "Untitled"}</b>
                    <div className={`thumbs n${frames.length}`}>
                      {frames.map((s) => <img key={s.shot} src={api.file(id, s.frame)} alt="" loading="lazy" />)}
                      {!frames.length && <span className="thumb-none" style={{ "--hue": (genre?.hue ?? 18) + e.n * 9 } as CSSProperties}>{e.hook || "No pictures yet"}</span>}
                    </div>
                    <div className="ep-sets">
                      <span className="faces">{castOf(e).map((c) => <Face key={c.id} seriesId={id} c={c} size={26} />)}</span>
                      <span className="spots">{placesOf(e).map((l) => <span key={l.id} className="spot" title={l.name}><Place seriesId={id} l={l} />{l.name}</span>)}</span>
                      {!e.cast.length && !e.places.length && <span className="muted small-line">People and places appear once the shots are written.</span>}
                    </div>
                    {isDrama(series) && <div className="tension" role="img" aria-label={`Tension ${e.stakes} of 5`}>{[1, 2, 3, 4, 5].map((k) => <i key={k} className={k <= e.stakes ? "on" : ""} />)}<small>Tension {e.stakes}</small></div>}
                    <div className="pips" role="img" aria-label={e.steps.map((s) => `${s.label}: ${s.done ? "done" : s.have ? "started" : "to do"}`).join(", ")}>
                      {e.steps.map((s) => <i key={s.id} className={stepState(s)} title={`${s.label}: ${s.of > 1 ? `${s.have} of ${s.of}` : s.done ? "done" : "to do"}`} />)}
                    </div>
                    {e.open_question && <span className="clamp two muted">Ends on: {e.open_question}</span>}
                    <button className="ep-next" onClick={() => onGo({ tab: next?.tab ?? "post", ep: e.n })}>{next ? `Next: ${next.label}` : "Open the edit"} <span aria-hidden="true">→</span></button>
                  </article>
                );
              })}

              <button ref={node("film")} className="node stage" style={{ "--i": 6 } as CSSProperties} onClick={() => onGo({ tab: "film" })}>
                <span className="node-kind"><Icon name="film" size={14} /> 2 Production</span>
                <b className="node-title">Film the shots</b>
                <span className="muted">{totals.film.of ? `${totals.film.have} of ${totals.film.of} clips are in.` : "Clips are counted once the shots are written."}</span>
                <span className="tag">{tool.name}</span>
                <progress max={Math.max(1, totals.film.of)} value={totals.film.have} />
              </button>
              <button ref={node("video")} className={`node stage${video?.running ? " ok" : ""}`} style={{ "--i": 7 } as CSSProperties} onClick={() => onGo({ tab: "post" })}>
                <span className="node-kind"><Icon name="post" size={14} /> 3 Post-Production</span>
                <b className="node-title">LahLah Video</b>
                <span className="muted">Joins the clips, adds sound and captions, checks and exports.</span>
                <span className={`tag${video?.running ? " ok" : video && !video.installed ? " bad" : ""}`}>{!video ? "Checking…" : video.running ? "Open and ready" : video.installed ? "Installed" : "Not installed yet"}</span>
                <span className="muted small-line">{totals.edited} of {list.length} edit list{list.length === 1 ? "" : "s"} built</span>
              </button>
              <div ref={node("publish")} className="node stage end" style={{ "--i": 8 } as CSSProperties}>
                <span className="node-kind"><Icon name="export" size={14} /> Publish</span>
                <b className="node-title">YouTube, TikTok, Instagram</b>
                <span className="muted">Share from LahLah Video. Switch on each platform's AI label.</span>
              </div>
            </div>

            {selected && (
              <section ref={node("lane")} className="lane" key={selected.n} style={{ marginLeft: laneLeft }} aria-label={`${unit} ${selected.n} in detail`}>
                <header>
                  <b>{unit} {selected.n}: {selected.title || "Untitled"}</b>
                  <span className="muted">{selected.shots.length} shot{selected.shots.length === 1 ? "" : "s"} · {selected.seconds} s · {written} of {list.length} written in all</span>
                  <span className="spacer" />
                  <button className="ghost small" disabled={selected.n === list[0]?.n} onClick={() => step(-1)} aria-label={`Previous ${unit.toLowerCase()}`}>←</button>
                  <button className="ghost small" disabled={selected.n === list[list.length - 1]?.n} onClick={() => step(1)} aria-label={`Next ${unit.toLowerCase()}`}>→</button>
                </header>
                <ol className="lane-steps">
                  {selected.steps.map((s, i) => (
                    <li key={s.id} className={`${stepState(s)}${selected.next === s.id ? " now" : ""}`} style={{ "--i": i } as CSSProperties}>
                      <button onClick={() => onGo({ tab: s.tab, ep: selected.n })}>
                        <span className="n">{s.done ? "✓" : i + 1}</span>
                        <span><b>{s.label}</b><small>{s.of > 1 ? `${s.have} of ${s.of}` : s.done ? "Done" : s.of ? "To do" : "Nothing to count yet"}</small></span>
                      </button>
                    </li>
                  ))}
                </ol>
                <div className="lane-shots">
                  {selected.shots.map((s, i) => {
                    const c = people.find((x) => x.id === s.character);
                    const l = places.find((x) => x.id === s.place);
                    return (
                      <button key={s.shot} className={`shot-tile ${s.coverage}${s.clip ? " has-clip" : ""}`} style={{ "--i": Math.min(i, 20) } as CSSProperties} onClick={() => onGo({ tab: "storyboard", ep: selected.n })} title={`Shot ${s.shot}: ${s.subject}`}>
                        <span className="shot-pic">
                          {s.frame ? <img src={api.file(id, s.frame)} alt="" loading="lazy" /> : <span className="thumb-none" style={{ "--hue": hueOf(`${s.subject}${s.shot}`) } as CSSProperties} />}
                          <i className="badge">{s.shot}</i>
                          <i className="dur">{s.seconds}s</i>
                          {s.clip && <i className="clip-in">Clip in</i>}
                        </span>
                        <span className="shot-who">{c && <Face seriesId={id} c={c} size={20} />}<b>{framingWord(s.framing)}</b></span>
                        <small>{l?.name ?? s.subject}</small>
                      </button>
                    );
                  })}
                  {!selected.shots.length && (
                    <p className="muted">No shots yet. <button className="linkish" onClick={() => onGo({ tab: "scripts", ep: selected.n })}>Write the outline and the script</button>, then the shot list.</p>
                  )}
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
