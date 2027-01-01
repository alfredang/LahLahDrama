// The video sites reached with the learner's own key. Each Spec below was written from that site's
// public API pages as read on 1 Jan 2027 (the page is named above each one). NOT ONE WAS RUN with a
// real key: every provider here is "unverified" until a real shot is filmed through it. Field names,
// model ids and limits are as documented that day; a model id can be changed without a rebuild with
// LAHLAH_<SITE>_MODEL in .env.
//
// Every site here takes the first picture of a shot (the character sheet) straight from this computer,
// as base64. Sites whose API takes a picture only by public web address (Akool, Pika, Higgsfield's REST
// API, Replicate above 256 KB) are not here: film those by hand from the ZIP.
import crypto from "node:crypto";
import type { MediaJob } from "../types";
import { at, fit, key, restVideo, text, type Picture, type Spec } from "./rest";

const clamp = (job: MediaJob, lo: number, hi: number) => Math.max(lo, Math.min(hi, Math.round(job.seconds || lo)));
/** The site's own name for the series' shape. 4:5 is rare: the nearest upright shape stands in. */
const ratio = (job: MediaJob, allowed: string[]) => (allowed.includes(job.aspect) ? job.aspect : job.aspect === "4:5" && allowed.includes("3:4") ? "3:4" : allowed.includes("9:16") ? "9:16" : allowed[0]);
const model = (site: string, dflt: string) => process.env[`LAHLAH_${site}_MODEL`]?.trim() || dflt;
const bearer = (name: string) => () => ({ authorization: `Bearer ${key(name)}` });
const oneOf = (v: string | undefined, wait: string[], done: string[]): "wait" | "done" | "failed" => (v && done.includes(v) ? "done" : !v || wait.includes(v) ? "wait" : "failed");

// Kling 4.0. https://kling.ai/document-api/api/video/4-0/video-omni (+ get-started/authentication).
// Unconfirmed: whether first_frame wants raw base64 or a data: address; raw is sent, as in Kling's older API.
const kling: Spec = {
  id: "kling-api", platform: "kling", label: "Kling AI (your API key)", tool: "Kling AI video (kling-4.0)",
  note: "Kling 4.0 through Kling's own API, 3 to 30 seconds, with the character sheet as the first picture. Written from Kling's API pages; no shot has been filmed through it yet.",
  hosts: ["api-singapore.klingai.com"],
  seconds: (j) => clamp(j, 3, 30),
  headers: bearer("KLING_API_KEY"),
  create: (j, s, p) => ({ url: `https://api-singapore.klingai.com/omni-video/${model("KLING", "kling-4.0")}`, body: { contents: [{ type: "prompt", text: j.prompt }, ...(p ? [{ type: "first_frame", url: p.base64 }] : [])], settings: { duration: s, aspect_ratio: ratio(j, ["9:16", "16:9", "1:1", "3:4", "4:3", "21:9"]), resolution: "1080p" } } }),
  jobId: (r) => text(r, "data.id"),
  poll: (id) => ({ url: `https://api-singapore.klingai.com/tasks?task_ids=${encodeURIComponent(id)}` }),
  state: (r) => (at(r, "data.0") === undefined ? "wait" : oneOf(text(r, "data.0.status"), ["submitted", "processing"], ["succeeded"])),
  result: (r) => { const url = text(r, "data.0.outputs.0.url"); return url ? { url } : undefined; },
  error: (r) => text(r, "data.0.message") ?? text(r, "message"),
};

