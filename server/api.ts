// The local API. JSON in, JSON out. It listens on 127.0.0.1 only and never returns a key.
import fs from "node:fs";
import type { IncomingMessage, ServerResponse } from "node:http";
import path from "node:path";
import { checkContinuity, storySoFar, syncContinuity } from "../shared/continuity";
import * as C from "../shared/courseCsv";
import * as R from "../shared/rules";
import { isCard } from "../shared/scenes";
import type { ArcEpisode, Continuity, EdlRow, PromptLogRow, PromptParts, Script, Series, Shot } from "../shared/types";
import { KINDS, findKind } from "../shared/kinds";
import { filmShots, promptsText, stillShots } from "../shared/prompt";
import { preProduction } from "../shared/readiness";
import { FILM_TOOLS, madeWith, toolInfo } from "../shared/tools";
import { cleanLayout, flowEpisode } from "../shared/flow";
import { failureMemory, riskGate } from "../shared/gate";
import { PLATFORMS } from "../shared/platforms";
import { findShape, resolutionOf, shapeOf } from "../shared/frame";
import { redact } from "./env";
import { editTitle, exportPack, joinPacks } from "./exportPack";
import { VIDEO_DOWNLOAD, openInVideo, videoStatus } from "./lahlahVideo";
import { connections, saveConnection } from "./keys";
import { filmPack, missingFor, onDisk } from "./filmPack";
import { prePack } from "./prePack";
import { assetPack } from "./assetPack";
import * as P from "./pipeline";
import * as Auto from "./autopilot";
import * as S from "./studio";
import { mcpLogin } from "./providers/media/higgsfieldMcp";
import { agentChat, agentUndo } from "./agent";
import { higgsfieldCredits } from "./providers/media/higgsfield";
import { ffmpegAvailable } from "./providers/media/mock";
import { providerInfos } from "./providers/registry";
import { run, toolVersion } from "./run";
import { SAMPLE_ID, newSeries, seedSample } from "./sample";
import { exportSeries, importSeries } from "./seriesFile";
import * as W from "./workspace";

class HttpError extends Error {
  constructor(public status: number, message: string) {
    super(message);
  }
}

async function body(req: IncomingMessage): Promise<Record<string, unknown>> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > 8_000_000) throw new HttpError(413, "That file is too large.");
    chunks.push(c as Buffer);
  }
  if (!chunks.length) return {};
  try {
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as Record<string, unknown>;
  } catch {
    throw new HttpError(400, "The request was not valid JSON.");
  }
}

/** The raw bytes of a dropped clip. */
async function clipBody(req: IncomingMessage): Promise<{ ext: string; data: Buffer }> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > 300_000_000) throw new HttpError(413, "That clip is larger than 300 MB.");
    chunks.push(c as Buffer);
  }
  const data = Buffer.concat(chunks);
  if (data.subarray(4, 8).toString("latin1") === "ftyp") return { ext: data.subarray(8, 10).toString("latin1") === "qt" ? "mov" : "mp4", data };
  if (data.subarray(0, 4).toString("hex") === "1a45dfa3") return { ext: "webm", data };
  throw new HttpError(400, "That file is not an MP4, MOV or WebM video.");
}
/** A series file: a ZIP from Export series, or the JSON the phone app shares. */
async function fileBody(req: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > 1_000_000_000) throw new HttpError(413, "That file is larger than 1 GB. Copy the series folder instead.");
    chunks.push(c as Buffer);
  }
  return Buffer.concat(chunks);
}
/** The raw bytes of an added picture. The file's own first bytes say what it is, never its name. */
const MAX_PICTURE = 25_000_000;
async function pictureBody(req: IncomingMessage): Promise<{ ext: string; data: Buffer }> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const c of req) {
    size += (c as Buffer).length;
    if (size > MAX_PICTURE) throw new HttpError(413, "That picture is larger than 25 MB.");
    chunks.push(c as Buffer);
  }
  const data = Buffer.concat(chunks);
  if (data.subarray(0, 8).toString("hex") === "89504e470d0a1a0a") return { ext: "png", data };
  if (data.subarray(0, 3).toString("hex") === "ffd8ff") return { ext: "jpg", data };
  if (data.subarray(0, 4).toString("latin1") === "RIFF" && data.subarray(8, 12).toString("latin1") === "WEBP") return { ext: "webp", data };
  throw new HttpError(400, "That file is not a PNG, JPEG or WebP picture.");
}
/** Pages the app may open in the browser. A fixed list, so a request can never open anything else. */
const SITES: Record<string, string> = { gemini: "https://gemini.google.com/app", "lahlah-video": VIDEO_DOWNLOAD, ...Object.fromEntries(FILM_TOOLS.map((t) => [t.id, t.site])), ...Object.fromEntries(PLATFORMS.map((p) => [`keys-${p.id}`, p.keys_page])) };
const showInFinder = async (file: string) => void (process.platform === "darwin" && !process.env.LAHLAH_DOWNLOADS && (await run("open", ["-R", file], { timeoutMs: 10_000 })));
const openOutside = (target: string) => run(process.platform === "win32" ? "explorer" : process.platform === "darwin" ? "open" : "xdg-open", [target], { timeoutMs: 10_000 });

