import type { FlowEpisode, StudioLayout } from "../shared/flow";
import type { GateShot } from "../shared/gate";
import type { FilmShot, StillShot } from "../shared/prompt";
import type { ReadyRow } from "../shared/readiness";
import type { FilmTool } from "../shared/tools";
import type { AutopilotRun, BatchEstimate, CheckResult, Continuity, Episode, ProviderInfo, Season, Series, Settings } from "../shared/types";

export interface AppState {
  series: { id: string; title: string; episodes: number; client: string }[];
  providers: ProviderInfo[];
  settings: Settings;
  tools: { ffmpeg: boolean; claude: string | null; codex: string | null; higgsfield: string | null };
  home: string;
  sample: string;
}
export interface SeriesView {
  series: Series;
  season: Season;
  continuity: Continuity;
  checks: CheckResult[];
  by?: string;
}
export interface EpisodeView {
  episode: Episode;
  checks: CheckResult[];
  ready: ReadyRow[]; // the Pre-Production check
  films: FilmShot[]; // one per shot to film, with the exact text every ZIP and the PDF carry
  stills: StillShot[]; // one per shot nobody films: a picture prompt, or the words to type
  prompts_text: string;
  story_so_far: string;
  by?: string;
  kept?: number[];
  forced_to_editor?: number[];
  results?: { target: string; ok: boolean; file?: string; error?: string }[];
  files?: string[];
  notes?: string[];
  dir?: string;
}

/** What each episode still needs on the way to a finished video. */
export interface Ready {
  pictures: { have: number; of: number };
  episodes: { n: number; title: string; missing: string[]; frames: { have: number; of: number }; clips: { have: number; of: number }; film: { shot: number; label: string }[] }[];
}

/** Is LahLah Video, the editor, on this computer? */
export interface VideoApp {
  installed: boolean;
  running: boolean;
  project: string;
  download: string;
}
/** A video site this app can film through with your own key. The key itself never comes back. */
export interface Connection {
  id: string;
  name: string;
  best: string;
  provider: string; // the id to choose under Video
  keys: { env: string; label: string; has: boolean }[];
  connected: boolean;
  rate: number; // what you say one second of video costs there; 0 = not set
  unit: string; // "credits", "US$"
  status: "verified" | "unverified" | "stub";
  note: string;
}

/** Everything the studio canvas shows. */
export interface StudioData {
  episodes: FlowEpisode[];
  layout: StudioLayout;
  gate: Record<string, GateShot[]>; // the check before filming, per episode
  clips: Record<string, { kept: number; turned_down: number; waiting: number }>;
  failures: { episode: number; shot: string; what: string; change: string }[];
  looks: Continuity["states"];
}

async function call<T>(method: string, url: string, data?: unknown): Promise<T> {
  const res = await fetch(url, { method, headers: data === undefined ? undefined : { "content-type": "application/json" }, body: data === undefined ? undefined : JSON.stringify(data) });
  const json = (await res.json().catch(() => ({ error: `The server answered ${res.status}.` }))) as T & { error?: string };
  if (!res.ok || json.error) throw new Error(json.error ?? `The server answered ${res.status}.`);
  return json;
}

async function sendPicture<T>(url: string, f: File): Promise<T> {
  if (f.size > 25_000_000) throw new Error("That picture is larger than 25 MB. Save a smaller copy and add it again.");
  const res = await fetch(url, { method: "POST", headers: { "content-type": f.type || "image/png" }, body: f });
  const json = (await res.json()) as T & { error?: string };
  if (!res.ok) throw new Error(json.error ?? `The server answered ${res.status}.`);
  return json;
}