// HeyGen Video 1. https://developers.heygen.com/docs/reference/create-heygen-video.md
// With a picture the clip follows the picture's shape, so aspect_ratio is sent for text only.
const heygen: Spec = {
  id: "heygen-api", platform: "heygen", label: "HeyGen (your API key)", tool: "HeyGen video (heygen-video-1)",
  note: "HeyGen Video 1 through HeyGen's API, 5 to 30 seconds. With a picture the clip takes the picture's shape. Written from HeyGen's API pages; no shot has been filmed through it yet.",
  hosts: ["api.heygen.com"],
  seconds: (j) => clamp(j, 5, 30),
  headers: () => ({ "x-api-key": key("HEYGEN_API_KEY") }),
  create: (j, s, p) => ({ url: "https://api.heygen.com/v3/models/videos", body: p ? { model: model("HEYGEN", "heygen-video-1"), mode: "image_to_video", prompt: j.prompt, image: { type: "base64", media_type: p.mime, data: p.base64 }, duration: s } : { model: model("HEYGEN", "heygen-video-1"), mode: "text_to_video", prompt: j.prompt, duration: s, resolution: "768p", aspect_ratio: ratio(j, ["9:16", "16:9", "1:1", "3:4", "4:3", "21:9"]) } }),
  jobId: (r) => text(r, "data.video_id"),
  poll: (id) => ({ url: `https://api.heygen.com/v3/models/videos/${encodeURIComponent(id)}` }),
  state: (r) => oneOf(text(r, "data.status"), ["pending", "processing"], ["completed"]),
  result: (r) => { const url = text(r, "data.video_url"); return url ? { url } : undefined; },
  error: (r) => text(r, "data.failure_message") ?? text(r, "error.message") ?? text(r, "message"),
};

// OpenArt. https://platform.openart.ai/docs/reference/create-video and /get-video.
// Unconfirmed: the length and size limits of seedance-2.5 on OpenArt (only "happywan" was read): 4 to 15 s is sent.
const openart: Spec = {
  id: "openart-api", platform: "openart", label: "OpenArt (your API key)", tool: "OpenArt video (seedance-2.5)",
  note: "OpenArt's developer API, model seedance-2.5 unless you set LAHLAH_OPENART_MODEL. Its credits are separate from the OpenArt website's. Written from OpenArt's API pages; no shot has been filmed through it yet.",
  hosts: ["platform.openart.ai"],
  seconds: (j) => clamp(j, 4, 15),
  headers: bearer("OPENART_API_KEY"),
  create: (j, s, p) => ({ url: "https://platform.openart.ai/api/v1/videos", body: { model: model("OPENART", "seedance-2.5"), prompt: j.prompt, duration: s, resolution: "1080p", ...(p ? { first_frame: p.dataUri } : { aspect_ratio: ratio(j, ["9:16", "16:9", "1:1", "3:4", "4:3", "21:9"]) }) } }),
  jobId: (r) => text(r, "id"),
  poll: (id) => ({ url: `https://platform.openart.ai/api/v1/videos/${encodeURIComponent(id)}` }),
  state: (r) => oneOf(text(r, "status"), ["queued", "in_progress"], ["completed"]),
  result: (r) => { const url = text(r, "output.url"); return url ? { url } : undefined; },
  error: (r) => text(r, "error.message"),
};

// Runway. https://docs.dev.runwayml.com/api.md (X-Runway-Version 2024-11-06).
const RUNWAY_SIZE: Record<string, string> = { "9:16": "720:1280", "16:9": "1280:720", "1:1": "960:960", "4:5": "832:1104" };
const runway: Spec = {
  id: "runway-api", platform: "runway", label: "Runway (your API secret)", tool: "Runway video (gen4.5)",
  note: "Runway Gen-4.5 through Runway's API, 2 to 10 seconds. Without a picture only vertical and wide are offered. Written from Runway's API pages; no shot has been filmed through it yet.",
  hosts: ["api.dev.runwayml.com"],
  seconds: (j) => clamp(j, 2, 10),
  headers: () => ({ authorization: `Bearer ${key("RUNWAYML_API_SECRET")}`, "x-runway-version": "2024-11-06" }),
  create: (j, s, p) => (p ? { url: "https://api.dev.runwayml.com/v1/image_to_video", body: { model: model("RUNWAY", "gen4.5"), promptText: j.prompt.slice(0, 1000), promptImage: p.dataUri, ratio: RUNWAY_SIZE[j.aspect] ?? "720:1280", duration: s } } : { url: "https://api.dev.runwayml.com/v1/text_to_video", body: { model: model("RUNWAY", "gen4.5"), promptText: j.prompt.slice(0, 1000), ratio: j.aspect === "16:9" ? "1280:720" : "720:1280", duration: s } }),
  jobId: (r) => text(r, "id"),
  poll: (id) => ({ url: `https://api.dev.runwayml.com/v1/tasks/${encodeURIComponent(id)}` }),
  state: (r) => oneOf(text(r, "status"), ["PENDING", "THROTTLED", "RUNNING"], ["SUCCEEDED"]),
  result: (r) => { const url = text(r, "output.0"); return url ? { url } : undefined; },
  error: (r) => text(r, "failure") ?? text(r, "error"),
};