function seriesView(id: string) {
  const series = W.loadSeries(id);
  const season = W.loadSeason(id);
  const continuity = syncContinuity(W.loadContinuity(id), season.episodes);
  return { series, season, continuity, checks: [...R.checkSeries(series, season.episodes), checkContinuity(series, season.episodes, continuity)] };
}
function episodeView(id: string, n: number) {
  const series = W.loadSeries(id);
  const season = W.loadSeason(id);
  const episode = W.loadEpisode(id, n);
  const has = onDisk(id);
  return { episode, checks: P.episodeChecks(id, n), ready: preProduction(series, episode, has), films: filmShots(series, episode, has), stills: stillShots(series, episode, has), prompts_text: promptsText(series, episode, has), story_so_far: storySoFar(series, season.episodes, W.loadContinuity(id), n) };
}

const TYPES: Record<string, string> = { ".mp4": "video/mp4", ".webm": "video/webm", ".mov": "video/quicktime", ".svg": "image/svg+xml", ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp", ".wav": "audio/wav", ".mp3": "audio/mpeg", ".csv": "text/csv; charset=utf-8", ".txt": "text/plain; charset=utf-8", ".json": "application/json; charset=utf-8", ".srt": "text/plain; charset=utf-8" };

/** Serve a file from inside a series folder, with range support so clips can be scrubbed. */
function sendFile(req: IncomingMessage, res: ServerResponse, id: string, rel: string, saveAs = "") {
  const file = W.inside(id, rel);
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw new HttpError(404, "That file is not there.");
  const size = fs.statSync(file).size;
  const type = TYPES[path.extname(file).toLowerCase()] ?? "application/octet-stream";
  // SVG placeholders are shown in <img>, where scripts never run; the CSP covers a direct visit too.
  const head: Record<string, string | number> = { "content-type": type, "cache-control": "no-store", "accept-ranges": "bytes", "content-security-policy": "default-src 'none'; style-src 'unsafe-inline'", "x-content-type-options": "nosniff" };
  if (/^[\w-]+(\.\w+)?$/.test(saveAs)) head["content-disposition"] = `attachment; filename="${saveAs}"`;
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(req.headers.range ?? ""));
  if (m && size > 0) {
    const start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]));
    const end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1;
    if (start > end || start >= size) throw new HttpError(416, "That range is not valid.");
    res.writeHead(206, { ...head, "content-range": `bytes ${start}-${end}/${size}`, "content-length": end - start + 1 });
    fs.createReadStream(file, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { ...head, "content-length": size });
    fs.createReadStream(file).pipe(res);
  }
}

