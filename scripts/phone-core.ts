// Builds what the iPhone and iPad app carries: the shared rules as one script, and The Last Cup as
// one project file with its pictures. Run: npx tsx scripts/phone-core.ts
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { emptyContinuity } from "../shared/continuity";
import type { Project } from "../shared/phone";
import { buildPrompt } from "../shared/prompt";
import { pad2 } from "../shared/types";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const out = path.join(root, "ios", "LahLahDrama", "Story");
const pictures = path.join(root, "public", "samples", "the-last-cup");
process.env.LAHLAH_DRAMA_HOME ??= fs.mkdtempSync(path.join(os.tmpdir(), "lahlah-phone-"));

const { sampleSeries } = await import("../server/sample");
const { interviewArc, interviewContinuity, interviewEpisode, interviewSeries } = await import("../server/sampleInterview");

const pic = (name: string) => (fs.existsSync(path.join(pictures, `${name}.jpg`)) ? `${name}.jpg` : "");
const base = interviewSeries(sampleSeries());
const series = {
  ...base,
  characters: base.characters.map((c) => ({ ...c, reference_image: pic(`char-${c.id}`) })),
  locations: base.locations.map((l) => ({ ...l, backplate: pic(`bg-${l.id}`) })),
};
const arc = interviewArc();
const project: Project = {
  schema: "lahlah-drama-phone/1",
  series,
  arc,
  continuity: { ...emptyContinuity(), ...interviewContinuity() },
  episodes: arc.map(({ n }) => {
    const e = interviewEpisode(n);
    return {
      n, beats: e.beats, script: e.script, shots: e.shots,
      storyboard: e.storyboard.map((p) => ({ ...p, image: pic(`ep${pad2(n)}-shot-${pad2(p.shot)}`) })),
      prompts: e.shots.filter((s) => s.coverage === "generate").map((s) => buildPrompt(series, s)),
    };
  }),
};

fs.rmSync(path.join(out, "pictures"), { recursive: true, force: true });
fs.mkdirSync(path.join(out, "pictures"), { recursive: true });
let copied = 0;
for (const f of fs.readdirSync(pictures)) if (f.endsWith(".jpg")) { fs.copyFileSync(path.join(pictures, f), path.join(out, "pictures", f)); copied++; }
fs.writeFileSync(path.join(out, "the-last-cup.json"), JSON.stringify(project));

const entry = path.join(os.tmpdir(), `lahlah-phone-entry-${process.pid}.ts`);
fs.writeFileSync(entry, `import * as core from ${JSON.stringify(path.join(root, "shared", "phone.ts"))};\n(globalThis as any).LahLah = core;\n`);
execFileSync("bun", ["build", entry, "--format=iife", "--target=browser", "--minify-whitespace", `--outfile=${path.join(out, "core.js")}`], { stdio: "inherit" });
fs.rmSync(entry);
console.log(`core.js ${Math.round(fs.statSync(path.join(out, "core.js")).size / 1024)} KB, the-last-cup.json ${Math.round(fs.statSync(path.join(out, "the-last-cup.json")).size / 1024)} KB, ${copied} pictures`);