// Luma Agents API. https://docs.agents.lumalabs.ai/guides/videos/generation/
// A clip that starts from a picture is 5 seconds: the site does not allow 10 with a start picture.
const luma: Spec = {
  id: "luma-api", platform: "luma", label: "Luma (your API key)", tool: "Luma video (ray-3.2)",
  note: "Luma Ray 3.2 through the Luma Agents API. 5 seconds from a picture; 5 or 10 from words alone. Written from Luma's API pages; no shot has been filmed through it yet.",
  hosts: ["agents.lumalabs.ai"],
  seconds: (j) => (j.references.length ? 5 : fit(j.seconds, [5, 10])),
  headers: bearer("LUMA_AGENTS_API_KEY"),
  create: (j, s, p) => ({ url: "https://agents.lumalabs.ai/v1/generations", body: { model: model("LUMA", "ray-3.2"), type: "video", prompt: j.prompt, aspect_ratio: ratio(j, ["9:16", "16:9", "1:1", "3:4", "4:3", "21:9"]), video: { resolution: "720p", duration: `${p ? 5 : s}s`, ...(p && { start_frame: { data: p.base64, media_type: p.mime } }) } } }),
  jobId: (r) => text(r, "id"),
  poll: (id) => ({ url: `https://agents.lumalabs.ai/v1/generations/${encodeURIComponent(id)}` }),
  state: (r) => oneOf(text(r, "state"), ["queued", "processing"], ["completed"]),
  result: (r) => { const url = text(r, "output.0.url"); return url ? { url } : undefined; },
  error: (r) => text(r, "failure_reason") ?? text(r, "detail"),
};

// MiniMax (Hailuo), the v2 API. https://platform.minimax.io/docs/api-reference/video-generation-v2-create.md
const minimax: Spec = {
  id: "minimax-api", platform: "hailuo", label: "Hailuo / MiniMax (your API key)", tool: "MiniMax video (MiniMax-H3)",
  note: "MiniMax H3 (the model behind Hailuo) through MiniMax's API, 4 to 15 seconds, with sound. Written from MiniMax's API pages; no shot has been filmed through it yet.",
  hosts: ["api.minimax.io"],
  seconds: (j) => clamp(j, 4, 15),
  headers: bearer("MINIMAX_API_KEY"),
  create: (j, s, p) => ({ url: "https://api.minimax.io/v2/video_generation", body: { model: model("MINIMAX", "MiniMax-H3"), content: [{ type: "text", text: j.prompt }, ...(p ? [{ type: "image_url", image_url: { url: p.dataUri }, role: "first_frame" }] : [])], duration: s, resolution: "768P", ...(!p && { ratio: ratio(j, ["9:16", "16:9", "1:1", "3:4", "4:3", "21:9"]) }) } }),
  jobId: (r) => text(r, "task_id"),
  poll: (id) => ({ url: `https://api.minimax.io/v2/query/video_generation/${encodeURIComponent(id)}` }),
  state: (r) => oneOf(text(r, "task.status"), ["queued", "running"], ["succeeded"]),
  result: (r) => { const url = text(r, "task.content.url"); return url ? { url } : undefined; },
  error: (r) => text(r, "task.error.message") ?? text(r, "base_resp.status_msg"),
};

