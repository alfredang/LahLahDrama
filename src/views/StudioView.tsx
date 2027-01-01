// The studio: the whole series as boxes you can move, join and edit.
// Story -> episodes -> film -> edit -> publish run along one line. People and places are boxes of their own:
// drag from the dot on a person or a place to an episode to put them in it. Click a box to edit it on the right.
// Where the boxes sit is only a look (studio.json); every other change goes through the same saves as the pages.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as RPointerEvent, type ReactNode } from "react";
import { retime } from "../../shared/draft";
import { flowProgress, type FlowEpisode, type FlowStep, type StudioLayout } from "../../shared/flow";
import { GATE_WORDS, gateCount, type GateShot } from "../../shared/gate";
import { genreOf } from "../../shared/genres";
import { Unit, isDrama } from "../../shared/kinds";
import { FRAMING_WORDS, HOW_WORDS, framingWord } from "../../shared/plain";
import { scenesOf } from "../../shared/scenes";
import type { FilmTool } from "../../shared/tools";
import type { ArcEpisode, BatchEstimate, Character, Coverage, Location, ProviderInfo, Series, Shot } from "../../shared/types";
import { api, type EpisodeView, type SeriesView, type StudioData, type VideoApp } from "../api";
import { editing } from "../clipboard";
import { Icon } from "../icons";
import { Status, ToolPick, savedAs, useAction } from "../ui";
import { CostDialog } from "./EpisodeView";

type Go = (to: { tab: string; ep?: number; sub?: "season" | "bible" }) => void;
type Ask = (q: { text: string; yes: () => void; label?: string }) => void;
interface Box { x: number; y: number }
interface Edge { from: string; to: string; kind: "line" | "planned" | "shots"; live?: boolean }

const PICTURE = /\.(png|jpe?g|webp)$/i;
const hueOf = (s: string) => [...s].reduce((h, ch) => (h * 31 + ch.charCodeAt(0)) % 360, 7);
const initials = (name: string) => name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]?.toUpperCase()).join("") || "?";
const STATUS_WORD: Record<string, string> = { planned: "Planned", scripted: "Written", generated: "Filmed", cut: "Edited" };
const WIDTH: Record<string, number> = { story: 264, person: 208, place: 208, ep: 248, gate: 230, film: 220, review: 220, video: 220, publish: 220 };
const STAGES = ["gate", "film", "review", "video", "publish"];
const kindOfKey = (key: string) => key.split(":")[0];
const PER_ROW = 6;
const RUN: Record<string, [path: string, doing: string]> = { outline: ["beats/generate", "Writing the outline"], script: ["script/generate", "Writing the script"], shots: ["shots/generate", "Writing the shot list"], storyboard: ["storyboard/generate", "Planning the storyboard"], prompts: ["prompts/build", "Building the prompts"] };
const NONE: FlowEpisode[] = [];

function Face({ seriesId, c, size = 28 }: { seriesId: string; c: Character; size?: number }) {
  const style = { width: size, height: size, "--hue": hueOf(c.id) } as CSSProperties;
  return PICTURE.test(c.reference_image) ? <img className="face-dot face" style={style} src={api.file(seriesId, c.reference_image)} alt="" loading="lazy" draggable={false} /> : <span className="face-dot none" style={style} aria-hidden="true">{initials(c.name)}</span>;
}
function Spot({ seriesId, l }: { seriesId: string; l: Location }) {
  return PICTURE.test(l.backplate) ? <img className="place-dot" src={api.file(seriesId, l.backplate)} alt="" loading="lazy" draggable={false} /> : <span className="place-dot none" style={{ "--hue": hueOf(l.id) } as CSSProperties} aria-hidden="true" />;
}
function Ring({ value }: { value: number }) {
  const r = 15, c = 2 * Math.PI * r;
  return (
    <svg className="ring" viewBox="0 0 36 36" width="34" height="34" role="img" aria-label={`${Math.round(value * 100)} percent done`}>
      <circle cx="18" cy="18" r={r} className="ring-track" />
      <circle cx="18" cy="18" r={r} className={`ring-fill${value >= 1 ? " full" : ""}`} strokeDasharray={c} strokeDashoffset={c * (1 - Math.max(0, Math.min(1, value)))} transform="rotate(-90 18 18)" />
      <text x="18" y="21.5" textAnchor="middle">{Math.round(value * 100)}</text>
    </svg>
  );
}
const stepState = (s: FlowStep) => (s.done ? "done" : s.have > 0 ? "part" : "todo");

/** Where every box goes when nothing was moved by hand: story, then people and places, then the episodes in rows. */
export function tidy(people: string[], places: string[], episodes: number[]): StudioLayout {
  const out: StudioLayout = { story: { x: 30, y: 84 } };
  people.forEach((id, i) => (out[`person:${id}`] = { x: 326, y: 70 + i * 76 }));
  places.forEach((id, i) => (out[`place:${id}`] = { x: 326, y: 70 + people.length * 76 + 34 + i * 76 }));
  const x0 = 590, stepX = 296, stepY = 480;
  episodes.forEach((n, i) => (out[`ep:${n}`] = { x: x0 + (i % PER_ROW) * stepX, y: 70 + Math.floor(i / PER_ROW) * stepY }));
  const last = Math.max(0, episodes.length - 1);
  const ex = x0 + (episodes.length ? (last % PER_ROW) + 1 : 0) * stepX, ey = 70 + Math.floor(last / PER_ROW) * stepY;
  // The stages after the episodes sit on a row of their own when the last row is full.
  const wrap = episodes.length > 0 && (last % PER_ROW) + 1 === PER_ROW;
  STAGES.forEach((k, i) => (out[k] = { x: (wrap ? x0 : ex) + i * 270, y: wrap ? ey + stepY : ey }));
  return out;
}

/** A text box that saves when you leave it. While you type, the page counts as having unsaved work. */
function Edit({ label, value, onSave, rows, hint, placeholder }: { label: string; value: string; onSave: (v: string) => void; rows?: number; hint?: string; placeholder?: string }) {
  const [v, setV] = useState(value);
  useEffect(() => setV(value), [value]);
  const change = (next: string) => {
    setV(next);
    editing.dirty = next !== value;
  };
  const done = () => {
    editing.dirty = false;
    if (v !== value) onSave(v);
  };
  return (
    <label className="st-field">
      <span>{label}</span>
      {rows ? <textarea rows={rows} value={v} placeholder={placeholder} onChange={(e) => change(e.target.value)} onBlur={done} /> : <input value={v} placeholder={placeholder} onChange={(e) => change(e.target.value)} onBlur={done} onKeyDown={(e) => e.key === "Enter" && (e.target as HTMLInputElement).blur()} />}
      {hint && <small className="muted">{hint}</small>}
    </label>
  );
}
function Pick({ label, value, options, onSave }: { label: string; value: string; options: [string, string][]; onSave: (v: string) => void }) {
  return (
    <label className="st-field">
      <span>{label}</span>
      <select value={value} onChange={(e) => onSave(e.target.value)}>{options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}</select>
    </label>
  );
}

/** One picture in a set or a storyboard: click it or drop a file on it to add or replace the picture. */
function Tile({ label, src, busy, wide, onFile }: { label: string; src: string; busy: boolean; wide?: boolean; onFile: (f: File) => void }) {
  const [over, setOver] = useState(false);
  return (
    <label className={`st-tile${wide ? " wide" : ""}${src ? "" : " empty"}${over ? " over" : ""}`} title={src ? "Click or drop a picture to replace it" : "Click or drop a picture to add it"}
      onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); e.stopPropagation(); setOver(true); } }}
      onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); e.stopPropagation(); setOver(false); const f = e.dataTransfer.files[0]; if (f && !busy) onFile(f); }}>
      {src ? <img src={src} alt="" loading="lazy" /> : <span className="st-tile-add" aria-hidden="true">+</span>}
      <small>{label}</small>
      <input type="file" accept="image/png,image/jpeg,image/webp" hidden disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) onFile(f); e.target.value = ""; }} />
    </label>
  );
}
const isPictureFile = (f: File) => /^image\/(png|jpeg|webp)$/.test(f.type) || /\.(png|jpe?g|webp)$/i.test(f.name);
const isSeriesFile = (f: File) => /\.(zip|json)$/i.test(f.name);

