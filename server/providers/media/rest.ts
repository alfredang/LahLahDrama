// One shape for every video site reached over its public web API with the learner's own key:
// create a job, ask until it is done, download the clip. A site is a short Spec in restSites.ts.
//
// HONESTY: every Spec was written from the site's public API pages (its header says which and when).
// None was run with a real key during the build, so every one is "unverified" until a real shot is filmed.
//
// MONEY: these sites quote no price through the API. estimate() multiplies the clip's seconds by the
// cost per second the learner typed under Video platforms (read from their own plan). With no cost
// typed, estimate() returns null and the pipeline's cost gate refuses the batch. Nothing is sent before
// generate(), and generate() is only reached through that gate.
//
// KEYS: read from the environment at the moment of the call, sent to the site's own address only, and
// never put in an error, a log or a file. Every error text goes through redact().
import fs from "node:fs";
import path from "node:path";
import { PLATFORMS, rateEnv } from "../../../shared/platforms";
import { hasKey, redact } from "../../env";
import type { MediaJob, MediaProvider, MediaResult } from "../types";

export interface Picture {
  file: string;
  mime: string;
  base64: string;
  dataUri: string;
  remote?: string; // what the site called the picture, when it had to be uploaded first
}
export interface Call {
  url: string;
  method?: "GET" | "POST";
  body?: unknown;
  timeoutMs?: number;
}
export interface Spec {
  id: string; // provider id, as saved in series.json
  platform: string; // id in shared/platforms.ts: its keys and its cost per second
  label: string;
  tool: string; // the Prompt Log "tool" cell
  note: string;
  hosts: string[]; // the only hosts a key may be sent to
  /** Seconds the site accepts: the nearest allowed length at or above the shot's. */
  seconds(job: MediaJob): number;
  headers(): Record<string, string> | Promise<Record<string, string>>;
  create(job: MediaJob, seconds: number, picture: Picture | null): Call;
  jobId(json: unknown): string | undefined;
  poll(id: string): Call;
  state(json: unknown): "wait" | "done" | "failed";
  /** A site that wants the picture uploaded first: where to send it, under which form field, and how to read its name back. */
  upload?(picture: Picture): { url: string; field: string; read(json: unknown): string | undefined };
  /** One more request once the job is done, when the clip's address is not in the last answer. */
  finish?(json: unknown, id: string): Call;
  /** The clip once done: its address (`auth: true` = the download needs the key too), or the clip itself as base64. */
  result(json: unknown, id: string): { url: string; auth?: boolean; base64?: string } | undefined;
  error?(json: unknown): string | undefined;
}

const RASTER = /\.(png|jpe?g|webp)$/i;
const MIME: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".webp": "image/webp" };
const env = (name: string) => process.env[name]?.trim() ?? "";
export const key = env;

// Swapped in tests, so no test ever reaches a real site.
let http: typeof fetch = (...a) => fetch(...a);
let pause = (ms: number) => new Promise<void>((ok) => setTimeout(ok, ms));
export function testWith(f: typeof fetch | null, wait?: (ms: number) => Promise<void>) {
  http = f ?? ((...a) => fetch(...a));
  if (wait) pause = wait;
}

/** Read a value at a dotted path: at(json, "data.task_result.videos.0.url"). */
export function at(json: unknown, dotted: string): unknown {
  let v: unknown = json;
  for (const k of dotted.split(".")) {
    if (v === null || typeof v !== "object") return undefined;
    v = (v as Record<string, unknown>)[k];
  }
  return v;
}
export const text = (json: unknown, dotted: string): string | undefined => {
  const v = at(json, dotted);
  return typeof v === "string" && v ? v : typeof v === "number" ? String(v) : undefined;
};
/** The smallest allowed length that fits the shot, or the longest there is. */
export const fit = (want: number, allowed: number[]) => allowed.find((s) => s >= Math.round(want)) ?? allowed[allowed.length - 1];

function firstPicture(job: MediaJob): Picture | null {
  const file = job.references.find((r) => RASTER.test(r) && fs.existsSync(r));
  if (!file) return null;
  const mime = MIME[path.extname(file).toLowerCase()] ?? "image/png";
  const base64 = fs.readFileSync(file).toString("base64");
  return { file, mime, base64, dataUri: `data:${mime};base64,${base64}` };
}

const POLL_MS = 6_000;
const LIMIT_MS = 20 * 60_000;