// Google Gemini Omni (Veo left the Gemini API on 22 Oct 2026). https://ai.google.dev/gemini-api/docs/omni
// One request that answers when the clip is made, with the clip inside the answer.
const omniVideo = (r: unknown): Record<string, unknown> | undefined => {
  for (const step of (at(r, "steps") as unknown[] | undefined) ?? []) for (const c of (at(step, "content") as unknown[] | undefined) ?? []) if (at(c, "type") === "video") return c as Record<string, unknown>;
  return undefined;
};
const gemini: Spec = {
  id: "gemini-api", platform: "gemini", label: "Google Gemini Omni (your API key)", tool: "Gemini video (gemini-omni-1.2-flash)",
  note: "Gemini Omni through the Gemini API, 3 to 15 seconds, vertical or wide only, with speech and sound. Written from Google's API pages; no shot has been filmed through it yet.",
  hosts: ["generativelanguage.googleapis.com"],
  seconds: (j) => clamp(j, 3, 15),
  headers: () => ({ "x-goog-api-key": key("GEMINI_API_KEY") }),
  create: (j, s, p) => ({ url: "https://generativelanguage.googleapis.com/v1beta/interactions", timeoutMs: 15 * 60_000, body: { model: model("GEMINI", "gemini-omni-1.2-flash"), input: p ? [{ type: "image", data: p.base64, mime_type: p.mime }, { type: "text", text: j.prompt }] : j.prompt, response_format: { type: "video", aspect_ratio: j.aspect === "16:9" ? "16:9" : "9:16", duration: `${s}s`, resolution: "720p" } } }),
  jobId: (r) => text(r, "id") ?? (omniVideo(r) ? "done" : undefined),
  poll: (id) => ({ url: `https://generativelanguage.googleapis.com/v1beta/interactions/${encodeURIComponent(id)}` }),
  state: (r) => (omniVideo(r) ? "done" : text(r, "status") === "failed" || at(r, "error") ? "failed" : text(r, "status") === "completed" ? "failed" : "wait"),
  result: (r) => { const v = omniVideo(r); const uri = typeof v?.uri === "string" ? v.uri : ""; return typeof v?.data === "string" ? { url: "", base64: v.data } : uri ? { url: uri, auth: true } : undefined; },
  error: (r) => text(r, "error.message"),
};

// fal.ai queue. https://fal.ai/docs/api-reference/inference-api/index.md and the Seedance 2.0 model page.
// Unconfirmed: that image_url takes a data: address (the page shows a web address).
const fal: Spec = {
  id: "fal-api", platform: "fal", label: "fal.ai (your API key)", tool: "fal.ai video (seedance-2.0)",
  note: "Seedance 2.0 on fal.ai, 4 to 15 seconds. Set LAHLAH_FAL_MODEL for another model. Written from fal's API pages; whether it takes a picture straight from this computer is not confirmed, and no shot has been filmed through it yet.",
  hosts: ["queue.fal.run"],
  seconds: (j) => clamp(j, 4, 15),
  headers: () => ({ authorization: `Key ${key("FAL_KEY")}` }),
  create: (j, s, p) => ({ url: `https://queue.fal.run/${model("FAL", p ? "bytedance/seedance-2.0/image-to-video" : "bytedance/seedance-2.0/text-to-video")}`, body: { prompt: j.prompt, ...(p && { image_url: p.dataUri }), duration: String(s), aspect_ratio: ratio(j, ["9:16", "16:9", "1:1", "21:9"]), resolution: "720p" } }),
  jobId: (r) => text(r, "status_url"), // the site says where to ask
  poll: (statusUrl) => ({ url: statusUrl }),
  state: (r) => (text(r, "status") === "COMPLETED" ? (at(r, "error") ? "failed" : "done") : "wait"),
  finish: (r) => ({ url: text(r, "response_url") ?? "" }),
  result: (r) => { const url = text(r, "video.url"); return url ? { url } : undefined; },
  error: (r) => text(r, "error") ?? text(r, "detail"),
};

// Vidu. https://platform.vidu.com/docs/api-reference/video-models/vidu-q3/image-to-video.md
const vidu: Spec = {
  id: "vidu-api", platform: "vidu", label: "Vidu (your API key)", tool: "Vidu video (viduq3)",
  note: "Vidu Q3 through Vidu's API, 1 to 16 seconds, with sound. Written from Vidu's API pages; no shot has been filmed through it yet.",
  hosts: ["api.vidu.com"],
  seconds: (j) => clamp(j, 1, 16),
  headers: () => ({ authorization: `Token ${key("VIDU_API_KEY")}` }),
  create: (j, s, p) => (p ? { url: "https://api.vidu.com/ent/v2/img2video", body: { model: model("VIDU", "viduq3-turbo"), images: [p.dataUri], prompt: j.prompt, duration: s, resolution: "720p" } } : { url: "https://api.vidu.com/ent/v2/text2video", body: { model: model("VIDU", "viduq3-pro"), prompt: j.prompt, duration: s, aspect_ratio: ratio(j, ["9:16", "16:9", "1:1", "3:4", "4:3"]), resolution: "720p" } }),
  jobId: (r) => text(r, "task_id"),
  poll: (id) => ({ url: `https://api.vidu.com/ent/v2/tasks/${encodeURIComponent(id)}/creations` }),
  state: (r) => oneOf(text(r, "state"), ["created", "queueing", "processing"], ["success"]),
  result: (r) => { const url = text(r, "creations.0.url"); return url ? { url } : undefined; },
  error: (r) => text(r, "err_code") ?? text(r, "message"),
};

