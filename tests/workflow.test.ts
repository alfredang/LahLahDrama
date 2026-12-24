// The second sample, picture shapes, the Muse ZIP and the way into LahLah Video.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "lahlah-flow-"));
process.env.LAHLAH_DRAMA_HOME = path.join(tmp, "series");
process.env.LAHLAH_DOWNLOADS = path.join(tmp, "downloads");
process.env.LAHLAH_VIDEO_CONTROL = path.join(tmp, "control.json");

const { newSeries, seedInterview } = await import("../server/sample");
const { INTERVIEW_ID: id, INTERVIEW_COUNT } = await import("../server/sampleInterview");
const W = await import("../server/workspace");
const P = await import("../server/pipeline");
const R = await import("../shared/rules");
const { checkContinuity } = await import("../shared/continuity");
const { musePack, readClipName, clipName } = await import("../server/musePack");
const { exportPack, joinPacks } = await import("../server/exportPack");
const { openInVideo } = await import("../server/lahlahVideo");
const { handle } = await import("../server/api");
const { plainPng } = await import("../server/pack");
const { characterSheetPrompt } = await import("../shared/prompt");
const { scenesOf } = await import("../shared/scenes");

const failed = (c: { name: string; checks: { ok: boolean; level?: string; rule: string }[] }) => c.checks.filter((k) => !k.ok && k.level !== "advice").map((k) => `${c.name}: ${k.rule}`);
const episodes = Array.from({ length: INTERVIEW_COUNT }, (_, i) => i + 1);