export function restVideo(spec: Spec): MediaProvider {
  const platform = PLATFORMS.find((p) => p.id === spec.platform);
  if (!platform) throw new Error(`No platform called ${spec.platform}.`);
  const names = platform.keys.map((k) => k.env);
  const send = async (c: Call & { form?: FormData }, headers: Record<string, string>) => {
    let url: URL;
    try {
      url = new URL(c.url);
    } catch {
      throw new Error(`${platform.name} did not say where to ask next.`);
    }
    if (url.protocol !== "https:" || !spec.hosts.includes(url.hostname)) throw new Error(`${platform.name}: the address is not one of this site's own.`); // a key must not go anywhere else
    const res = await http(url, { method: c.method ?? (c.body === undefined && !c.form ? "GET" : "POST"), headers: { ...headers, ...(c.body !== undefined && { "content-type": "application/json" }) }, body: c.form ?? (c.body === undefined ? undefined : JSON.stringify(c.body)), signal: AbortSignal.timeout(c.timeoutMs ?? 120_000) });
    const raw = await res.text();
    let json: unknown = null;
    try {
      json = JSON.parse(raw);
    } catch {
      json = null;
    }
    if (!res.ok) throw new Error(`${platform.name} answered ${res.status}: ${redact(spec.error?.(json) ?? raw.slice(0, 300))}`);
    return json;
  };
  return {
    id: spec.id,
    label: spec.label,
    kinds: ["video"],
    paid: true,
    status: "unverified",
    note: spec.note,
    available: async () => names.every(hasKey),
    async estimate(job) {
      const rate = Number(process.env[rateEnv(platform.id)]);
      return Number.isFinite(rate) && rate > 0 ? Math.ceil(spec.seconds(job) * rate * 100) / 100 : null;
    },
    async generate(job): Promise<MediaResult> {
      if (job.kind !== "video") throw new Error(`${platform.name} is set up for video only.`);
      if (!names.every(hasKey)) throw new Error(`${platform.name} is not connected. Add your key under Video platforms.`);
      const seconds = spec.seconds(job);
      const picture = firstPicture(job);
      if (picture && spec.upload) {
        const up = spec.upload(picture);
        const form = new FormData();
        form.append(up.field, new Blob([fs.readFileSync(picture.file)], { type: picture.mime }), path.basename(picture.file));
        picture.remote = up.read(await send({ url: up.url, form }, await spec.headers()));
        if (!picture.remote) throw new Error(`${platform.name} did not accept the picture.`);
      }
      const made = await send(spec.create(job, seconds, picture), await spec.headers());
      const id = spec.jobId(made);
      if (!id) throw new Error(`${platform.name} accepted the shot but gave no job number: ${redact(spec.error?.(made) ?? JSON.stringify(made).slice(0, 300))}`);
      const started = Date.now();
      let last: unknown = made;
      let state = spec.state(made);
      while (state === "wait") {
        if (Date.now() - started > LIMIT_MS) throw new Error(`${platform.name} did not finish in 20 minutes. The job is ${id}: look for the clip on the site, save it, and add it under Film the shots.`);
        await pause(POLL_MS);
        last = await send(spec.poll(id), await spec.headers());
        state = spec.state(last);
      }
      if (state === "failed") throw new Error(`${platform.name} could not make this shot: ${redact(spec.error?.(last) ?? "no reason was given")}`);
      if (spec.finish) last = await send(spec.finish(last, id), await spec.headers());
      const out = spec.result(last, id);
      if (!out) throw new Error(`${platform.name} finished but gave no clip address. The job is ${id}: save the clip from the site and add it under Film the shots.`);
      let clip: Buffer;
      if (out.base64) clip = Buffer.from(out.base64, "base64");
      else {
        const link = new URL(out.url);
        if (link.protocol !== "https:") throw new Error(`${platform.name} gave a clip address that is not secure.`);
        if (out.auth && !spec.hosts.includes(link.hostname)) throw new Error(`${platform.name} gave a clip address on another site.`);
        const res = await http(link, { headers: out.auth ? await spec.headers() : {}, signal: AbortSignal.timeout(300_000) });
        if (!res.ok) throw new Error(`The clip could not be downloaded from ${platform.name} (${res.status}).`);
        clip = Buffer.from(await res.arrayBuffer());
      }
      if (clip.length < 1000) throw new Error(`${platform.name} sent back something that is not a video clip.`);
      const file = `${job.outBase}.mp4`;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, clip);
      const extra = job.references.filter((r) => RASTER.test(r) && fs.existsSync(r)).length - (picture ? 1 : 0);
      const notes = [seconds !== Math.round(job.seconds) ? `made at ${seconds} s (the site's nearest length); trim it to ${job.seconds} s` : "", extra > 0 ? `${extra} more picture(s) not sent: this site takes one start picture` : ""].filter(Boolean);
      return { file, tool: spec.tool, note: notes.join("; ") };
    },
  };
}