function csvOut(id: string, kind: string, n: number): { name: string; text: string } {
  const series = W.loadSeries(id);
  const season = W.loadSeason(id);
  if (kind === "bible") return { name: "series-bible.csv", text: C.bibleToCsv(series.logline, series.characters, season.episodes) };
  if (kind === "format") return { name: "format-sheet.csv", text: C.formatToCsv(series.format) };
  const ep = W.loadEpisode(id, n);
  if (kind === "beats") return { name: "beat-sheet.csv", text: C.beatsToCsv(ep.beats) };
  if (kind === "shots") return { name: "shot-list.csv", text: C.shotsToCsv(ep.shots, false) }; // the course's nine columns exactly
  if (kind === "log") return { name: "prompt-log.csv", text: C.logToCsv(ep.log, false) };
  if (kind === "edl") return { name: "edit-decision-list.csv", text: C.edlToCsv(ep.edl) };
  if (kind === "script") return { name: `script-ep${n}.txt`, text: ep.script ? C.scriptToText(ep.script) : "" };
  throw new HttpError(404, "There is no file of that kind.");
}

function csvIn(id: string, kind: string, n: number, text: string) {
  if (!text.trim()) throw new HttpError(400, "That file is empty.");
  const series = W.loadSeries(id);
  if (kind === "bible") {
    const b = C.bibleFromCsv(text, series.characters);
    if (!b.logline && !b.characters.length && !b.arc.length) throw new HttpError(400, "This does not look like a series-bible.csv file (part, id, name_or_title, a, b, c, d, e).");
    const old = W.loadSeason(id).episodes;
    W.saveSeries({ ...series, logline: { ...series.logline, text: b.logline || series.logline.text }, characters: b.characters.length ? b.characters : series.characters, format: { ...series.format, episode_count: b.arc.length || series.format.episode_count } });
    if (b.arc.length) W.saveSeason(id, { episodes: b.arc.map((e) => ({ ...e, payoff: old.find((o) => o.n === e.n)?.payoff ?? "", status: old.find((o) => o.n === e.n)?.status ?? "planned" })) });
    return;
  }
  if (kind === "format") {
    W.saveSeries({ ...series, format: C.formatFromCsv(text, series.format) });
    return P.reshape(id, series.format.aspect_ratio);
  }
  if (kind === "beats") return W.saveBeats(id, n, need(C.beatsFromCsv(text), "beat sheet"));
  if (kind === "shots") return void P.saveShotsChecked(id, n, need(C.shotsFromCsv(text), "shot list"));
  if (kind === "log") return W.saveLog(id, n, need(C.logFromCsv(text), "prompt log"));
  if (kind === "edl") return W.saveEdl(id, n, need(C.edlFromCsv(text), "edit decision list"));
  if (kind === "script") {
    const s = C.scriptFromText(text);
    if (!s.lines.length) throw new HttpError(400, "No script lines found. Each line looks like: 0:03  VO (Mei Lin)  Ah Ma left me forty-one recipes.");
    return W.saveScript(id, n, s);
  }
  throw new HttpError(404, "There is no file of that kind.");
}
function need<T>(rows: T[], what: string): T[] {
  if (!rows.length) throw new HttpError(400, `No rows found. Check that this is a ${what} CSV with the course's header row.`);
  return rows;
}