let api: http.Server;
let base = "";
const call = async (method: string, route: string, body?: unknown) => {
  const res = await fetch(base + route, { method, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, json: (await res.json()) as Record<string, any> };
};
beforeAll(async () => {
  fs.mkdirSync(process.env.LAHLAH_DRAMA_HOME!, { recursive: true });
  expect(seedInterview()).toBe(true);
  api = http.createServer((req, res) => void handle(req, res, new URL(req.url!, "http://x")));
  await new Promise<void>((ok) => api.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
});
afterAll(() => {
  api.close();
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
});

describe("The Last Cup", () => {
  it("passes every course rule, series and episodes", () => {
    const series = W.loadSeries(id);
    const season = W.loadSeason(id);
    expect([...R.checkSeries(series, season.episodes), checkContinuity(series, season.episodes, W.loadContinuity(id))].flatMap(failed)).toEqual([]);
    for (const n of episodes) expect(P.episodeChecks(id, n).flatMap((c) => failed(c).map((x) => `ep ${n} ${x}`))).toEqual([]);
  });
  it("has every detail filled in: genre, scenes, boards, prompts and a face for each shot", () => {
    const series = W.loadSeries(id);
    expect(series.genre).toBeTruthy();
    for (const n of episodes) {
      const ep = W.loadEpisode(id, n);
      expect(ep.storyboard.map((p) => p.shot)).toEqual(ep.shots.map((s) => s.shot));
      expect(ep.storyboard.every((p) => p.composition && p.camera && p.mood)).toBe(true);
      expect(ep.prompts.map((p) => p.shot)).toEqual(ep.shots.filter((s) => s.coverage === "generate").map((s) => s.shot));
      for (const s of ep.shots) {
        const p = ep.prompts.find((x) => x.shot === s.shot);
        if (!p) continue;
        expect(p.character, `ep ${n} shot ${s.shot}`).toBe(s.character);
        expect(s.location.toLowerCase(), `ep ${n} shot ${s.shot}`).toContain(series.locations.find((l) => l.id === p.location_id)!.name.toLowerCase());
      }
      expect(scenesOf(ep.shots, series.locations).length).toBeGreaterThan(0);
    }
  });
  it("is never written over", () => expect(seedInterview()).toBe(false));
  it("asks for the three-panel sheet", () => {
    const s = W.loadSeries(id);
    const p = characterSheetPrompt(s, s.characters[0]);
    for (const w of ["three equal panels", "cropped at the neck", "from the back", "face close-up", "mid-grey", "emerald green blazer"]) expect(p).toContain(w);
  });
});

describe("Muse pack", () => {
  it("reads a clip's name back, whatever the browser added", () => {
    expect(readClipName(`${clipName(3, 7)}.mp4`)).toEqual({ episode: 3, shot: 7 });
    expect(readClipName("EP01-Shot-02 (1).mp4")).toEqual({ episode: 1, shot: 2 });
    expect(readClipName("holiday.mp4")).toBeNull();
  });
  it("puts a sound ZIP in Downloads, with real pictures only", () => {
    const s = W.loadSeries(id);
    fs.writeFileSync(W.inside(id, "refs/char-rachel.png"), plainPng(8, 4, "336699"));
    W.saveSeries({ ...s, characters: s.characters.map((c) => (c.id === "rachel" ? { ...c, reference_image: "refs/char-rachel.png" } : { ...c, reference_image: `refs/none-${c.id}.svg` })) });
    const r = musePack(id, episodes);
    expect(path.dirname(r.file)).toBe(process.env.LAHLAH_DOWNLOADS);
    if (process.platform !== "win32") execFileSync("unzip", ["-t", r.file]);
    const list = process.platform === "win32" ? "" : execFileSync("unzip", ["-Z1", r.file]).toString();
    if (list) {
      for (const f of ["START-HERE.txt", "clips.json", "characters/rachel.png", "ep01/storyboard.html", "ep06/prompts.txt"]) expect(list).toContain(f);
      expect(list).not.toContain(".svg");
      const clips = JSON.parse(execFileSync("unzip", ["-p", r.file, `${id}-muse/clips.json`]).toString()).clips;
      expect(clips).toHaveLength(r.clips);
      expect(clips[1]).toMatchObject({ save_as: "ep01-shot-02.mp4", aspect: "9:16" });
      expect(clips[1].attach).toContain("characters/rachel.png");
      expect(clips[1].prompt).toContain("Do you know what this jacket cost?");
      expect(clips[1].prompt).toContain("emerald green blazer");
    }
    expect(r.notes.join(" ")).toContain("Marcus Thio");
    expect(musePack(id, [1]).file).not.toBe(musePack(id, [1]).file); // an earlier ZIP is never overwritten
  });
});

describe("LahLah Video", () => {
  const seen: { route: string; key?: string; body?: any }[] = [];
  let project: Record<string, unknown> = {};
  let video: http.Server;
  beforeAll(async () => {
    video = http.createServer((req, res) => {
      const chunks: Buffer[] = [];
      req.on("data", (c) => chunks.push(c));
      req.on("end", () => {
        seen.push({ route: `${req.method} ${req.url}`, key: req.headers.authorization, body: chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : undefined });
        res.end(JSON.stringify({ project }));
      });
    });
    await new Promise<void>((ok) => video.listen(0, "127.0.0.1", ok));
    fs.writeFileSync(process.env.LAHLAH_VIDEO_CONTROL!, JSON.stringify({ baseUrl: `http://127.0.0.1:${(video.address() as AddressInfo).port}`, apiKey: "test-key" }));
  });
  afterAll(() => void video.close());

  it("puts the whole series on one timeline, stills holding the place of unfilmed shots", async () => {
    process.env.LAHLAH_FFMPEG = "no-ffmpeg-in-this-test";
    for (const n of episodes) await exportPack(id, n);
    delete process.env.LAHLAH_FFMPEG;
    const { file } = joinPacks(id, episodes);
    const edit = JSON.parse(fs.readFileSync(file, "utf8"));
    expect(edit.clips.filter((c: { id: string }) => !c.id.endsWith("-CARD"))).toHaveLength(episodes.reduce((t, n) => t + W.loadEpisode(id, n).shots.length, 0));
    expect(edit.clips.reduce((t: number, c: { duration: number }) => t + c.duration, 0)).toBe(60 * episodes.length);
    for (const c of edit.clips) expect(fs.existsSync(path.join(path.dirname(file), c.src)), c.src).toBe(true);
    expect(edit.captions.at(-1).end).toBeGreaterThan(300);
    expect(edit.clips[7].caption).toBe("EP 2 · TOMORROW 8PM");
    // Episode 2 ends on a typed name, then the card: two clips, so the card's words never sit on the shot.
    expect(edit.clips.filter((c: { id: string }) => c.id.startsWith("E02-SH08")).map((c: { duration: number; caption: string }) => [c.duration, c.caption])).toEqual([[6, "SEAH KOPI"], [3, "EP 3 · TOMORROW 8PM"]]);
  }, 60_000);
  it("asks before it replaces work that was never saved, and changes nothing until then", async () => {
    project = { name: "My own edit", path: null, clips: 4, unsavedChanges: false };
    const r = await call("POST", `/api/series/${id}/video`, { episodes: [1] });
    expect(r.json).toMatchObject({ opened: false, replaces: "My own edit" });
    expect(seen.some((s) => s.route.includes("handoff"))).toBe(false);
    const yes = await call("POST", `/api/series/${id}/video`, { episodes: [1], replace: true });
    expect(yes.json.opened).toBe(true);
    expect(JSON.stringify(yes.json)).not.toContain("test-key");
    const sent = seen.find((s) => s.route === "POST /v1/handoff")!;
    expect(sent.key).toBe("Bearer test-key");
    expect(fs.existsSync(sent.body.path)).toBe(true);
  }, 60_000);
  it("will not send the key to another computer", async () => {
    const good = fs.readFileSync(process.env.LAHLAH_VIDEO_CONTROL!, "utf8");
    fs.writeFileSync(process.env.LAHLAH_VIDEO_CONTROL!, JSON.stringify({ baseUrl: "http://example.com", apiKey: "test-key" }));
    await expect(openInVideo("/x", "x", true)).rejects.toThrow();
    fs.writeFileSync(process.env.LAHLAH_VIDEO_CONTROL!, good);
  });
});

describe("shapes", () => {
  it("starts vertical, or in the shape you pick", () => {
    expect(newSeries("Tall", 6, 60).format).toMatchObject({ aspect_ratio: "9:16", resolution: "1080x1920" });
    expect(newSeries("Wide", 6, 60, "16:9").format).toMatchObject({ aspect_ratio: "16:9", resolution: "1920x1080" });
    expect(newSeries("Odd", 6, 60, "7:3").format.aspect_ratio).toBe("9:16");
  });
  it("turns the resolution and the unfilmed prompts with the shape", async () => {
    P.buildEdl(id, 2);
    const s = W.loadSeries(id);
    const r = await call("PUT", `/api/series/${id}`, { series: { ...s, format: { ...s.format, aspect_ratio: "16:9" } } });
    expect(r.json.series.format.resolution).toBe("1920x1080");
    const ep = W.loadEpisode(id, 2);
    expect(ep.prompts.every((p) => p.parts.shot_type.includes("landscape 16:9") && !p.parts.shot_type.includes("vertical"))).toBe(true);
    expect(P.episodeChecks(id, 2).flatMap(failed).filter((x) => /16|9:/.test(x))).toEqual([]);
  });
  it("reports what each episode still needs", async () => {
    const r = await call("GET", `/api/series/${id}/ready`);
    expect(r.json.episodes).toHaveLength(6);
    expect(r.json.episodes[0]).toMatchObject({ n: 1, missing: [], clips: { have: 0, of: 7 } });
  });
});
