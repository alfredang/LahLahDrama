// LahLah Video, the editor. It writes control.json (port and key, readable by this user only) while it
// runs, and answers on 127.0.0.1: see docs/API.md in the LahLah Video repository. The key is read when
// it is needed, sent to this computer only, and never logged, stored or returned to the page.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { run } from "./run";

const APP_ID = "com.tertiaryinfotech.lahlahvideo";
const controlFile = () =>
  process.env.LAHLAH_VIDEO_CONTROL ||
  (process.platform === "win32" ? path.join(process.env.APPDATA ?? "", APP_ID, "control.json") : path.join(os.homedir(), "Library", "Application Support", APP_ID, "control.json"));

/** Where a learner gets LahLah Video when this computer does not have it. */
export const VIDEO_DOWNLOAD = "https://github.com/alfredang/LahLahVideo/releases/latest";

interface Status {
  project?: { name?: string; path?: string | null; unsavedChanges?: boolean; clips?: number };
}
async function call<T>(method: string, route: string, body?: unknown, timeoutMs = 10_000): Promise<T> {
  const c = JSON.parse(fs.readFileSync(controlFile(), "utf8")) as { baseUrl: string; apiKey: string };
  const url = new URL(route, c.baseUrl);
  if (url.hostname !== "127.0.0.1") throw new Error("LahLah Video's address is not on this computer."); // the key must not leave it
  const res = await fetch(url, { method, headers: { authorization: `Bearer ${c.apiKey}`, "content-type": "application/json" }, body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs) });
  const json = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(json.error || `LahLah Video answered ${res.status}.`);
  return json;
}

/** Its status, starting the app first when it is not running. */
async function connect(): Promise<Status> {
  const ask = () => call<Status>("GET", "/v1/status").catch(() => null);
  const now = await ask();
  if (now) return now;
  if (process.platform === "darwin" && !process.env.LAHLAH_VIDEO_CONTROL) {
    const r = await run("open", ["-b", APP_ID], { timeoutMs: 10_000 });
    if (r.code !== 0) throw new Error("LahLah Video is not installed on this Mac. Your edit file, lahlah-edit.json, is still in the editor folder.");
    for (let i = 0; i < 40; i++) {
      await new Promise((ok) => setTimeout(ok, 500));
      const s = await ask();
      if (s) return s;
    }
  }
  throw new Error("LahLah Video did not answer. Open it and check that Settings > API > Allow API control is on. Or press Build editor folder here, then use File > Open edit... there and choose lahlah-edit.json.");
}

/**
 * Open a hand-off file in LahLah Video. It replaces whatever is open there, so work that only exists
 * in that window is reported back first and nothing is replaced until the user says so.
 */
export async function openInVideo(file: string, title: string, replace: boolean): Promise<{ opened: boolean; replaces?: string }> {
  const p = (await connect()).project;
  const unsaved = !!p?.clips && (!!p.unsavedChanges || (!p.path && p.name !== title));
  if (unsaved && !replace) return { opened: false, replaces: p.name || "Untitled" };
  await call("POST", "/v1/handoff", { path: file }, 120_000);
  if (process.platform === "darwin" && !process.env.LAHLAH_VIDEO_CONTROL) await run("open", ["-b", APP_ID], { timeoutMs: 10_000 }); // bring it to the front
  return { opened: true };
}

/** Is the editor on this computer, and is it answering? Nothing is started and nothing is changed. */
export async function videoStatus(): Promise<{ installed: boolean; running: boolean; project: string; download: string }> {
  const s = await call<Status>("GET", "/v1/status", undefined, 2_000).catch(() => null);
  let installed = !!s || fs.existsSync(controlFile());
  if (!installed && !process.env.LAHLAH_VIDEO_CONTROL) {
    if (process.platform === "darwin") installed = ["/Applications", path.join(os.homedir(), "Applications")].some((d) => fs.existsSync(path.join(d, "LahLah Video.app")));
    else if (process.platform === "win32") installed = fs.existsSync(path.join(process.env.LOCALAPPDATA ?? "", "LahLah Video"));
  }
  return { installed, running: !!s, project: s?.project?.clips ? s.project.name || "Untitled" : "", download: VIDEO_DOWNLOAD };
}