export async function handle(req: IncomingMessage, res: ServerResponse, url: URL): Promise<boolean> {
  const parts = url.pathname.split("/").filter(Boolean).map(decodeURIComponent);
  const method = req.method ?? "GET";
  const json = (data: unknown, status = 200) => {
    res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
    res.end(JSON.stringify(data));
  };
  try {
    if (parts[0] === "files" && parts[1] && method === "GET") {
      sendFile(req, res, parts[1], parts.slice(2).join("/"), url.searchParams.get("download") ?? "");
      return true;
    }
    if (parts[0] !== "api") return false;
    const [, a, id, b, c, d, e] = parts;

    if (a === "state" && method === "GET") {
      const [providers, ffmpeg, claude, codex, higgsfield] = await Promise.all([providerInfos(), ffmpegAvailable(), toolVersion("claude"), toolVersion("codex"), toolVersion(process.env.LAHLAH_HIGGSFIELD_BIN || "higgsfield")]);
      return json({ series: W.listSeries(), providers, settings: W.getSettings(), tools: { ffmpeg, claude, codex, higgsfield }, home: W.home(), sample: SAMPLE_ID }), true;
    }
    if (a === "settings" && method === "PUT") return json(W.saveSettings(await body(req))), true;
    if (a === "sample" && id === "reset" && method === "POST") return seedSample(true), json({ id: SAMPLE_ID }), true;
    if (a === "higgsfield" && id === "credits" && method === "GET") return json({ credits: await higgsfieldCredits() }), true;

    if (a === "open" && id && method === "POST") {
      if (!Object.hasOwn(SITES, id)) throw new HttpError(404, "Not found.");
      // The Muse app when this Mac has it, else Meta AI in the browser.
      const inApp = id === "meta" && process.platform === "darwin" && (await run("open", ["-b", "com.meta.endo"], { timeoutMs: 10_000 })).code === 0;
      if (!inApp) await openOutside(SITES[id]);
      return json({ ok: true }), true;
    }
    if (a === "video-app" && method === "GET") return json(await videoStatus()), true;
    if (a === "connections" && !id && method === "GET") return json({ platforms: connections() }), true;
    if (a === "connections" && id && method === "PUT") {
      // Keys are typed into this app's own page only, and are never sent back.
      const origin = req.headers.origin;
      if (origin && new URL(origin).host !== req.headers.host) throw new HttpError(403, "Not allowed.");
      saveConnection(id, await body(req));
      return json({ platforms: connections() }), true;
    }
    if (a === "higgsfield" && id === "login" && method === "POST") return json({ ok: await mcpLogin() }), true;
    if (a === "autopilot" && !id && method === "POST") {
      const q = await body(req);
      if (q.allow_paid === true) W.saveSettings({ allow_paid: true });
      return json({ id: Auto.startNew(q) }), true;
    }

    if (a === "import" && !id && method === "POST") {
      const data = await fileBody(req);
      try {
        return json(importSeries(data)), true;
      } catch (e) {
        throw new HttpError(400, redact((e as Error).message));
      }
    }
    if (a === "series" && !id && method === "POST") {
      const q = await body(req);
      const title = String(q.title ?? "").trim();
      if (!title) throw new HttpError(400, "Give the series a title.");
      const kind = findKind(q.kind);
      const s = newSeries(title, clamp(q.episodes, 1, 100, kind === KINDS[0] ? 6 : kind.count), clamp(q.length, ...kind.range, kind.length), String(q.aspect ?? "") || kind.aspect, kind.id);
      const genre = String(q.genre ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
      if (genre) W.saveSeries({ ...s, genre });
      return json({ id: s.id }), true;
    }
    if (a !== "series" || !id) throw new HttpError(404, "Not found.");
    if (!W.seriesExists(id)) throw new HttpError(404, `There is no series called ${id}.`);

    if (!b) {
      if (method === "GET") return json(seriesView(id)), true;
      if (method === "PUT") {
        const s = (await body(req)).series as Series;
        if (!s || s.id !== id) throw new HttpError(400, "The series in the request does not match the address.");
        const before = W.loadSeries(id).format.aspect_ratio;
        const shape = findShape(s.format.aspect_ratio);
        const turned = shape && shape.id !== shapeOf(before).id; // a new shape brings its own resolution
        W.saveSeries({ ...s, schema: "lahlah-drama/1", ...(turned && { format: { ...s.format, aspect_ratio: shape.id, resolution: resolutionOf(shape) } }) });
        if (turned) P.reshape(id, before);
        return json(seriesView(id)), true;
      }
    }
    if (b === "season" && method === "PUT") {
      const eps = ((await body(req)).episodes as ArcEpisode[]) ?? [];
      const s = W.loadSeries(id);
      const ids = (list: unknown, ok: string[]) => (Array.isArray(list) ? [...new Set(list.map(String))].filter((v) => ok.includes(v)) : []);
      W.saveSeason(id, { episodes: eps.map((x, i) => {
        const cast = ids(x.cast, s.characters.map((c) => c.id)), places = ids(x.places, s.locations.map((l) => l.id));
        const { cast: _c, places: _p, ...row } = x;
        return { ...row, n: i + 1, stakes: Math.round(Number(x.stakes)) || 0, ...(cast.length && { cast }), ...(places.length && { places }) };
      }) });
      return json(seriesView(id)), true;
    }
    if (b === "continuity" && method === "PUT") {
      W.saveContinuity(id, (await body(req)).continuity as Continuity);
      return json(seriesView(id)), true;
    }
    if (b === "autopilot") {
      if (method === "GET") return json({ run: Auto.autopilotStatus(id) }), true;
      const q = await body(req);
      if (c === "stop") Auto.stop(id);
      else if (c === "resume") Auto.resume(id);
      else if (c === "film") Auto.film(id, Number(q.count), Number(q.credits));
      else throw new HttpError(404, "Not found.");
      return json({ run: Auto.autopilotStatus(id) }), true;
    }
    if (b === "muse" && !c && method === "POST") {
      const q = await body(req);
      const r = filmPack(id, chosen(q.episodes, id), toolInfo(q.tool).id);
      await showInFinder(r.file);
      return json(r), true;
    }
    if (b === "export" && !c && method === "POST") {
      const r = exportSeries(id);
      await showInFinder(r.file);
      return json(r), true;
    }
    if (b === "assets" && !c && method === "POST") {
      const r = assetPack(id);
      await showInFinder(r.file);
      return json(r), true;
    }
    if (b === "video" && !c && method === "POST") {
      const q = await body(req);
      const asked = chosen(q.episodes, id);
      const ready = asked.filter((n) => W.loadEpisode(id, n).shots.length);
      if (!ready.length) throw new HttpError(400, "Write a shot list first, then open the episode in LahLah Video.");
      const notes: string[] = [];
      let file = "";
      for (const n of ready) {
        const r = await exportPack(id, n);
        file = path.join(r.dir, "lahlah-edit.json");
        notes.push(...r.notes.map((x) => (ready.length > 1 ? `Episode ${n}: ${x}` : x)));
      }
      const edit = ready.length > 1 ? joinPacks(id, ready) : { file, title: editTitle(W.loadSeries(id), W.loadEpisode(id, ready[0])) };
      return json({ ...(await openInVideo(edit.file, edit.title, q.replace === true)), title: edit.title, episodes: ready, notes }), true;
    }
    if (b === "flow" && method === "GET") {
      const real = (rel: string) => /\.(png|jpe?g|webp)$/i.test(rel) && fs.existsSync(W.inside(id, rel));
      const s = W.loadSeries(id);
      const all = W.loadSeason(id).episodes.map((arc) => ({ arc, ep: W.loadEpisode(id, arc.n) }));
      const memory = W.loadContinuity(id);
      return json({
        episodes: all.map(({ arc, ep }) => flowEpisode(s, arc, ep, real)),
        layout: cleanLayout(W.loadLayout(id)),
        gate: Object.fromEntries(all.filter(({ ep }) => ep.shots.length).map(({ arc, ep }) => [arc.n, riskGate(s, ep, memory, real)])),
        clips: Object.fromEntries(all.map(({ arc, ep }) => { const rows = ep.log.filter((r) => /^\d+$/.test(r.shot)); return [arc.n, { kept: rows.filter((r) => r.accepted === "yes").length, turned_down: rows.filter((r) => r.accepted === "no").length, waiting: rows.filter((r) => r.accepted !== "yes" && r.accepted !== "no").length }]; })),
        failures: failureMemory(all.map(({ ep }) => ep)).slice(0, 30),
        looks: memory.states,
      }), true;
    }
    if (b === "flow" && method === "PUT") {
      const layout = cleanLayout((await body(req)).layout);
      W.saveLayout(id, layout);
      return json({ layout }), true;
    }
    if (b === "ready" && method === "GET") {
      const real = (rel: string) => /\.(png|jpe?g|webp)$/i.test(rel) && fs.existsSync(W.inside(id, rel));
      const s = W.loadSeries(id);
      return json({
        pictures: { have: [...s.characters.map((x) => x.reference_image), ...s.locations.map((x) => x.backplate)].filter(real).length, of: s.characters.length + s.locations.length },
        episodes: W.loadSeason(id).episodes.map(({ n, title }) => {
          const ep = W.loadEpisode(id, n);
          const toDraw = ep.shots.filter((x) => !isCard(x));
          const film = ep.shots.filter((x) => x.coverage === "generate");
          return { n, title, missing: missingFor(ep), frames: { have: ep.storyboard.filter((p) => real(p.image)).length, of: toDraw.length }, film: film.map((x) => ({ shot: x.shot, label: `${x.shot}. ${x.subject}` })), clips: { have: film.filter((x) => ep.log.some((l) => l.shot === String(x.shot) && l.accepted !== "no")).length, of: film.length } };
        }),
      }), true;
    }
    if (b === "refs" && (c === "char" || c === "place") && d && e === "picture" && method === "POST") {
      const { ext, data } = await pictureBody(req);
      P.addPicture(id, c, d, ext, data, clamp(url.searchParams.get("view") || 0, 0, 99, 0));
      return json(seriesView(id)), true;
    }
    if (b === "locations" && c && d === "refset" && method === "POST") {
      const r = await S.generatePlaceSet(id, c);
      return json({ ...seriesView(id), by: r.by }), true;
    }
    if (b === "bible" && c === "generate" && method === "POST") {
      const r = await S.generateBible(id, String((await body(req)).premise ?? ""));
      return json({ ...seriesView(id), by: r.by }), true;
    }
    if (b === "characters" && c && d === "refset" && method === "POST") {
      const r = await S.generateRefSet(id, c);
      return json({ ...seriesView(id), by: r.by }), true;
    }
    if (b === "agent" && !c && method === "POST") {
      // Starting an agent is the one thing only this app's own page may ask for.
      const origin = req.headers.origin;
      if (origin && new URL(origin).host !== req.headers.host) throw new HttpError(403, "Not allowed.");
      if (!String(req.headers["content-type"] ?? "").includes("application/json")) throw new HttpError(415, "Send JSON.");
      await agentChat(id, await body(req), res);
      return true;
    }
    if (b === "agent" && c === "undo" && method === "POST") return json({ restored: agentUndo(id) }), true;
    if (b === "arc" && c === "generate" && method === "POST") {
      const q = await body(req);
      const r = await P.generateArc(id, Number(q.count), q.keep !== false);
      return json({ ...seriesView(id), by: r.by }), true;
    }
    if (b === "csv" && c) {
      const n = Number(url.searchParams.get("episode") ?? 1);
      if (method === "GET") {
        const f = csvOut(id, c, n);
        res.writeHead(200, { "content-type": f.name.endsWith(".csv") ? "text/csv; charset=utf-8" : "text/plain; charset=utf-8", "content-disposition": `attachment; filename="${f.name}"`, "cache-control": "no-store" });
        res.end(f.text);
        return true;
      }
      if (method === "POST") {
        csvIn(id, c, n, String((await body(req)).text ?? ""));
        return json({ ok: true }), true;
      }
    }
    if (b === "episodes" && c) {
      const n = Number(c);
      W.episodeDir(id, n); // validates the number
      if (d === "clip" && e && method === "POST") {
        const { ext, data } = await clipBody(req);
        P.addClip(id, n, Number(e), madeWith(url.searchParams.get("tool")), ext, data);
        return json(episodeView(id, n)), true;
      }
      if (d === "frame" && e && method === "POST") {
        const { ext, data } = await pictureBody(req);
        P.addFrame(id, n, Number(e), ext, data);
        return json(episodeView(id, n)), true;
      }
      const q = method === "GET" ? {} : await body(req);
      if (!d && method === "GET") return json(episodeView(id, n)), true;
      if (method === "PUT") {
        if (d === "beats") W.saveBeats(id, n, q.beats as never);
        else if (d === "script") W.saveScript(id, n, q.script as Script);
        else if (d === "shots") return json({ ...P.saveShotsChecked(id, n, q.shots as Shot[]), ...episodeView(id, n) }), true;
        else if (d === "edl") W.saveEdl(id, n, q.edl as EdlRow[]);
        else if (d === "log") W.saveLog(id, n, q.log as PromptLogRow[]);
        else throw new HttpError(404, "Not found.");
        return json(episodeView(id, n)), true;
      }
      if (method === "POST") {
        let extra: Record<string, unknown> = {};
        if (d === "beats" && e === "generate") extra = { by: (await P.generateBeats(id, n)).by };
        else if (d === "script" && e === "generate") extra = { by: (await P.generateScript(id, n)).by };
        else if (d === "shots" && e === "generate") extra = { by: (await P.generateShots(id, n)).by };
        else if (d === "storyboard" && e === "generate") extra = { by: (await S.generateStoryboard(id, n)).by };
        else if (d === "prompts" && e === "polish") extra = await S.polishPrompts(id, n);
        else if (d === "prompts" && e === "build") extra = { kept: P.buildPrompts(id, n).kept };
        else if (d === "prompts" && e === "refine") P.refinePrompt(id, n, Number(q.shot), String(q.part) as keyof PromptParts, String(q.value ?? ""));
        else if (d === "estimate") {
          const { planned: _planned, ...est } = await P.estimate(id, n, scope(q.scope), only(q.only));
          return json(est), true;
        } else if (d === "generate") extra = await P.generate(id, n, scope(q.scope), String(q.token ?? ""), only(q.only));
        else if (d === "judge") P.judge(id, n, String(q.shot), String(q.version), String(q.result ?? ""), q.accepted === true);
        else if (d === "pack") {
          const r = await prePack(id, n);
          await showInFinder(r.file);
          return json(r), true;
        } else if (d === "edl" && e === "build") P.buildEdl(id, n);
        else if (d === "export") {
          const r = await exportPack(id, n);
          extra = { files: r.files, notes: r.notes, dir: r.dir };
        } else throw new HttpError(404, "Not found.");
        return json({ ...episodeView(id, n), ...extra }), true;
      }
    }
    throw new HttpError(404, "Not found.");
  } catch (err) {
    const status = err instanceof HttpError ? err.status : 400;
    if (!res.headersSent) json({ error: redact(err instanceof Error ? err.message : String(err)) }, status);
    else res.end();
    return true;
  }
}

const clamp = (v: unknown, lo: number, hi: number, dflt: number) => (Number.isFinite(Number(v)) && v !== "" && v !== null && v !== undefined ? Math.max(lo, Math.min(hi, Math.round(Number(v)))) : dflt);
const scope = (v: unknown): P.Scope => (v === "refs" || v === "voices" || v === "views" || v === "sets" || v === "board" ? v : "shots");
const only = (v: unknown): string[] | undefined => (Array.isArray(v) && v.length ? v.map(String) : undefined);
/** The episodes a pack covers: the ones asked for, or the whole season. */
const chosen = (v: unknown, id: string): number[] => {
  const all = W.loadSeason(id).episodes.map((e) => e.n);
  const list = Array.isArray(v) && v.length ? all.filter((n) => v.map(Number).includes(n)) : all;
  if (!list.length) throw new HttpError(400, "There is no such episode.");
  return list;
};