const ep = (id: string, n: number) => `/api/series/${id}/episodes/${n}`;
export const api = {
  state: () => call<AppState>("GET", "/api/state"),
  saveSettings: (s: Partial<Settings>) => call<Settings>("PUT", "/api/settings", s),
  resetSample: () => call<{ id: string }>("POST", "/api/sample/reset", {}),
  newSeries: (title: string, episodes: number, length: number, aspect: string, kind: string, genre = "") => call<{ id: string }>("POST", "/api/series", { title, episodes, length, aspect, kind, genre }),
  series: (id: string) => call<SeriesView>("GET", `/api/series/${id}`),
  saveSeries: (s: Series) => call<SeriesView>("PUT", `/api/series/${s.id}`, { series: s }),
  saveSeason: (id: string, season: Season) => call<SeriesView>("PUT", `/api/series/${id}/season`, season),
  saveContinuity: (id: string, continuity: Continuity) => call<SeriesView>("PUT", `/api/series/${id}/continuity`, { continuity }),
  generateArc: (id: string, count: number, keep: boolean) => call<SeriesView>("POST", `/api/series/${id}/arc/generate`, { count, keep }),
  importCsv: (id: string, kind: string, text: string, n = 1) => call<{ ok: true }>("POST", `/api/series/${id}/csv/${kind}?episode=${n}`, { text }),
  csvUrl: (id: string, kind: string, n = 1) => `/api/series/${id}/csv/${kind}?episode=${n}`,
  episode: (id: string, n: number) => call<EpisodeView>("GET", ep(id, n)),
  put: (id: string, n: number, what: "beats" | "script" | "shots" | "edl" | "log", value: unknown) => call<EpisodeView>("PUT", `${ep(id, n)}/${what}`, { [what]: value }),
  post: (id: string, n: number, pathPart: string, data: unknown = {}) => call<EpisodeView>("POST", `${ep(id, n)}/${pathPart}`, data),
  generateBible: (id: string, premise: string) => call<SeriesView>("POST", `/api/series/${id}/bible/generate`, { premise }),
  generateRefSet: (id: string, characterId: string) => call<SeriesView>("POST", `/api/series/${id}/characters/${characterId}/refset`, {}),
  generatePlaceSet: (id: string, locationId: string) => call<SeriesView>("POST", `/api/series/${id}/locations/${locationId}/refset`, {}),
  autopilot: (q: Record<string, unknown>) => call<{ id: string }>("POST", "/api/autopilot", q),
  autopilotStatus: (id: string) => call<{ run: AutopilotRun | null }>("GET", `/api/series/${id}/autopilot`),
  autopilotDo: (id: string, what: "stop" | "resume" | "film", data: unknown = {}) => call<{ run: AutopilotRun | null }>("POST", `/api/series/${id}/autopilot/${what}`, data),
  higgsfieldLogin: () => call<{ ok: boolean }>("POST", "/api/higgsfield/login", {}),
  flow: (id: string) => call<StudioData>("GET", `/api/series/${id}/flow`),
  saveLayout: (id: string, layout: StudioLayout) => call<{ layout: StudioLayout }>("PUT", `/api/series/${id}/flow`, { layout }),
  videoApp: () => call<VideoApp>("GET", "/api/video-app"),
  connections: () => call<{ platforms: Connection[] }>("GET", "/api/connections"),
  saveConnection: (id: string, data: { keys?: Record<string, string>; rate?: number; forget?: boolean }) => call<{ platforms: Connection[] }>("PUT", `/api/connections/${id}`, data),
  openSite: (site: FilmTool | "lahlah-video" | `keys-${string}`) => call<{ ok: boolean }>("POST", `/api/open/${site}`, {}),
  /** view 0 is the main picture; 1, 2, ... are the extra views. */
  addPicture: (id: string, kind: "char" | "place", key: string, f: File, view = 0) => sendPicture<SeriesView>(`/api/series/${id}/refs/${kind}/${encodeURIComponent(key)}/picture?view=${view}`, f),
  /** A picture made by hand for one shot: it becomes the storyboard frame. */
  addFrame: (id: string, n: number, shot: number, f: File) => sendPicture<EpisodeView>(`${ep(id, n)}/frame/${shot}`, f),
  pack: (id: string, n: number) => call<{ file: string; pages: number; notes: string[] }>("POST", `${ep(id, n)}/pack`, {}),
  addClip: async (id: string, n: number, shot: number, tool: string, f: File) => {
    const res = await fetch(`${ep(id, n)}/clip/${shot}?tool=${tool}`, { method: "POST", headers: { "content-type": f.type || "video/mp4" }, body: f });
    const json = (await res.json()) as EpisodeView & { error?: string };
    if (!res.ok) throw new Error(json.error ?? `The server answered ${res.status}.`);
    return json;
  },
  ready: (id: string) => call<Ready>("GET", `/api/series/${id}/ready`),
  toolZip: (id: string, episodes: number[], tool: FilmTool) => call<{ file: string; clips: number; notes: string[] }>("POST", `/api/series/${id}/muse`, { episodes, tool }),
  everythingZip: (id: string) => call<{ file: string; files: number; bytes: number; notes: string[] }>("POST", `/api/series/${id}/assets`, {}),
  openInVideo: (id: string, episodes: number[], replace: boolean) => call<{ opened: boolean; replaces?: string; title: string; notes: string[] }>("POST", `/api/series/${id}/video`, { episodes, replace }),
  /** The whole series as one file in Downloads. */
  exportSeries: (id: string) => call<{ file: string; files: number; bytes: number }>("POST", `/api/series/${id}/export`, {}),
  /** A file from Export series, or a series file shared from the phone app. It becomes a new series. */
  importSeries: async (f: File) => {
    const res = await fetch("/api/import", { method: "POST", headers: { "content-type": "application/octet-stream" }, body: f });
    const json = (await res.json().catch(() => ({ error: `The server answered ${res.status}.` }))) as { id: string; title: string; episodes: number; files: number; left_out: number; from: "computer" | "phone"; error?: string };
    if (!res.ok || json.error) throw new Error(json.error ?? `The server answered ${res.status}.`);
    return json;
  },
  undoAgent: (id: string) => call<{ restored: number }>("POST", `/api/series/${id}/agent/undo`, {}),
  estimate: (id: string, n: number, scope: string, only?: string[]) => call<BatchEstimate>("POST", `${ep(id, n)}/estimate`, { scope, only }),
  download: (id: string, rel: string, name: string) => `${api.file(id, rel)}?download=${encodeURIComponent(name)}`,
  file: (id: string, rel: string): string => `/files/${id}/${rel.split("/").map(encodeURIComponent).join("/")}`,
};