// PixVerse. https://docs.platform.pixverse.ai (text-to-video, image-to-video, query-task-status).
// A picture is uploaded first; the upload answers with a number that the clip request names.
const pixverseHeaders = () => ({ "api-key": key("PIXVERSE_API_KEY"), "ai-trace-id": crypto.randomUUID() });
const pixverse: Spec = {
  id: "pixverse-api", platform: "pixverse", label: "PixVerse (your API key)", tool: "PixVerse video (v7)",
  note: "PixVerse v7 through PixVerse's API. Written from PixVerse's API pages; no shot has been filmed through it yet.",
  hosts: ["app-api.pixverse.ai"],
  seconds: (j) => clamp(j, 3, 60),
  headers: pixverseHeaders,
  upload: (p: Picture) => ({ url: "https://app-api.pixverse.ai/openapi/v2/image/upload", field: "image", read: (r) => text(r, "Resp.img_id") }),
  create: (j, s, p) => (p?.remote ? { url: "https://app-api.pixverse.ai/openapi/v2/video/img/generate", body: { model: model("PIXVERSE", "v7"), prompt: j.prompt, img_id: Number(p.remote), duration: s, quality: "720p" } } : { url: "https://app-api.pixverse.ai/openapi/v2/video/text/generate", body: { model: model("PIXVERSE", "v7"), prompt: j.prompt, duration: s, quality: "720p", aspect_ratio: ratio(j, ["9:16", "16:9", "1:1", "3:4", "4:3", "2:3", "3:2", "21:9"]) } }),
  jobId: (r) => text(r, "Resp.video_id"),
  poll: (id) => ({ url: `https://app-api.pixverse.ai/openapi/v2/video/result/${encodeURIComponent(id)}` }),
  state: (r) => { const s = text(r, "Resp.status"); return s === "1" ? "done" : s === "7" || s === "8" ? "failed" : "wait"; },
  result: (r) => { const url = text(r, "Resp.url"); return url ? { url } : undefined; },
  error: (r) => (text(r, "Resp.status") === "7" ? "the site's content check refused it" : text(r, "ErrMsg")),
};

// Seedance from its maker, BytePlus ModelArk. https://docs.byteplus.com/en/docs/ModelArk/1520757 and /1521309.
// The request was put together from the field tables: the page showed no complete example.
const ark: Spec = {
  id: "seedance-ark", platform: "seedance", label: "Seedance direct (your BytePlus key)", tool: "Seedance video (dreamina-seedance-2-5)",
  note: "Seedance 2.5 straight from BytePlus ModelArk, 4 to 30 seconds, with sound. Put together from BytePlus's field tables; no shot has been filmed through it yet.",
  hosts: ["ark.ap-southeast.bytepluses.com"],
  seconds: (j) => clamp(j, 4, 30),
  headers: bearer("ARK_API_KEY"),
  create: (j, s, p) => ({ url: "https://ark.ap-southeast.bytepluses.com/api/v3/contents/generations/tasks", body: { model: model("SEEDANCE", "dreamina-seedance-2-5-260628"), content: [{ type: "text", text: j.prompt }, ...(p ? [{ type: "image_url", image_url: { url: p.dataUri }, role: "first_frame" }] : [])], ratio: p ? "adaptive" : ratio(j, ["9:16", "16:9", "1:1", "3:4", "4:3", "21:9"]), duration: s, resolution: "720p" } }),
  jobId: (r) => text(r, "id"),
  poll: (id) => ({ url: `https://ark.ap-southeast.bytepluses.com/api/v3/contents/generations/tasks/${encodeURIComponent(id)}` }),
  state: (r) => oneOf(text(r, "status"), ["queued", "running"], ["succeeded"]),
  result: (r) => { const url = text(r, "content.video_url"); return url ? { url } : undefined; },
  error: (r) => text(r, "error.message"),
};

export const REST_SPECS: Spec[] = [kling, heygen, openart, runway, luma, minimax, gemini, fal, vidu, pixverse, ark];
export const REST_VIDEO = REST_SPECS.map(restVideo);
