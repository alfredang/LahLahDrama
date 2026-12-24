// The "download everything" ZIP: whole series, any stage, nothing private and no placeholders.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, expect, it } from "vitest";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "lahlah-assets-"));
process.env.LAHLAH_DRAMA_HOME = path.join(tmp, "series");
process.env.LAHLAH_DOWNLOADS = path.join(tmp, "downloads");

const { SAMPLE_ID: id, seedSample } = await import("../server/sample");
const { assetPack } = await import("../server/assetPack");
const { plainPng } = await import("../server/pack");
const { buildPrompt } = await import("../shared/prompt");
const { handle } = await import("../server/api");
const W = await import("../server/workspace");

const root = `${id}-everything`;
const list = (zip: string) => execFileSync("unzip", ["-Z1", zip]).toString().trim().split("\n");
const read = (zip: string, name: string) => execFileSync("unzip", ["-p", zip, `${root}/${name}`]).toString();

beforeAll(() => {
  fs.mkdirSync(process.env.LAHLAH_DRAMA_HOME!, { recursive: true });
  seedSample(true);
});
afterAll(() => fs.rmSync(tmp, { recursive: true, force: true }));

it("packs a series that has only been planned", () => {
  const r = assetPack(id);
  execFileSync("unzip", ["-tq", r.file]); // throws on a damaged archive
  const names = list(r.file);
  for (const f of ["START-HERE.txt", "BRIEF.md", "AI-DISCLOSURE.txt", "series.json", "season.json"]) expect(names).toContain(`${root}/${f}`);
  expect(names.some((n) => n.endsWith(".svg"))).toBe(false); // placeholder drawings
  expect(r.notes.join(" ")).toMatch(/No picture yet for/);
});

it("carries every real picture and clip, and the brief points only at files that are there", () => {
  const dir = W.seriesDir(id);
  const series = W.loadSeries(id);
  const lead = series.characters[0];
  lead.reference_image = "refs/char-lead.png";
  fs.writeFileSync(path.join(dir, lead.reference_image), plainPng(8, 8, "aa5500"));
  W.saveSeries(series);
  const ep = W.loadEpisode(id, 1);
  const shots = ep.shots.filter((s) => s.coverage === "generate");
  W.savePrompts(id, 1, shots.map((s) => buildPrompt(series, s)));
  fs.mkdirSync(path.join(dir, "episodes/ep01/assets"), { recursive: true });
  fs.mkdirSync(path.join(dir, "episodes/ep01/export/clips"), { recursive: true });
  fs.mkdirSync(path.join(dir, ".history"), { recursive: true });
  for (const f of ["episodes/ep01/assets/real-v1.mp4", "episodes/ep01/assets/mock-v1.mp4", "episodes/ep01/export/clips/shot-01.mp4", ".history/old.json", "autopilot.json"]) fs.writeFileSync(path.join(dir, f), "x");
  const row = { shot: String(shots[0].shot), version: "1", prompt: "p", references: "", judgement: "", change: "", accepted: "yes", ai_disclosure: "" };
  W.saveLog(id, 1, [
    { ...row, tool: "Meta AI", asset: "assets/real-v1.mp4" },
    { ...row, shot: String(shots[1].shot), tool: "Mock video", asset: "assets/mock-v1.mp4" },
  ] as never);

  const r = assetPack(id);
  const names = list(r.file).map((n) => n.slice(root.length + 1));
  expect(names).toContain("refs/char-lead.png");
  expect(names).toContain("episodes/ep01/assets/real-v1.mp4");
  for (const f of ["episodes/ep01/assets/mock-v1.mp4", "episodes/ep01/export/clips/shot-01.mp4", ".history/old.json", "autopilot.json"]) expect(names).not.toContain(f);

  const brief = read(r.file, "BRIEF.md");
  expect(brief).toContain("Clip already made: episodes/ep01/assets/real-v1.mp4");
  for (const w of lead.identity) expect(brief).toContain(w);
  for (const s of shots) expect(brief).toContain(`ep01-shot-${String(s.shot).padStart(2, "0")}.mp4`);
  const attached = [...brief.matchAll(/^- (?:Attach|Pictures?): (.+)$/gm)].flatMap((m) => m[1].split(", ")).filter((x) => x.includes("/"));
  expect(attached.length).toBeGreaterThan(0);
  for (const f of attached) expect(names).toContain(f);
  expect(assetPack(id).file).not.toBe(r.file); // an earlier ZIP is never overwritten
});

it("answers over the API", async () => {
  const api = http.createServer((req, res) => void handle(req, res, new URL(req.url!, "http://x")));
  await new Promise<void>((ok) => api.listen(0, "127.0.0.1", ok));
  const res = await fetch(`http://127.0.0.1:${(api.address() as AddressInfo).port}/api/series/${id}/assets`, { method: "POST" });
  const r = (await res.json()) as { file: string; files: number; bytes: number; notes: string[] };
  api.close();
  expect(res.status).toBe(200);
  expect(fs.statSync(r.file).size).toBe(r.bytes);
});