export function StudioView({ view, ep, rev, providers, onSelect, onGo, onSaved, onImported, ask }: { view: SeriesView; ep: number; rev: number; providers: ProviderInfo[]; onSelect: (n: number) => void; onGo: Go; onSaved: (v: SeriesView) => void; onImported: (id: string) => void; ask: Ask }) {
  const series = view.series;
  const rows = view.season.episodes;
  const id = series.id;
  const unit = Unit(series);
  const unitWord = unit.toLowerCase();
  const a = useAction();
  const [eps, setEps] = useState<FlowEpisode[] | null>(null);
  const [data, setData] = useState<StudioData | null>(null);
  const [saved, setSaved] = useState<StudioLayout>({});
  const [moved, setMoved] = useState<StudioLayout>({}); // while a box is being dragged
  const [heights, setHeights] = useState<Record<string, number>>({});
  const [sel, setSel] = useState<string>(`ep:${ep}`);
  const [edge, setEdge] = useState<Edge | null>(null);
  const [wire, setWire] = useState<{ from: string; x: number; y: number; over: string } | null>(null);
  const [scale, setScale] = useState(() => Number(localStorage.getItem("studioZoom")) || 0.85);
  const [detail, setDetail] = useState<EpisodeView | null>(null);
  const [video, setVideo] = useState<VideoApp | null>(null);
  const [tick, setTick] = useState(0);
  const [est, setEst] = useState<{ e: BatchEstimate; n: number; scope: string; only?: string[] } | null>(null);
  const [filmEp, setFilmEp] = useState(ep);
  const [tool, setTool] = useState<FilmTool>("meta");
  const [fileOver, setFileOver] = useState("");
  const scroll = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const els = useRef(new Map<string, HTMLElement>());
  const node = (key: string) => (el: HTMLElement | null) => void (el ? els.current.set(key, el) : els.current.delete(key));
  const reload = () => setTick((t) => t + 1);

  useEffect(() => {
    let off = false;
    api.flow(id).then((f) => { if (off) return; setEps(f.episodes); setData(f); setSaved(f.layout); }).catch((e: Error) => !off && a.setError(e.message));
    return () => { off = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, rev, tick]);
  useEffect(() => {
    api.videoApp().then(setVideo).catch(() => undefined);
  }, [id]);
  useEffect(() => {
    localStorage.setItem("studioZoom", String(scale));
  }, [scale]);

  const list = eps ?? NONE;
  const people = series.characters;
  const places = series.locations;
  const selKind = kindOfKey(sel);
  const selEp = selKind === "ep" ? Number(sel.slice(3)) : 0;
  useEffect(() => {
    if (!selEp || !rows.some((r) => r.n === selEp)) return void setDetail(null);
    let off = false;
    api.episode(id, selEp).then((x) => !off && setDetail(x)).catch(() => !off && setDetail(null));
    return () => { off = true; };
  }, [id, selEp, rev, tick, rows]);

  const auto = useMemo(() => tidy(people.map((c) => c.id), places.map((l) => l.id), list.map((e) => e.n)), [people, places, list]);
  const pos = useCallback((key: string): Box => moved[key] ?? saved[key] ?? auto[key] ?? { x: 40, y: 40 }, [moved, saved, auto]);
  const keys = useMemo(() => ["story", ...people.map((c) => `person:${c.id}`), ...places.map((l) => `place:${l.id}`), ...list.map((e) => `ep:${e.n}`), ...STAGES], [people, places, list]);

  // Box heights come from the page, because a card is as tall as what is in it.
  useLayoutEffect(() => {
    const next: Record<string, number> = {};
    for (const k of keys) next[k] = els.current.get(k)?.offsetHeight ?? 0;
    setHeights((cur) => (keys.length === Object.keys(cur).length && keys.every((k) => cur[k] === next[k]) ? cur : next));
  });

  const edges = useMemo<Edge[]>(() => {
    const out: Edge[] = [];
    const chain = ["story", ...list.map((e) => `ep:${e.n}`), ...STAGES];
    chain.forEach((k, i) => i > 0 && out.push({ from: chain[i - 1], to: k, kind: "line", live: i <= list.length && i > 1 && list[i - 2].next === "" && list[i - 1].next !== "" }));
    for (const e of list) {
      for (const c of e.cast) out.push({ from: `person:${c}`, to: `ep:${e.n}`, kind: e.planned.cast.includes(c) && !e.shots.some((s) => s.character === c) ? "planned" : "shots" });
      for (const l of e.places) out.push({ from: `place:${l}`, to: `ep:${e.n}`, kind: e.planned.places.includes(l) && !e.shots.some((s) => s.place === l) ? "planned" : "shots" });
    }
    return out;
  }, [list]);

  const out = (key: string) => { const p = pos(key), k = kindOfKey(key); return { x: p.x + (WIDTH[k] ?? 220), y: p.y + (k === "person" || k === "place" ? (heights[key] || 60) / 2 : 34) }; };
  const into = (key: string, from: string) => { const p = pos(key), set = /^(person|place)$/.test(kindOfKey(from)); return { x: p.x, y: p.y + (set ? Math.min((heights[key] || 200) - 24, 96) : 34) }; };
  const curve = (x1: number, y1: number, x2: number, y2: number) => { const b = Math.max(36, Math.abs(x2 - x1) / 2); return `M${x1},${y1} C${x1 + b},${y1} ${x2 - b},${y2} ${x2},${y2}`; };
  const pathOf = (e: Edge) => { const A = out(e.from), B = into(e.to, e.from); return curve(A.x, A.y, B.x, B.y); };
  const size = useMemo(() => {
    let w = 900, h = 520;
    for (const k of keys) { const p = pos(k); w = Math.max(w, p.x + (WIDTH[kindOfKey(k)] ?? 220) + 80); h = Math.max(h, p.y + (heights[k] || 120) + 80); }
    return { w, h };
  }, [keys, pos, heights]);

  // ---------------------------------------------------------------- saving
  const saveSeries = (next: Series, doing: string, then?: () => void) => a.run(doing, async () => { onSaved(await api.saveSeries(next)); then?.(); reload(); });
  const saveRows = (next: ArcEpisode[], doing: string, count = false) => a.run(doing, async () => {
    let v = await api.saveSeason(id, { episodes: next });
    if (count && series.format.episode_count !== next.length) v = await api.saveSeries({ ...v.series, format: { ...v.series.format, episode_count: next.length } });
    onSaved(v);
    reload();
  });
  const setRow = (n: number, patch: Partial<ArcEpisode>) => saveRows(rows.map((r) => (r.n === n ? { ...r, ...patch } : r)), "Saving");
  // ---------------------------------------------------------------- pictures, filming, files
  const shown = (rel: string | undefined) => (rel ? `${api.file(id, rel)}?v=${rev}-${tick}` : "");
  const anyEp = rows.some((r) => r.n === ep) ? ep : rows[0]?.n ?? 1;
  /** Ask what a batch makes and costs. Nothing is made until the dialog is confirmed. */
  const quote = (n: number, scope: string, only?: string[]) => a.run("Working out what this makes and what it costs", async () => void setEst({ e: await api.estimate(id, n, scope, only), n, scope, only }));
  const make = () => {
    const c = est!;
    setEst(null);
    const film = c.scope === "shots", count = c.e.jobs.length;
    a.run(film ? `Filming ${count} clip${count === 1 ? "" : "s"}. This can take a few minutes each` : `Drawing ${count} picture${count === 1 ? "" : "s"}`, async () => {
      const x = await api.post(id, c.n, "generate", { scope: c.scope, only: c.only, token: c.e.token });
      onSaved(await api.series(id));
      reload();
      const all = x.results ?? [], bad = all.filter((r) => !r.ok);
      return bad.length ? `${all.length - bad.length} made, ${bad.length} failed: ${bad[0].error}` : `${all.length} made.`;
    });
  };
  const addPic = (kind: "char" | "place", key: string, f: File, viewNo = 0) => {
    if (!isPictureFile(f)) return a.setError("That file is not a PNG, JPG or WebP picture.");
    a.run("Adding the picture", async () => { onSaved(await api.addPicture(id, kind, key, f, viewNo)); reload(); return "Picture added."; });
  };
  const addFrame = (n: number, shot: number, f: File) => {
    if (!isPictureFile(f)) return a.setError("That file is not a PNG, JPG or WebP picture.");
    a.run("Adding the picture", async () => { await api.addFrame(id, n, shot, f); reload(); return `Picture added to shot ${shot}.`; });
  };
  const planViews = (kind: "char" | "place", key: string) => a.run("Planning the extra views", async () => {
    const v = await (kind === "char" ? api.generateRefSet(id, key) : api.generatePlaceSet(id, key));
    onSaved(v);
    reload();
    return `Views planned${v.by ? ` by ${v.by}` : ""}. Draw them, or add your own pictures.`;
  });
  const exportFile = () => a.run("Packing the series into one file", async () => savedAs((await api.exportSeries(id)).file));
  const importFile = (f: File) => {
    if (!isSeriesFile(f)) return a.setError("Choose a file made by Export series (.zip), or a series file from the phone app (.json).");
    a.run("Opening the series file", async () => {
      const r = await api.importSeries(f);
      onImported(r.id);
      return `${r.title} was added as a new series${r.from === "phone" ? ", without pictures: the phone's file carries the words only" : ""}.`;
    });
  };
  /** A file dropped on a box: a picture becomes that person's or place's main picture, a series file is opened. */
  const dropOn = (key: string, f: File | undefined) => {
    setFileOver("");
    if (!f || a.busy) return;
    if (isSeriesFile(f)) return importFile(f);
    const kind = kindOfKey(key);
    if (kind === "person") return addPic("char", key.slice(7), f);
    if (kind === "place") return addPic("place", key.slice(6), f);
    a.setError("Drop a picture on a person or a place. For one shot, drop it on that shot's frame on the right.");
  };
  const sendToVideo = (episodes: number[], replace = false) => a.run("Opening LahLah Video", async () => {
    const r = await api.openInVideo(id, episodes, replace);
    if (!r.opened) {
      ask({ text: `LahLah Video has “${r.replaces || "Untitled"}” open. Replace it with ${series.title}?`, label: "Replace", yes: () => void sendToVideo(episodes, true) });
      return "";
    }
    reload();
    return `“${r.title}” is open in LahLah Video.${r.notes.length ? ` ${r.notes.slice(0, 2).join(" ")}` : ""}`;
  });

  const setPerson = (cid: string, patch: Partial<Character>) => saveSeries({ ...series, characters: people.map((c) => (c.id === cid ? { ...c, ...patch } : c)) }, "Saving");
  const setPlace = (lid: string, patch: Partial<Location>) => saveSeries({ ...series, locations: places.map((l) => (l.id === lid ? { ...l, ...patch } : l)) }, "Saving");
  const freeId = (base: string, taken: string[]) => { let i = taken.length + 1; while (taken.includes(`${base}-${i}`)) i++; return `${base}-${i}`; };

  const addEpisode = () => {
    const last = rows[rows.length - 1];
    const n = rows.length + 1;
    saveRows([...rows, { n, title: "", hook: "", turn: "", cliffhanger: "", stakes: last?.stakes ?? 1, open_question: "", payoff: "", status: "planned" }], `Adding ${unitWord} ${n}`, true).then(() => { setSel(`ep:${n}`); onSelect(n); });
  };
  const addPerson = () => {
    const cid = freeId("person", people.map((c) => c.id));
    saveSeries({ ...series, characters: [...people, { id: cid, role: "other", name: "", want: "", obstacle: "", flaw: "", look: "", noun: "person", identity: [], first_line: "", aliases: [], reference_image: "", voice: { direction: "" } }] }, "Adding a person", () => setSel(`person:${cid}`));
  };
  const addPlace = () => {
    const lid = freeId("place", places.map((l) => l.id));
    saveSeries({ ...series, locations: [...places, { id: lid, name: "", description: "", lighting: "", keywords: [], backplate: "" }] }, "Adding a place", () => setSel(`place:${lid}`));
  };
  const removeBox = (key: string) => {
    const k = kindOfKey(key), rest = key.slice(k.length + 1);
    if (k === "person") {
      const c = people.find((x) => x.id === rest);
      if (list.some((e) => e.shots.some((s) => s.character === rest))) return a.setError(`${c?.name || "This person"} is in shots that are already written. Take them out of those shots first.`);
      ask({ text: `Remove ${c?.name || "this person"} from the series? Their pictures stay in the series folder.`, label: "Remove", yes: () => saveSeries({ ...series, characters: people.filter((x) => x.id !== rest) }, "Removing", () => setSel("story")) });
    } else if (k === "place") {
      const l = places.find((x) => x.id === rest);
      if (list.some((e) => e.shots.some((s) => s.place === rest))) return a.setError(`${l?.name || "This place"} is in shots that are already written. Change those shots first.`);
      ask({ text: `Remove ${l?.name || "this place"} from the series? Its pictures stay in the series folder.`, label: "Remove", yes: () => saveSeries({ ...series, locations: places.filter((x) => x.id !== rest) }, "Removing", () => setSel("story")) });
    } else if (k === "ep") {
      const n = Number(rest), e = list.find((x) => x.n === n);
      if (n !== rows.length) return a.setError(`Only the last ${unitWord} can be removed, so the numbers of the others do not change.`);
      if (e && e.steps.some((s) => s.have > 0)) return a.setError(`${unit} ${n} already has writing or pictures. This app does not delete written work: remove its folder yourself if you are sure.`);
      ask({ text: `Remove ${unitWord} ${n} from the plan?`, label: "Remove", yes: () => saveRows(rows.slice(0, -1), "Removing", true).then(() => { setSel(`ep:${Math.max(1, n - 1)}`); onSelect(Math.max(1, n - 1)); }) });
    }
  };

  /** A line was drawn from one box to another. */
  const connect = (from: string, to: string) => {
    const fk = kindOfKey(from), tk = kindOfKey(to);
    if (from === to) return;
    if ((fk === "person" || fk === "place") && tk === "ep") {
      const n = Number(to.slice(3)), item = from.slice(fk.length + 1), field = fk === "person" ? "cast" : "places";
      const row = rows.find((r) => r.n === n);
      if (!row) return;
      if ((list.find((e) => e.n === n)?.[field] ?? []).includes(item)) return a.setNote(`Already in ${unitWord} ${n}.`);
      return void setRow(n, { [field]: [...(row[field] ?? []), item] });
    }
    if (fk === "ep" && tk === "ep") {
      const a1 = Number(from.slice(3)), b1 = Number(to.slice(3));
      if (a1 === b1 + 1) return a.setNote(`${unit} ${a1} already comes after ${unitWord} ${b1}.`);
      // Only the episodes between the two change their numbers.
      const lo = a1 > b1 ? b1 + 1 : a1, hi = a1 > b1 ? a1 : b1;
      const written = list.filter((e) => e.n >= lo && e.n <= hi && e.steps.some((s) => s.have > 0));
      if (written.length) return a.setError(`${unit} ${written[0].n} is already written, so it keeps its number. You can reorder the ${unitWord}s that are still only planned.`);
      const order = rows.filter((r) => r.n !== a1);
      order.splice(order.findIndex((r) => r.n === b1) + 1, 0, rows.find((r) => r.n === a1)!);
      return void saveRows(order, `Moving ${unitWord} ${a1} after ${unitWord} ${b1}`).then(() => { setSaved((cur) => Object.fromEntries(Object.entries(cur).filter(([k]) => !k.startsWith("ep:")))); persist((cur) => Object.fromEntries(Object.entries(cur).filter(([k]) => !k.startsWith("ep:")))); });
    }
    a.setNote(fk === "ep" ? `Drop it on another ${unitWord} to move this one after it.` : `Drop it on ${unit === "Episode" ? "an episode" : "a video"}.`);
  };
  const removeEdge = (e: Edge) => {
    const fk = kindOfKey(e.from), n = Number(e.to.slice(3)), item = e.from.slice(fk.length + 1), field = fk === "person" ? "cast" : "places";
    const row = rows.find((r) => r.n === n);
    setEdge(null);
    if (row) setRow(n, { [field]: (row[field] ?? []).filter((x) => x !== item) });
  };

  // ---------------------------------------------------------------- the canvas: move, join, zoom
  const persist = (change: (cur: StudioLayout) => StudioLayout) => setSaved((cur) => { const next = change(cur); api.saveLayout(id, next).catch(() => undefined); return next; });
  const point = (e: { clientX: number; clientY: number }) => { const r = canvas.current!.getBoundingClientRect(); return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale }; };
  const startMove = (key: string, e: RPointerEvent<HTMLElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest("button, a, input, select, textarea, .st-dot")) return;
    const start = { x: e.clientX, y: e.clientY }, from = pos(key);
    let far = false;
    const move = (m: PointerEvent) => {
      const dx = (m.clientX - start.x) / scale, dy = (m.clientY - start.y) / scale;
      if (!far && Math.hypot(dx, dy) < 4) return;
      far = true;
      setMoved({ [key]: { x: Math.max(0, Math.round(from.x + dx)), y: Math.max(0, Math.round(from.y + dy)) } });
    };
    const up = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setMoved((m) => { if (m[key]) persist((cur) => ({ ...cur, [key]: m[key] })); return {}; });
      if (!far) choose(key);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const choose = (key: string) => {
    setSel(key);
    setEdge(null);
    if (kindOfKey(key) === "ep") onSelect(Number(key.slice(3)));
  };
  const under = (m: { clientX: number; clientY: number }) => { for (const el of document.elementsFromPoint(m.clientX, m.clientY)) { const hit = (el.closest("[data-box]") as HTMLElement | null)?.dataset.box; if (hit) return hit; } return ""; };
  const startWire = (from: string, e: RPointerEvent<HTMLElement>) => {
    e.stopPropagation();
    e.preventDefault();
    const p = point(e);
    setWire({ from, x: p.x, y: p.y, over: "" });
    const move = (m: PointerEvent) => { const q = point(m); setWire({ from, x: q.x, y: q.y, over: under(m) }); };
    const up = (m: PointerEvent) => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      setWire(null);
      const to = under(m);
      if (to) connect(from, to);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const pan = (e: RPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || (e.target as HTMLElement).closest("[data-box], button, .st-edge-hit, .st-tools, .st-zoom")) return;
    const el = scroll.current!, start = { x: e.clientX, y: e.clientY, left: el.scrollLeft, top: el.scrollTop };
    setEdge(null);
    el.classList.add("dragging");
    const move = (m: PointerEvent) => { el.scrollLeft = start.left - (m.clientX - start.x); el.scrollTop = start.top - (m.clientY - start.y); };
    const up = () => { window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); el.classList.remove("dragging"); };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  };
  const zoom = (to: number) => setScale(Math.max(0.25, Math.min(1.4, Math.round(to * 20) / 20)));
  const fit = () => { const el = scroll.current; if (!el) return; zoom(Math.floor(Math.min((el.clientWidth - 24) / size.w, (el.clientHeight - 24) / size.h) * 20) / 20); el.scrollTo({ left: 0, top: 0 }); };
  const tidyUp = () => persist(() => ({}));
  useEffect(() => {
    const el = scroll.current;
    if (!el) return;
    const wheel = (e: WheelEvent) => { if (!e.ctrlKey && !e.metaKey) return; e.preventDefault(); setScale((s) => Math.max(0.25, Math.min(1.4, Math.round((s - Math.sign(e.deltaY) * 0.05) * 20) / 20))); };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  }, []);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, select")) return;
      if ((e.key === "Delete" || e.key === "Backspace") && edge?.kind === "planned") removeEdge(edge);
      if (e.key === "Escape") setEdge(null);
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });

  // ---------------------------------------------------------------- running a step
  const runStep = (n: number, s: FlowStep) => {
    const run = RUN[s.id];
    if (!run) return onGo({ tab: s.tab, ep: n });
    const go = () => a.run(run[1], async () => { await api.post(id, n, run[0]); onSaved(await api.series(id)); reload(); return `${s.label} of ${unitWord} ${n}: done.`; });
    if (s.have > 0) ask({ text: `${unit} ${n} already has ${s.id === "outline" ? "an outline" : `its ${s.label.toLowerCase()}`}. Write it again? The one there now is replaced.`, yes: go });
    else go();
  };
  const runAll = (e: FlowEpisode) => a.run("", async () => {
    const todo = e.steps.filter((s) => RUN[s.id] && !s.done);
    try {
      for (let i = 0; i < todo.length; i++) { a.setNote(`${RUN[todo[i].id][1]} (${i + 1} of ${todo.length})…`); await api.post(id, e.n, RUN[todo[i].id][0]); }
    } finally {
      onSaved(await api.series(id));
      reload();
    }
    return `${unit} ${e.n}: ${todo.length} step${todo.length === 1 ? "" : "s"} written.`;
  });
  const saveShots = (n: number, shots: Shot[], doing = "Saving the shots") => a.run(doing, async () => { const x = await api.put(id, n, "shots", retime(shots)); setDetail(x); reload(); return x.forced_to_editor?.length ? "Saved. A shot with words on screen is now made in the editor." : "Saved."; });

  const gateOf = (n: number): GateShot[] => data?.gate[String(n)] ?? [];
  const gateAll = gateCount(list.flatMap((e) => gateOf(e.n)));
  const clipsAll = list.reduce((t, e) => { const c = data?.clips[String(e.n)]; return { kept: t.kept + (c?.kept ?? 0), turned_down: t.turned_down + (c?.turned_down ?? 0), waiting: t.waiting + (c?.waiting ?? 0) }; }, { kept: 0, turned_down: 0, waiting: 0 });
  const gateList = (n: number, shots: GateShot[]) => (
    <ul className="st-gate">
      {shots.map((g) => (
        <li key={g.shot} className={g.verdict}>
          <b>Shot {g.shot} <span className={`tag g-${g.verdict}`}>{GATE_WORDS[g.verdict]}</span></b>
          {g.risks.map((r, i) => <p key={i}>{r.text} <em>{r.fix}</em></p>)}
        </li>
      ))}
      {!shots.length && <li className="muted">Nothing to film yet in {unitWord} {n}.</li>}
    </ul>
  );
  const genre = genreOf(series.genre);
  const hot = (key: string) => wire && wire.over === key && wire.from !== key;
  const linked = (e: Edge) => e.from === sel || e.to === sel;
  const dot = (key: string, label: string) => <span className="st-dot out" role="button" aria-label={label} title={label} onPointerDown={(e) => startWire(key, e)} />;
  const box = (key: string, cls: string, i: number, children: ReactNode, style: CSSProperties = {}) => {
    const p = pos(key);
    return (
      <div key={key} ref={node(key)} data-box={key} className={`st-box ${cls}${sel === key ? " on" : ""}${hot(key) || fileOver === key ? " drop" : ""}${moved[key] ? " moving" : ""}`} style={{ left: p.x, top: p.y, width: WIDTH[kindOfKey(key)], "--i": Math.min(i, 16), ...style } as CSSProperties} onPointerDown={(e) => startMove(key, e)} onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); e.stopPropagation(); if (fileOver !== key) setFileOver(key); } }} onDragLeave={() => setFileOver("")} onDrop={(e) => { e.preventDefault(); e.stopPropagation(); dropOn(key, e.dataTransfer.files[0]); }} tabIndex={0} onKeyDown={(e) => e.key === "Enter" && e.target === e.currentTarget && choose(key)}>
        {children}
      </div>
    );
  };

  return (
    <div className="view stpage">
      <header className="view-head">
        <div>
          <h2>Studio</h2>
          <p className="muted">Drag a box to move it. Click one to edit it on the right. Drag from the dot on a person or a place to {unit === "Episode" ? "an episode" : "a video"} to put them in it. Drop a picture on a person or a place to add it.</p>
        </div>
        <div className="st-tools" role="toolbar" aria-label="Add to the canvas">
            <button onClick={addEpisode} disabled={!!a.busy}><Icon name="episodes" size={14} /> Add {unitWord}</button>
            <button onClick={addPerson} disabled={!!a.busy}><Icon name="characters" size={14} /> Add person</button>
            <button onClick={addPlace} disabled={!!a.busy}><Icon name="locations" size={14} /> Add place</button>
            <button onClick={tidyUp} title="Put every box back in a tidy order">Tidy up</button>
            <button onClick={exportFile} disabled={!!a.busy} title="Save the whole series as one file in Downloads, to keep or to move to another computer">Export series</button>
            <label className={`button${a.busy ? " off" : ""}`} title="Open a file made by Export series, or a series file from the phone app. It becomes a new series.">
              Import series
              <input type="file" accept=".zip,.json,application/zip,application/json" hidden disabled={!!a.busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) importFile(f); e.target.value = ""; }} />
            </label>
        </div>
      </header>
      <Status a={a} />
      {est && <CostDialog est={est.e} onCancel={() => setEst(null)} onConfirm={make} />}

      <div className="st-wrap">
        <div className="st-stage">
          <div className="st-zoom" role="group" aria-label="Zoom">
            <button onClick={() => zoom(scale - 0.1)} aria-label="Zoom out">−</button>
            <button onClick={() => zoom(1)} aria-label="Actual size">{Math.round(scale * 100)}%</button>
            <button onClick={() => zoom(scale + 0.1)} aria-label="Zoom in">+</button>
            <button onClick={fit}>Fit</button>
          </div>
          <div className="st-scroll" ref={scroll} onPointerDown={pan} onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) e.preventDefault(); }} onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f && isSeriesFile(f)) importFile(f); else if (f) a.setError("Drop a picture on a person or a place. A series file (.zip) can be dropped anywhere."); }}>
            <div style={{ width: size.w * scale, height: size.h * scale, position: "relative" }}>
              <div className={`st-canvas${wire ? " wiring" : ""}`} ref={canvas} style={{ width: size.w, height: size.h, transform: `scale(${scale})` }}>
                <svg className="st-edges" width={size.w} height={size.h}>
                  {edges.map((e) => {
                    const d = pathOf(e), on = edge?.from === e.from && edge.to === e.to;
                    return (
                      <g key={`${e.from}>${e.to}`} className={`st-edge ${e.kind}${e.live ? " live" : ""}${linked(e) ? " near" : ""}${on ? " on" : ""}`}>
                        <path d={d} />
                        {e.kind !== "line" && <path className="st-edge-hit" d={d} onClick={() => setEdge(e)}><title>{e.kind === "planned" ? "Planned by you. Click, then Remove." : "In the shots of this episode."}</title></path>}
                      </g>
                    );
                  })}
                  {wire && (() => { const A = out(wire.from); return <path className="st-wire" d={curve(A.x, A.y, wire.x, wire.y)} />; })()}
                </svg>
                {edge && (() => { const A = out(edge.from), B = into(edge.to, edge.from); return (
                  <div className="st-edge-menu" style={{ left: (A.x + B.x) / 2, top: (A.y + B.y) / 2 }}>
                    {edge.kind === "planned" ? <button onClick={() => removeEdge(edge)}>Remove</button> : <span>In the shots. Change the shot to remove it.</span>}
                  </div>
                ); })()}

                {box("story", "story", 0, <>
                  <span className="node-kind"><Icon name="scripts" size={14} /> Story</span>
                  <b className="node-title">{series.title}</b>
                  {series.genre && <span className="tag genre">{series.genre}</span>}
                  <span className="st-clamp">{series.logline.text || series.brief || "Click to write the story in one sentence."}</span>
                  <span className="muted small-line">{rows.length} {unitWord}{rows.length === 1 ? "" : "s"} · {series.format.episode_length_sec} s · {series.format.aspect_ratio}</span>
                  <span className="st-dot out fixed" aria-hidden="true" />
                </>, { "--hue": genre?.hue ?? 18 } as CSSProperties)}

                {people.map((c, i) => box(`person:${c.id}`, "chip", i + 1, <>
                  <Face seriesId={id} c={c} size={38} />
                  <span className="st-chip-text"><b>{c.name || "New person"}</b><small>{c.role}</small></span>
                  {dot(`person:${c.id}`, `Drag to ${unit === "Episode" ? "an episode" : "a video"} to put ${c.name || "this person"} in it`)}
                </>))}
                {places.map((l, i) => box(`place:${l.id}`, "chip", i + 1 + people.length, <>
                  <Spot seriesId={id} l={l} />
                  <span className="st-chip-text"><b>{l.name || "New place"}</b><small>{l.lighting || "Place"}</small></span>
                  {dot(`place:${l.id}`, `Drag to ${unit === "Episode" ? "an episode" : "a video"} to set it in ${l.name || "this place"}`)}
                </>))}

                {list.map((e, i) => {
                  const frames = e.shots.filter((s) => s.frame).slice(0, 3);
                  const p = flowProgress(e);
                  const next = e.steps.find((s) => s.id === e.next);
                  return box(`ep:${e.n}`, `ep${p >= 1 ? " complete" : ""}`, i + 3, <>
                    <span className="st-dot in" aria-hidden="true" />
                    <header>
                      <span className="ep-n">{unit === "Video" ? "VIDEO" : "EP"} {e.n}</span>
                      <span className={`tag st-${e.status}`}>{STATUS_WORD[e.status] ?? e.status}</span>
                      <span className="spacer" />
                      <Ring value={p} />
                    </header>
                    <b className="node-title">{e.title || "Untitled"}</b>
                    <div className={`thumbs n${frames.length}`}>
                      {frames.map((s) => <img key={s.shot} src={api.file(id, s.frame)} alt="" loading="lazy" draggable={false} />)}
                      {!frames.length && <span className="thumb-none" style={{ "--hue": (genre?.hue ?? 18) + e.n * 9 } as CSSProperties}>{e.hook || "Click to plan this one"}</span>}
                    </div>
                    <div className="ep-sets">
                      <span className="faces">{e.cast.map((cid) => people.find((c) => c.id === cid)).filter((c): c is Character => !!c).map((c) => <Face key={c.id} seriesId={id} c={c} size={26} />)}</span>
                      <span className="spots">{e.places.map((lid) => places.find((l) => l.id === lid)).filter((l): l is Location => !!l).map((l) => <span key={l.id} className="spot" title={l.name}><Spot seriesId={id} l={l} />{l.name}</span>)}</span>
                      {!e.cast.length && !e.places.length && <span className="muted small-line">Drag a person or a place here.</span>}
                    </div>
                    {isDrama(series) && <div className="tension" role="img" aria-label={`Tension ${e.stakes} of 5`}>{[1, 2, 3, 4, 5].map((k) => <i key={k} className={k <= e.stakes ? "on" : ""} />)}<small>Tension {e.stakes}</small></div>}
                    <div className="pips" role="img" aria-label={e.steps.map((s) => `${s.label}: ${s.done ? "done" : s.have ? "started" : "to do"}`).join(", ")}>
                      {e.steps.map((s) => <i key={s.id} className={stepState(s)} title={`${s.label}: ${s.of > 1 ? `${s.have} of ${s.of}` : s.done ? "done" : "to do"}`} />)}
                    </div>
                    {gateOf(e.n).length > 0 && (() => { const g = gateCount(gateOf(e.n)); return <span className="st-gate-line" title="The check before filming"><i className="g-go" />{g.go} ready{g.fix > 0 && <><i className="g-fix" />{g.fix} to fix</>}{g.route > 0 && <><i className="g-route" />{g.route} another way</>}</span>; })()}
                    <button className="ep-next" disabled={!!a.busy} onClick={() => (next && RUN[next.id] ? runStep(e.n, next) : onGo({ tab: next?.tab ?? "post", ep: e.n }))}>{next ? (RUN[next.id] ? `Write: ${next.label}` : `Next: ${next.label}`) : "Open the edit"} <span aria-hidden="true">{next && RUN[next.id] ? "▶" : "→"}</span></button>
                    {dot(`ep:${e.n}`, `Drag onto another ${unitWord} to move this one after it`)}
                  </>);
                })}

                {box("gate", `stage gate${gateAll.fix + gateAll.route ? " warn" : gateAll.go ? " ok" : ""}`, 5, <>
                  <span className="st-dot in" aria-hidden="true" />
                  <span className="node-kind"><Icon name="check" size={14} /> Check before filming</span>
                  <b className="node-title">{gateAll.go + gateAll.fix + gateAll.route ? `${gateAll.go} of ${gateAll.go + gateAll.fix + gateAll.route} shots ready` : "No shots to check yet"}</b>
                  <span className="st-gate-line"><i className="g-go" />{gateAll.go} ready<i className="g-fix" />{gateAll.fix} to fix<i className="g-route" />{gateAll.route} another way</span>
                  <span className="muted small-line">Risky shots are caught here, before a credit is spent.</span>
                  <span className="st-dot out fixed" aria-hidden="true" />
                </>)}
                {box("film", "stage", 6, <>
                  <span className="st-dot in" aria-hidden="true" />
                  <span className="node-kind"><Icon name="film" size={14} /> 2 Production</span>
                  <b className="node-title">Film the shots</b>
                  <span className="muted">{(() => { const have = list.reduce((t, e) => t + (e.steps.find((s) => s.id === "film")?.have ?? 0), 0), of = list.reduce((t, e) => t + (e.steps.find((s) => s.id === "film")?.of ?? 0), 0); return of ? `${have} of ${of} clips are in.` : "Clips are counted once the shots are written."; })()}</span>
                  <span className="st-dot out fixed" aria-hidden="true" />
                </>)}
                {box("review", "stage", 7, <>
                  <span className="st-dot in" aria-hidden="true" />
                  <span className="node-kind"><Icon name="storyboard" size={14} /> Check each clip</span>
                  <b className="node-title">{clipsAll.kept} kept · {clipsAll.turned_down} turned down</b>
                  <span className="muted">{clipsAll.waiting ? `${clipsAll.waiting} clip${clipsAll.waiting === 1 ? "" : "s"} waiting for your verdict.` : "Say what each clip got right or wrong. The next try learns from it."}</span>
                  <span className="st-dot out fixed" aria-hidden="true" />
                </>)}
                {box("video", `stage${video?.running ? " ok" : ""}`, 8, <>
                  <span className="st-dot in" aria-hidden="true" />
                  <span className="node-kind"><Icon name="post" size={14} /> 3 Post-Production</span>
                  <b className="node-title">LahLah Video</b>
                  <span className={`tag${video?.running ? " ok" : video && !video.installed ? " bad" : ""}`}>{!video ? "Checking…" : video.running ? "Open and ready" : video.installed ? "Installed" : "Not installed yet"}</span>
                  <span className="st-dot out fixed" aria-hidden="true" />
                </>)}
                {box("publish", "stage", 9, <>
                  <span className="st-dot in" aria-hidden="true" />
                  <span className="node-kind"><Icon name="export" size={14} /> Publish</span>
                  <b className="node-title">YouTube, TikTok, Instagram</b>
                  <span className="muted">Share from LahLah Video, with each platform's AI label on.</span>
                </>)}
              </div>
            </div>
          </div>
        </div>

        <aside className="st-panel" aria-label="Edit the chosen box">
          {sel === "story" && (
            <>
              <h3>Story</h3>
              <Edit label="Title" value={series.title} onSave={(v) => v.trim() && saveSeries({ ...series, title: v.trim(), format: { ...series.format, series_title: v.trim() } }, "Saving")} />
              <Edit label="Genre" value={series.genre ?? ""} onSave={(v) => saveSeries({ ...series, genre: v }, "Saving")} placeholder="Revenge, office romance…" />
              <Edit label="The story in one sentence" rows={4} value={series.logline.text} onSave={(v) => saveSeries({ ...series, logline: { ...series.logline, text: v } }, "Saving")} hint="When something happens, someone must do something before a deadline, or lose something." />
              {isDrama(series) && <Edit label="The question the last episode answers" rows={2} value={series.series_question} onSave={(v) => saveSeries({ ...series, series_question: v }, "Saving")} />}
              <button className="ghost" onClick={() => onGo({ tab: "episodes", sub: "bible" })}>Open Story and characters</button>
            </>
          )}
          {selKind === "person" && (() => {
            const c = people.find((x) => `person:${x.id}` === sel);
            if (!c) return <p className="muted">Choose a box.</p>;
            return (
              <>
                <h3>{c.name || "New person"}</h3>
                <Edit label="Name" value={c.name} onSave={(v) => setPerson(c.id, { name: v })} />
                <Pick label="Part in the story" value={c.role} options={[["lead", "Lead"], ["opponent", "Opponent"], ["ally", "Ally"], ["other", "Other"]]} onSave={(v) => setPerson(c.id, { role: v as Character["role"] })} />
                <Edit label="Wants" value={c.want} rows={2} onSave={(v) => setPerson(c.id, { want: v })} />
                <Edit label="What is in the way" value={c.obstacle} rows={2} onSave={(v) => setPerson(c.id, { obstacle: v })} />
                <Edit label="Weakness" value={c.flaw} onSave={(v) => setPerson(c.id, { flaw: v })} />
                <Edit label="Look" value={c.look} rows={3} onSave={(v) => setPerson(c.id, { look: v })} hint="Age, hair, clothes and one thing they always carry." />
                <p className="muted small-line">In {list.filter((e) => e.cast.includes(c.id)).length} of {list.length} {unitWord}s.</p>
                {(data?.looks[c.id] ?? []).some((x) => x.look_change || x.has) && (<><h4>What changes along the way</h4><ul className="st-gate">{(data?.looks[c.id] ?? []).filter((x) => x.look_change || x.has).map((x) => <li key={x.episode}><b>After {unitWord} {x.episode}</b><p>{[x.look_change && `Look: ${x.look_change}`, x.has && `Has: ${x.has}`].filter(Boolean).join(". ")}</p></li>)}</ul></>)}
                <h4>Character set</h4>
                <div className="st-tiles">
                  <Tile wide label="Sheet: front, back, face" src={shown(c.reference_image)} busy={!!a.busy} onFile={(f) => addPic("char", c.id, f)} />
                  {(c.reference_set ?? []).map((v, i) => <Tile key={v.view} label={v.view} src={shown(v.image)} busy={!!a.busy} onFile={(f) => addPic("char", c.id, f, i + 1)} />)}
                </div>
                <div className="st-row">
                  <button className={c.reference_image ? "ghost small" : "primary"} disabled={!!a.busy || !c.look.trim()} title={c.look.trim() ? "" : "Write the look first"} onClick={() => quote(anyEp, "refs", [`char-${c.id}`])}>{c.reference_image ? "Draw the sheet again" : "Draw the sheet"}</button>
                  <button className="ghost small" disabled={!!a.busy || !c.look.trim()} onClick={() => planViews("char", c.id)}>{c.reference_set?.length ? "Plan the views again" : "Plan extra views"}</button>
                  {!!c.reference_set?.length && <button className="ghost small" disabled={!!a.busy} onClick={() => quote(anyEp, "views", [`char-${c.id}`])}>Draw the extra views</button>}
                </div>
                <p className="muted small-line">Click a tile or drop a picture on it to use your own. Every prompt for {c.name || "this person"} attaches the sheet.</p>
                <div className="st-row"><button className="ghost" onClick={() => onGo({ tab: "characters" })}>Open Character Set</button><button className="ghost danger" onClick={() => removeBox(sel)}>Remove</button></div>
              </>
            );
          })()}
          {selKind === "place" && (() => {
            const l = places.find((x) => `place:${x.id}` === sel);
            if (!l) return <p className="muted">Choose a box.</p>;
            return (
              <>
                <h3>{l.name || "New place"}</h3>
                <Edit label="Name" value={l.name} onSave={(v) => setPlace(l.id, { name: v })} />
                <Edit label="What it looks like, empty" value={l.description} rows={4} onSave={(v) => setPlace(l.id, { description: v })} hint="No people and no signs you can read." />
                <Edit label="Light" value={l.lighting} rows={2} onSave={(v) => setPlace(l.id, { lighting: v })} />
                <p className="muted small-line">In {list.filter((e) => e.places.includes(l.id)).length} of {list.length} {unitWord}s.</p>
                <h4>Location set</h4>
                <div className="st-tiles">
                  <Tile wide label="The place, empty" src={shown(l.backplate)} busy={!!a.busy} onFile={(f) => addPic("place", l.id, f)} />
                  {(l.reference_set ?? []).map((v, i) => <Tile key={v.view} label={v.view} src={shown(v.image)} busy={!!a.busy} onFile={(f) => addPic("place", l.id, f, i + 1)} />)}
                </div>
                <div className="st-row">
                  <button className={l.backplate ? "ghost small" : "primary"} disabled={!!a.busy || !l.description.trim()} title={l.description.trim() ? "" : "Say what the place looks like first"} onClick={() => quote(anyEp, "refs", [`bg-${l.id}`])}>{l.backplate ? "Draw the place again" : "Draw the place"}</button>
                  <button className="ghost small" disabled={!!a.busy || !l.description.trim()} onClick={() => planViews("place", l.id)}>{l.reference_set?.length ? "Plan the views again" : "Plan other sides"}</button>
                  {!!l.reference_set?.length && <button className="ghost small" disabled={!!a.busy} onClick={() => quote(anyEp, "views", [`bg-${l.id}`])}>Draw the other sides</button>}
                </div>
                <p className="muted small-line">Click a tile or drop a picture on it to use your own. Every shot filmed here attaches the place.</p>
                <div className="st-row"><button className="ghost" onClick={() => onGo({ tab: "locations" })}>Open Location Set</button><button className="ghost danger" onClick={() => removeBox(sel)}>Remove</button></div>
              </>
            );
          })()}
          {selKind === "ep" && (() => {
            const row = rows.find((r) => r.n === selEp), e = list.find((x) => x.n === selEp);
            if (!row || !e) return <p className="muted">Choose a box.</p>;
            const shots = detail?.episode.n === selEp ? detail.episode.shots : [];
            const fixed = !!detail && (detail.episode.log.length > 0 || detail.episode.storyboard.some((p) => p.image));
            const setShot = (i: number, patch: Partial<Shot>) => saveShots(selEp, shots.map((s, k) => (k === i ? { ...s, ...patch } : s)));
            const moveShot = (i: number, by: number) => { const next = [...shots]; const [s] = next.splice(i, 1); next.splice(i + by, 0, s); const lens = next.map((x) => x.end_sec - x.start_sec); let t = 0; saveShots(selEp, next.map((x, k) => ({ ...x, start_sec: t, end_sec: (t += lens[k]) })), "Moving the shot"); };
            return (
              <>
                <h3>{unit} {row.n}</h3>
                <Edit label="Title" value={row.title} onSave={(v) => setRow(row.n, { title: v })} />
                <Edit label="First image" value={row.hook} rows={2} onSave={(v) => setRow(row.n, { hook: v })} hint="What stops the viewer in the first seconds." />
                <Edit label="Surprise" value={row.turn} rows={2} onSave={(v) => setRow(row.n, { turn: v })} />
                <Edit label="Ending" value={row.cliffhanger} rows={2} onSave={(v) => setRow(row.n, { cliffhanger: v })} />
                {isDrama(series) && <Edit label="Question the viewer is left with" value={row.open_question} onSave={(v) => setRow(row.n, { open_question: v })} hint="End it with a question mark." />}
                {isDrama(series) && <Pick label="Tension" value={String(row.stakes)} options={[1, 2, 3, 4, 5].map((k) => [String(k), `${k} of 5`])} onSave={(v) => setRow(row.n, { stakes: Number(v) })} />}

                <h4>Steps</h4>
                <ol className="st-steps">
                  {e.steps.map((s) => (
                    <li key={s.id} className={stepState(s)}>
                      <span className="n">{s.done ? "✓" : ""}</span>
                      <span className="what"><b>{s.label}</b><small>{s.of > 1 ? `${s.have} of ${s.of}` : s.done ? "Done" : "To do"}</small></span>
                      {RUN[s.id] && <button className="ghost small" disabled={!!a.busy} onClick={() => runStep(e.n, s)}>{s.have ? "Again" : "Write"}</button>}
                      <button className="ghost small" onClick={() => onGo({ tab: s.tab, ep: e.n })}>Open</button>
                    </li>
                  ))}
                </ol>
                <button className="primary" disabled={!!a.busy || !e.steps.some((s) => RUN[s.id] && !s.done)} onClick={() => runAll(e)}>Write every missing step</button>

                {gateOf(selEp).length > 0 && (<><h4>Before filming</h4>{gateOf(selEp).every((g) => g.verdict === "go") ? <p className="small-line st-allgo">Every shot is ready to film.</p> : gateList(selEp, gateOf(selEp).filter((g) => g.verdict !== "go"))}</>)}
                {shots.length > 0 && (() => {
                  const board = detail?.episode.n === selEp ? detail.episode.storyboard : [];
                  const scenes = scenesOf(shots, places);
                  const drawn = board.filter((b) => b.image).length;
                  return (
                    <>
                      <h4>Scene set and storyboard <span className="muted">{scenes.length} scene{scenes.length === 1 ? "" : "s"}, {drawn} of {shots.length} frames</span></h4>
                      {scenes.map((sc) => (
                        <div className="st-scene" key={sc.scene}>
                          <div className="st-scene-head">
                            {sc.location?.backplate && <img src={shown(sc.location.backplate)} alt="" loading="lazy" />}
                            <span><b>Scene {sc.scene}: {sc.location?.name ?? "No place chosen"}</b><small>{sc.end_sec - sc.start_sec} s · shots {sc.shots[0].shot}{sc.shots.length > 1 ? ` to ${sc.shots[sc.shots.length - 1].shot}` : ""}</small></span>
                            {sc.location && <button className="ghost small" onClick={() => choose(`place:${sc.location!.id}`)}>Place</button>}
                          </div>
                          <div className="st-tiles frames">
                            {sc.shots.map((sh) => <Tile key={sh.shot} label={`${sh.shot} · ${framingWord(sh.framing)}`} src={shown(board.find((b) => b.shot === sh.shot)?.image)} busy={!!a.busy} onFile={(f) => addFrame(selEp, sh.shot, f)} />)}
                          </div>
                        </div>
                      ))}
                      <div className="st-row">
                        {board.length === 0
                          ? <button className="primary" disabled={!!a.busy} onClick={() => { const st = e.steps.find((x) => x.id === "storyboard"); if (st) runStep(e.n, st); }}>Plan the storyboard</button>
                          : <button className={drawn < shots.length ? "primary" : "ghost small"} disabled={!!a.busy} onClick={() => quote(selEp, "board")}>{drawn ? "Draw the missing frames" : "Draw the frames"}</button>}
                        <button className="ghost small" onClick={() => onGo({ tab: "storyboard", ep: e.n })}>Open Storyboard</button>
                      </div>
                      <p className="muted small-line">Click a frame or drop a picture on it to use your own.</p>
                    </>
                  );
                })()}
                <h4>Shots <span className="muted">{shots.length}</span></h4>
                {fixed && <p className="muted small-line">This {unitWord} has pictures or clips, so its shots keep their order. You can still change what is in each one.</p>}
                <div className="st-shots">
                  {shots.map((s, i) => (
                    <details key={`${s.shot}-${s.subject}`} className={`st-shot ${s.coverage}`}>
                      <summary><i>{s.shot}</i><b>{framingWord(s.framing)}</b><span>{s.subject || "Nothing yet"}</span><small>{s.end_sec - s.start_sec}s</small></summary>
                      <Pick label="How close" value={s.framing} options={Object.entries(FRAMING_WORDS).map(([k, v]) => [k, v.replace(/ \(.*\)$/, "")])} onSave={(v) => setShot(i, { framing: v })} />
                      <Pick label="Who" value={s.character} options={[["", "Nobody from the Character Set"], ...people.map((c): [string, string] => [c.id, c.name || c.id])]} onSave={(v) => setShot(i, { character: v })} />
                      <Pick label="Where" value={places.some((l) => l.name === s.location) ? s.location : ""} options={[["", s.location && !places.some((l) => l.name === s.location) ? s.location : "Choose a place"], ...places.filter((l) => l.name).map((l): [string, string] => [l.name, l.name])]} onSave={(v) => v && setShot(i, { location: v })} />
                      <Edit label="What we see" value={s.subject} rows={2} onSave={(v) => setShot(i, { subject: v })} />
                      <Edit label="What happens" value={s.action} rows={2} onSave={(v) => setShot(i, { action: v })} />
                      <Edit label="Seconds" value={String(s.end_sec - s.start_sec)} onSave={(v) => { const len = Math.max(1, Math.min(10, Math.round(Number(v)) || 0)); setShot(i, { end_sec: s.start_sec + len }); }} hint="1 to 10." />
                      <Pick label="How it is made" value={s.coverage} options={Object.entries(HOW_WORDS)} onSave={(v) => setShot(i, { coverage: v as Coverage })} />
                      {!fixed && (
                        <div className="st-row">
                          <button className="ghost small" disabled={i === 0 || !!a.busy} onClick={() => moveShot(i, -1)}>Earlier</button>
                          <button className="ghost small" disabled={i === shots.length - 1 || !!a.busy} onClick={() => moveShot(i, 1)}>Later</button>
                          <button className="ghost small danger" disabled={!!a.busy} onClick={() => ask({ text: `Remove shot ${s.shot}?`, label: "Remove", yes: () => { let t = 0; saveShots(selEp, shots.filter((_, k) => k !== i).map((x) => { const len = x.end_sec - x.start_sec; return { ...x, start_sec: t, end_sec: (t += len) }; }), "Removing the shot"); } })}>Remove</button>
                        </div>
                      )}
                    </details>
                  ))}
                  {!shots.length && <p className="muted small-line">No shots yet. Write the outline, the script and then the shots.</p>}
                </div>
                {!fixed && e.steps[0].done && <button className="ghost" disabled={!!a.busy} onClick={() => { const t = shots.length ? shots[shots.length - 1].end_sec : 0; saveShots(selEp, [...shots, { shot: shots.length + 1, start_sec: t, end_sec: t + 4, framing: "MS", subject: "", action: "", location: places[0]?.name ?? "", sound: "", coverage: "generate", character: "" }], "Adding a shot"); }}>Add a shot</button>}
                <div className="st-row"><button className="ghost danger" onClick={() => removeBox(sel)}>Remove this {unitWord}</button></div>
              </>
            );
          })()}
          {sel === "gate" && (
            <>
              <h3>Check before filming</h3>
              <p className="muted">Every shot to film is checked against what the series has written down: each person's picture and fixed words, the place, the length, and what went wrong last time. Fix a shot here and you do not pay for a clip you would throw away.</p>
              {list.filter((e) => gateOf(e.n).length).map((e) => (
                <details key={e.n} open={e.n === ep}>
                  <summary><b>{unit} {e.n}</b> <span className="muted">{(() => { const g = gateCount(gateOf(e.n)); return `${g.go} ready, ${g.fix + g.route} to look at`; })()}</span></summary>
                  {gateList(e.n, gateOf(e.n).filter((g) => g.verdict !== "go"))}
                  <button className="ghost small" onClick={() => choose(`ep:${e.n}`)}>Edit the shots of {unitWord} {e.n}</button>
                </details>
              ))}
              {!list.some((e) => gateOf(e.n).length) && <p className="muted">No shots are written yet.</p>}
            </>
          )}
          {sel === "review" && (
            <>
              <h3>Check each clip</h3>
              <p className="muted">After a clip comes back, say whether you keep it and what it got wrong. A clip you turn down is remembered, and the check before filming shows the reason on the next try.</p>
              <p><b>{clipsAll.kept}</b> kept, <b>{clipsAll.turned_down}</b> turned down, <b>{clipsAll.waiting}</b> waiting.</p>
              <button className="primary" onClick={() => onGo({ tab: "film" })}>Open Film the shots</button>
              <h4>What went wrong before</h4>
              <ul className="st-gate">
                {(data?.failures ?? []).map((f, i) => <li key={i} className="fix"><b>{unit} {f.episode}, shot {f.shot}</b><p>{f.what}{f.change && <em> Changed: {f.change}</em>}</p></li>)}
                {!data?.failures.length && <li className="muted">No clip has been turned down yet.</li>}
              </ul>
            </>
          )}
          {sel === "film" && (() => {
            const withPrompts = list.filter((e) => (e.steps.find((x) => x.id === "prompts")?.have ?? 0) > 0);
            const cur = withPrompts.find((e) => e.n === filmEp) ?? withPrompts[0];
            const step = cur?.steps.find((x) => x.id === "film");
            const sites = providers.filter((p) => p.kind === "video");
            const site = sites.find((p) => p.id === series.providers.video);
            const g = cur ? gateCount(gateOf(cur.n)) : { go: 0, fix: 0, route: 0 };
            return (
              <>
                <h3>Film the shots</h3>
                <p className="muted">Each prompt becomes one clip. You see what a run makes and costs first, and nothing is made until you say yes.</p>
                {!cur && <p className="small-line">No {unitWord} has prompts yet. Click {unit === "Episode" ? "an episode" : "a video"} and write every missing step.</p>}
                {cur && (
                  <>
                    <Pick label={unit} value={String(cur.n)} options={withPrompts.map((e): [string, string] => [String(e.n), `${e.n}. ${e.title}`])} onSave={(v) => setFilmEp(Number(v))} />
                    <Pick label="Video platform" value={series.providers.video} options={sites.map((p): [string, string] => [p.id, `${p.label}${p.available ? "" : " (not connected)"}`])} onSave={(v) => saveSeries({ ...series, providers: { ...series.providers, video: v } }, "Saving")} />
                    {site && <p className="muted small-line">{site.paid ? "Paid: it needs “Allow paid generation” in Settings. " : "Free practice clips. "}{site.status === "unverified" ? "This connection has not been run on a real job yet. " : ""}{site.note}</p>}
                    <p className="small-line"><b>{step?.have ?? 0}</b> of <b>{step?.of ?? 0}</b> clips made.{g.fix + g.route > 0 && <> <button className="linkish" onClick={() => choose("gate")}>{g.fix + g.route} shot{g.fix + g.route === 1 ? "" : "s"} to look at first</button>.</>}</p>
                    <div className="st-row">
                      <button className="primary" disabled={!!a.busy || (step?.have ?? 0) >= (step?.of ?? 0)} onClick={() => quote(cur.n, "shots")}>Film {unitWord} {cur.n}</button>
                      <button className="ghost" onClick={() => onGo({ tab: "platforms" })}>Connect a platform</button>
                    </div>
                    <h4>Or film by hand, with no credits</h4>
                    <div className="st-row">
                      <ToolPick value={tool} onChange={setTool} />
                      <button className="ghost small" disabled={!!a.busy} onClick={() => a.run("Packing the prompts and pictures", async () => savedAs((await api.toolZip(id, [cur.n], tool)).file))}>Download the film pack</button>
                    </div>
                    <p className="muted small-line">The pack holds this {unitWord}'s prompts and the pictures to attach. Bring the clips back in Film the shots.</p>
                  </>
                )}
                <div className="st-row">
                  <button className="ghost small" disabled={!!a.busy} onClick={() => a.run("Packing everything", async () => savedAs((await api.everythingZip(id)).file))}>Download everything</button>
                  <button className="ghost small" onClick={() => onGo({ tab: "film", ...(cur && { ep: cur.n }) })}>Open Film the shots</button>
                </div>
              </>
            );
          })()}
          {sel === "video" && (() => {
            const ready = list.filter((e) => e.steps.find((x) => x.id === "shots")?.done).map((e) => e.n);
            const one = ready.includes(ep) ? ep : ready[0];
            return (
              <>
                <h3>LahLah Video</h3>
                <p className="muted">{video?.installed ? "LahLah Video joins the clips, adds sound and captions, and exports the finished video. Every shot gets a clip on its timeline: a still where nothing was filmed." : "LahLah Video is not on this computer yet. Install it to edit and publish."}</p>
                {video?.installed && !video.running && <p className="small-line">Open LahLah Video first, then send.</p>}
                {!ready.length && <p className="small-line">Write a shot list first.</p>}
                <div className="st-row">
                  {one !== undefined && <button className="primary" disabled={!!a.busy || !video?.installed} onClick={() => sendToVideo([one])}>Send {unitWord} {one}</button>}
                  {ready.length > 1 && <button className="ghost" disabled={!!a.busy || !video?.installed} onClick={() => sendToVideo(ready)}>Send all {ready.length} as one project</button>}
                </div>
                <div className="st-row">
                  {video && !video.installed && <button className="ghost" onClick={() => api.openSite("lahlah-video").catch(() => undefined)}>Get LahLah Video</button>}
                  <button className="ghost small" onClick={() => onGo({ tab: "post" })}>Open Edit and publish</button>
                </div>
                <p className="muted small-line">If LahLah Video already has a project open, you are asked before it is replaced.</p>
              </>
            );
          })()}
          {sel === "publish" && (<><h3>Publish</h3><p className="muted">Publishing is done from LahLah Video's share menu. Switch on the AI label on each platform.</p></>)}
        </aside>
      </div>
    </div>
  );
}
