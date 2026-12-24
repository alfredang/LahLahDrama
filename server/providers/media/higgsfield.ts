// Higgsfield through its official command-line tool (`higgsfield`, also `hf`). The learner signs in
// once with `higgsfield auth login`; LahLah Drama never sees a key. This is the same account the
// Higgsfield tools in Claude use, and the same clips LahLah Video lays out from a hand-off file.
//
// VERIFIED on 20 Nov 2026 with higgsfield 1.2.2, read-only commands only (no job was created):
//   - `higgsfield model list --video|--image|--audio`: seedance_2_5, gpt_image_2_6, text2speech_v2 exist.
//   - `higgsfield model get seedance_2_5`: params aspect_ratio (9:16 allowed), duration (integer, 4 or more),
//     resolution (480p|720p|1080p|4k), mode (t2v|omni_reference|...), image_references, generate_audio.
//     Mode t2v takes no reference media; omni_reference needs at least one.
//   - `higgsfield generate cost <model> --prompt ... --duration N --aspect_ratio 9:16 --resolution 720p --json`
//     answers {"credits": N} and creates nothing (5 s at 720p quoted 35 credits; 480p quoted 15).
//   - `higgsfield generate create --help`: params as `--name value`; media flags --image-references,
//     --start-image, --audio-references accept a local path and upload it; --wait, --wait-timeout, --json.
// UNVERIFIED: `generate create` itself. No paid job was run, so the shape of its `--wait --json`
//   output is not known; mediaUrls() below looks for any media URL in whatever JSON comes back.
//   Voice (text2speech_v2) needs a voice id from `higgsfield voices list`; that path is unverified too.
import fs from "node:fs";
import path from "node:path";
import { run, toolVersion } from "../../run";
import type { MediaJob, MediaProvider, MediaResult } from "../types";

const BIN = () => process.env.LAHLAH_HIGGSFIELD_BIN || "higgsfield";
export const HF = {
  video: () => process.env.LAHLAH_HIGGSFIELD_VIDEO_MODEL || "seedance_2_5",
  image: () => process.env.LAHLAH_HIGGSFIELD_IMAGE_MODEL || "gpt_image_2_6",
  voice: () => process.env.LAHLAH_HIGGSFIELD_VOICE_MODEL || "text2speech_v2",
  resolution: () => process.env.LAHLAH_HIGGSFIELD_RESOLUTION || "720p",
};
const RASTER = /\.(png|jpe?g|webp)$/i;
export const SEEDANCE_MIN_SEC = 4; // from `higgsfield generate cost`: "duration: Input should be greater than or equal to 4"

/** The arguments for one job. Pure, so the tests can check them without touching Higgsfield. */
export function higgsfieldArgs(job: MediaJob, verb: "create" | "cost"): string[] {
  const refs = verb === "create" ? job.references.filter((r) => RASTER.test(r) && fs.existsSync(r)) : []; // a cost quote uploads nothing
  if (job.kind === "video") {
    const a = ["generate", verb, HF.video(), "--prompt", job.prompt, "--aspect_ratio", job.aspect || "9:16", "--duration", String(Math.max(SEEDANCE_MIN_SEC, Math.round(job.seconds))), "--resolution", HF.resolution()];
    if (refs.length) {
      a.push("--mode", "omni_reference");
      for (const r of refs) a.push("--image-references", r);
    }
    return a;
  }
  if (job.kind === "image") {
    const a = ["generate", verb, HF.image(), "--prompt", job.prompt, "--aspect_ratio", job.aspect || "9:16"];
    for (const r of refs) a.push("--image-references", r);
    return a;
  }
  return ["generate", verb, HF.voice(), "--prompt", job.prompt, "--variant", job.voice?.variant || "elevenlabs", "--voice_id", job.voice?.id || "", "--voice_type", job.voice?.type || "preset"];
}

