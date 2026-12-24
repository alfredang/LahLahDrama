// The mock media provider: deterministic placeholder stills, clips and voice lines, made on this
// machine with no key and no credits. The same job always produces the same file.
//   image -> an SVG card that shows the prompt
//   video -> an MP4 made with ffmpeg when it is installed (shot number, safe-zone guides, a moving bar);
//            otherwise an SVG still
//   voice -> a short WAV tone
import fs from "node:fs";
import path from "node:path";
import { shapeOf } from "../../../shared/frame";
import { run, toolVersion } from "../../run";
import type { MediaJob, MediaProvider, MediaResult } from "../types";

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}
/** A muted colour picked from the job, so each shot looks different but never changes between runs. */
export function colourFor(s: string): string {
  const h = hash(s) % 360;
  const sat = 0.32;
  const light = 0.3;
  const a = sat * Math.min(light, 1 - light);
  const f = (n: number) => {
    const k = (n + h / 30) % 12;
    return Math.round(255 * (light - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, "0");
  };
  return `${f(0)}${f(8)}${f(4)}`;
}
const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function wrap(text: string, width: number): string[] {
  const out: string[] = [];
  let line = "";
  for (const w of text.split(/\s+/)) {
    if ((line + " " + w).trim().length > width) {
      out.push(line.trim());
      line = w;
    } else line += " " + w;
  }
  if (line.trim()) out.push(line.trim());
  return out;
}

export function svgCard(job: Pick<MediaJob, "label" | "prompt" | "kind"> & { aspect?: string }): string {
  const { width: w, height: h } = shapeOf(job.aspect);
  const bg = colourFor(job.label + job.prompt);
  const top = Math.round(h * 0.1);
  const low = Math.round(h * 0.8);
  const lines = wrap(job.prompt, Math.round(w / 23.5)).slice(0, Math.floor((low - top - 280) / 44));
  const text = lines.map((l, i) => `<text x="60" y="${top + 278 + i * 44}" font-size="30" fill="#ffffff" fill-opacity="0.92">${esc(l)}</text>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w / 2}" height="${h / 2}" font-family="-apple-system,Segoe UI,Arial,sans-serif">
<rect width="${w}" height="${h}" fill="#${bg}"/>
<rect y="0" width="${w}" height="${top}" fill="#000" fill-opacity="0.28"/><rect y="${low}" width="${w}" height="${h - low}" fill="#000" fill-opacity="0.28"/>
<text x="60" y="${Math.round(top * 0.62)}" font-size="34" fill="#fff" fill-opacity="0.8">keep clear: top 10%</text>
<text x="60" y="${low + Math.round((h - low) * 0.58)}" font-size="34" fill="#fff" fill-opacity="0.8">keep clear: bottom 20%</text>
<text x="60" y="${top + 128}" font-size="64" font-weight="700" fill="#fff">${esc(job.label)}</text>
<text x="60" y="${top + 192}" font-size="30" fill="#fff" fill-opacity="0.75">MOCK ${job.kind.toUpperCase()} · placeholder, not AI output</text>
${text}
</svg>
`;
}
// Seven-segment digits drawn with ffmpeg drawbox, so the clip shows its shot number without needing a font.
const SEG: Record<string, string> = { "0": "abcdef", "1": "bc", "2": "abged", "3": "abgcd", "4": "fgbc", "5": "afgcd", "6": "afgedc", "7": "abc", "8": "abcdefg", "9": "abfgcd" };
function digitBoxes(d: string, x: number, y: number, s: number): string[] {
  const t = Math.round(s / 5);
  const r: Record<string, [number, number, number, number]> = {
    a: [x, y, s, t], b: [x + s - t, y, t, s], c: [x + s - t, y + s, t, s], d: [x, y + 2 * s - t, s, t],
    e: [x, y + s, t, s], f: [x, y, t, s], g: [x, y + s - Math.round(t / 2), s, t],
  };
  return [...(SEG[d] ?? "")].map((k) => `drawbox=x=${r[k][0]}:y=${r[k][1]}:w=${r[k][2]}:h=${r[k][3]}:color=white@0.9:t=fill`);
}

export async function ffmpegAvailable(): Promise<boolean> {
  return (await toolVersion(process.env.LAHLAH_FFMPEG || "ffmpeg", ["-version"])) !== null;
}

async function mockClip(job: MediaJob): Promise<string | null> {
  if (!(await ffmpegAvailable())) return null;
  const { width, height } = shapeOf(job.aspect);
  const W = width / 2, H = Math.floor(height / 4) * 2; // half size: quick to make, same shape
  const secs = Math.max(1, Math.min(15, Math.round(job.seconds || 4)));
  const num = (/\d+/.exec(job.label)?.[0] ?? "0").slice(0, 2);
  const boxes = [...num].flatMap((d, i) => digitBoxes(d, 60 + i * 150, 300, 110));
  const vf = [
    `drawbox=x=0:y=0:w=${W}:h=${Math.round(H * 0.1)}:color=black@0.28:t=fill`, // top 10%: keep clear
    `drawbox=x=0:y=${Math.round(H * 0.8)}:w=${W}:h=${Math.round(H * 0.2)}:color=black@0.28:t=fill`, // bottom 20%: keep clear
    ...boxes,
    `drawbox=x=0:y=${Math.round(H * 0.78)}:w='${W}*t/${secs}':h=8:color=white@0.85:t=fill`, // progress bar: proves it is a moving clip
  ].join(",");
  const out = `${job.outBase}.mp4`;
  const r = await run(
    process.env.LAHLAH_FFMPEG || "ffmpeg",
    ["-y", "-hide_banner", "-loglevel", "error", "-f", "lavfi", "-i", `color=c=0x${colourFor(job.label + job.prompt)}:s=${W}x${H}:r=24:d=${secs}`,
      "-f", "lavfi", "-i", `anullsrc=r=44100:cl=stereo`, "-vf", vf, "-t", String(secs), "-c:v", "libx264", "-pix_fmt", "yuv420p", "-preset", "veryfast", "-c:a", "aac", "-shortest", "-movflags", "+faststart", out],
    { timeoutMs: 60_000 },
  );
  return r.code === 0 && fs.existsSync(out) ? out : null;
}

/** A deterministic mono 16-bit WAV tone, written without any tool. */
export function wavTone(seconds: number, freq: number): Buffer {
  const rate = 16000;
  const n = Math.round(rate * seconds);
  const buf = Buffer.alloc(44 + n * 2);
  buf.write("RIFF", 0);
  buf.writeUInt32LE(36 + n * 2, 4);
  buf.write("WAVEfmt ", 8);
  buf.writeUInt32LE(16, 16);
  buf.writeUInt16LE(1, 20);
  buf.writeUInt16LE(1, 22);
  buf.writeUInt32LE(rate, 24);
  buf.writeUInt32LE(rate * 2, 28);
  buf.writeUInt16LE(2, 32);
  buf.writeUInt16LE(16, 34);
  buf.write("data", 36);
  buf.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) {
    const env = Math.min(1, i / 800, (n - i) / 800) * (0.6 + 0.4 * Math.sin((2 * Math.PI * 3 * i) / rate));
    buf.writeInt16LE(Math.round(9000 * env * Math.sin((2 * Math.PI * freq * i) / rate)), 44 + i * 2);
  }
  return buf;
}

export const mockMedia: MediaProvider = {
  id: "mock",
  label: "Mock media (placeholders, no credits)",
  kinds: ["image", "video", "voice"],
  paid: false,
  status: "verified",
  note: "Makes labelled placeholder stills, clips and tones on this machine. Use it to rehearse the whole pipeline before you spend a credit.",
  available: async () => true,
  estimate: async () => 0,
  async generate(job): Promise<MediaResult> {
    fs.mkdirSync(path.dirname(job.outBase), { recursive: true });
    if (job.kind === "voice") {
      const file = `${job.outBase}.wav`;
      fs.writeFileSync(file, wavTone(Math.max(1, Math.min(12, job.seconds || 3)), 180 + (hash(job.label) % 160)));
      return { file, tool: "Mock audio", note: "placeholder tone" };
    }
    if (job.kind === "video") {
      const clip = await mockClip(job);
      if (clip) return { file: clip, tool: "Mock video", note: "placeholder clip made with ffmpeg" };
    }
    const file = `${job.outBase}.svg`;
    fs.writeFileSync(file, svgCard(job), "utf8");
    return { file, tool: job.kind === "video" ? "Mock video" : "Mock image", note: job.kind === "video" ? "ffmpeg not found: placeholder still instead of a clip" : "placeholder still" };
  },
};
