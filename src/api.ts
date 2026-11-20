import type { BatchEstimate, CheckResult, Continuity, Episode, ProviderInfo, Season, Series, Settings } from "../shared/types";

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
  story_so_far: string;
  by?: string;
  kept?: number[];
  forced_to_editor?: number[];
  results?: { target: string; ok: boolean; file?: string; error?: string }[];
  files?: string[];
  notes?: string[];
  dir?: string;
}

async function call<T>(method: string, url: string, data?: unknown): Promise<T> {
  const res = await fetch(url, { method, headers: data === undefined ? undefined : { "content-type": "application/json" }, body: data === undefined ? undefined : JSON.stringify(data) });
  const json = (await res.json().catch(() => ({ error: `The server answered ${res.status}.` }))) as T & { error?: string };
  if (!res.ok || json.error) throw new Error(json.error ?? `The server answered ${res.status}.`);
  return json;
}

const ep = (id: string, n: number) => `/api/series/${id}/episodes/${n}`;
export const api = {
  state: () => call<AppState>("GET", "/api/state"),
  saveSettings: (s: Partial<Settings>) => call<Settings>("PUT", "/api/settings", s),
  resetSample: () => call<{ id: string }>("POST", "/api/sample/reset", {}),
  newSeries: (title: string, episodes: number, length: number) => call<{ id: string }>("POST", "/api/series", { title, episodes, length }),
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
  estimate: (id: string, n: number, scope: string, only?: string[]) => call<BatchEstimate>("POST", `${ep(id, n)}/estimate`, { scope, only }),
  file: (id: string, rel: string) => `/files/${id}/${rel.split("/").map(encodeURIComponent).join("/")}`,
};