/** Every media URL anywhere in a JSON reply. */
export function mediaUrls(json: unknown): string[] {
  const out: string[] = [];
  const walk = (v: unknown) => {
    if (typeof v === "string") {
      if (/^https?:\/\/\S+\.(mp4|mov|webm|png|jpe?g|webp|mp3|wav|m4a)(\?\S*)?$/i.test(v)) out.push(v);
    } else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(json);
  return [...new Set(out)];
}

export async function higgsfieldCredits(): Promise<number | null> {
  const r = await run(BIN(), ["account", "status", "--json"], { timeoutMs: 30_000 });
  if (r.code !== 0) return null;
  try {
    const c = (JSON.parse(r.stdout) as { credits?: number }).credits; // only the balance is read; the e-mail is ignored
    return typeof c === "number" ? c : null;
  } catch {
    return null;
  }
}

function make(id: string, label: string, kinds: MediaJob["kind"][], note: string): MediaProvider {
  return {
    id,
    label,
    kinds,
    paid: true,
    status: "unverified",
    note,
    available: async () => (await toolVersion(BIN())) !== null,
    async estimate(job) {
      if (job.kind === "voice" && !job.voice?.id) return null;
      const r = await run(BIN(), [...higgsfieldArgs(job, "cost"), "--json"], { timeoutMs: 60_000 });
      if (r.code !== 0) return null;
      try {
        const c = (JSON.parse(r.stdout) as { credits?: number }).credits;
        return typeof c === "number" ? c : null;
      } catch {
        return null;
      }
    },
    async generate(job): Promise<MediaResult> {
      if (job.kind === "voice" && !job.voice?.id) throw new Error("Pick a Higgsfield voice for this character first (run `higgsfield voices list`, then paste the voice id into the character form).");
      const args = [...higgsfieldArgs(job, "create"), "--wait", "--wait-timeout", "20m", "--json"];
      const r = await run(BIN(), args, { timeoutMs: 21 * 60_000 });
      if (r.missing) throw new Error("The Higgsfield CLI is not installed. Install it and run `higgsfield auth login`.");
      if (r.code !== 0) throw new Error(`Higgsfield stopped with an error: ${(r.stderr || r.stdout).trim().slice(0, 400)}`);
      let json: unknown;
      try {
        json = JSON.parse(r.stdout);
      } catch {
        json = r.stdout.split(/\s+/); // not JSON after all: look for a URL in the text
      }
      const url = mediaUrls(json)[0];
      if (!url) throw new Error("Higgsfield finished but no result link was found in its reply. Open higgsfield.ai, download the clip, and drop it into this episode's assets folder.");
      const res = await fetch(url);
      if (!res.ok) throw new Error(`The result link could not be downloaded (${res.status}).`);
      const ext = /\.(\w{3,4})(\?|$)/.exec(url)?.[1]?.toLowerCase() ?? (job.kind === "video" ? "mp4" : job.kind === "image" ? "png" : "mp3");
      const file = `${job.outBase}.${ext}`;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
      const model = job.kind === "video" ? HF.video() : job.kind === "image" ? HF.image() : HF.voice();
      const skipped = job.references.filter((x) => !RASTER.test(x)).length;
      return { file, tool: `Higgsfield ${job.kind === "voice" ? "audio" : job.kind} (${model})`, note: skipped ? `${skipped} reference(s) skipped: Higgsfield needs PNG, JPG or WebP` : "" };
    },
  };
}

export const seedanceOnHiggsfield = make(
  "seedance-2.5",
  "Seedance 2.5 on Higgsfield (video)",
  ["video"],
  "Model seedance_2_5 through the Higgsfield CLI, 9:16, with your character sheet and backplate as image references. Params and cost quotes checked; no paid job was run during the build.",
);
export const higgsfieldImage = make("higgsfield", "Higgsfield image", ["image"], "Character sheets and backplates through the Higgsfield CLI (gpt_image_2_6 by default). Cost quotes checked; no paid job was run during the build.");
export const higgsfieldVoice = make("higgsfield", "Higgsfield voice", ["voice"], "Text to speech through the Higgsfield CLI (text2speech_v2). Needs a voice id per character. Not run during the build.");

// Seedance straight from its maker (BytePlus ModelArk / Volcengine Ark), without Higgsfield.
// STUB: listed so the gap is visible. Neither the endpoint nor a Seedance 2.5 model id was verified,
// so nothing is sent. Use "Seedance 2.5 on Higgsfield" instead.
export const seedanceArkStub: MediaProvider = {
  id: "seedance-ark",
  label: "Seedance 2.5 direct API (not built yet)",
  kinds: ["video"],
  paid: true,
  status: "stub",
  note: "Placeholder only. The direct ModelArk endpoint and model id were not verified, so this provider refuses to run.",
  available: async () => false,
  estimate: async () => null,
  generate: async () => {
    throw new Error("The direct Seedance API is not built yet. Use Seedance 2.5 on Higgsfield.");
  },
};
