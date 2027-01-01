// The story flow, the genres and the video sites: what the new pages read. No key, no network.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const HOME = fs.mkdtempSync(path.join(os.tmpdir(), "lahlah-drama-flow-"));
process.env.LAHLAH_DRAMA_HOME = HOME;
process.env.LAHLAH_DRAMA_KEYS = path.join(HOME, "keys", "keys.env"); // never the learner's real keys file
process.env.LAHLAH_VIDEO_CONTROL = path.join(HOME, "no-video", "control.json");

const W = await import("../server/workspace");
const { seedInterview, seedSample, SAMPLE_ID } = await import("../server/sample");
const { flowEpisode, flowProgress } = await import("../shared/flow");
const { GENRES, findGenre, genreOf } = await import("../shared/genres");
const { FILM_TOOLS, toolInfo } = await import("../shared/tools");
const { PLATFORMS, rateEnv } = await import("../shared/platforms");
const { MEDIA, media } = await import("../server/providers/registry");
const { REST_SPECS } = await import("../server/providers/media/restSites");
const { testWith } = await import("../server/providers/media/rest");
const K = await import("../server/keys");
const { redact } = await import("../server/env");
const P = await import("../server/pipeline");
const { videoStatus } = await import("../server/lahlahVideo");

const real = (id: string) => (rel: string) => /\.(png|jpe?g|webp)$/i.test(rel) && fs.existsSync(W.inside(id, rel));
const flow = (id: string) => W.loadSeason(id).episodes.map((arc) => flowEpisode(W.loadSeries(id), arc, W.loadEpisode(id, arc.n), real(id)));
let cup = "";

beforeAll(() => {
  seedSample();
  seedInterview();
  cup = W.listSeries().find((s) => s.title === "The Last Cup")!.id;
});
afterAll(() => {
  testWith(null);
  fs.rmSync(HOME, { recursive: true, force: true });
  for (const p of PLATFORMS) for (const k of p.keys) delete process.env[k.env];
});

describe("story flow", () => {
  it("gives every episode its people, its places and seven steps in order", () => {
    const eps = flow(cup);
    expect(eps).toHaveLength(6);
    const series = W.loadSeries(cup);
    for (const e of eps) {
      expect(e.steps.map((s) => s.id)).toEqual(["outline", "script", "shots", "storyboard", "prompts", "film", "edit"]);
      expect(e.cast.length, `episode ${e.n} cast`).toBeGreaterThan(0);
      expect(e.places.length, `episode ${e.n} places`).toBeGreaterThan(0);
      for (const c of e.cast) expect(series.characters.map((x) => x.id)).toContain(c);
      for (const l of e.places) expect(series.locations.map((x) => x.id)).toContain(l);
      expect(e.shots).toHaveLength(W.loadEpisode(cup, e.n).shots.length);
      expect(flowProgress(e)).toBeGreaterThan(0);
      expect(flowProgress(e)).toBeLessThanOrEqual(1);
    }
  });
  it("counts a practice placeholder as no picture, and points at the first step still open", () => {
    const e = flow(SAMPLE_ID)[0];
    expect(e.steps.find((s) => s.id === "outline")!.done).toBe(true);
    expect(e.shots.every((s) => s.frame === "" || /\.(png|jpe?g|webp)$/.test(s.frame))).toBe(true);
    expect(e.next).not.toBe("outline");
    const empty = flowEpisode(W.loadSeries(SAMPLE_ID), { n: 99, title: "", hook: "", turn: "", cliffhanger: "", stakes: 1, open_question: "", payoff: "", status: "planned" }, { n: 99, arc: null, beats: [], script: null, shots: [], storyboard: [], prompts: [], log: [], edl: [], assets: [], exported: [] }, () => false);
    expect(empty.next).toBe("outline");
    expect(flowProgress(empty)).toBe(0);
  });
});

describe("genres", () => {
  it("offers many genres, each with three storylines long enough to start a series", () => {
    expect(GENRES.length).toBeGreaterThanOrEqual(24);
    expect(new Set(GENRES.map((g) => g.id)).size).toBe(GENRES.length);
    for (const g of GENRES) {
      expect(g.scenarios, g.id).toHaveLength(3);
      for (const s of g.scenarios) expect(s.length, s).toBeGreaterThan(40);
    }
    expect(findGenre("revenge")?.name).toBe("Revenge");
    expect(genreOf("Workplace drama, hidden identity")?.id).toBe("hidden-identity");
  });
});

describe("video sites", () => {
  it("keeps the three course tools first and gives every site a page to open", () => {
    expect(FILM_TOOLS.slice(0, 3).map((t) => t.id)).toEqual(["meta", "higgsfield", "chatgpt"]);
    expect(toolInfo("nothing").id).toBe("meta");
    for (const t of FILM_TOOLS) expect(t.site, t.id).toMatch(/^https:\/\//);
    expect(new Set(FILM_TOOLS.map((t) => t.zip)).size).toBe(FILM_TOOLS.length);
  });
  it("names every key so that redact() hides it, and has a provider for every site", () => {
    for (const p of PLATFORMS) {
      for (const k of p.keys) expect(k.env, p.id).toMatch(/(_KEY|_TOKEN|_SECRET)$/);
      const m = MEDIA.video.find((x) => x.id === p.provider);
      expect(m, p.id).toBeTruthy();
      expect(m!.paid).toBe(true);
      expect(m!.status).toBe("unverified"); // none was run with a real key
      expect(p.keys_page).toMatch(/^https:\/\//);
    }
    expect(REST_SPECS).toHaveLength(PLATFORMS.length);
  });
  it("is not available, and cannot be priced, until a key and a cost per second are saved", async () => {
    const kling = media("video", "kling-api");
    expect(await kling.available()).toBe(false);
    const job = { kind: "video" as const, label: "Shot 1 v1", prompt: "A woman pours tea.", references: [], seconds: 6, aspect: "9:16", outBase: path.join(HOME, "out", "shot-01") };
    expect(await kling.estimate(job)).toBeNull();
    K.saveConnection("kling", { keys: { KLING_API_KEY: "kl-test-key-000000000001" }, rate: 2.5 });
    expect(await kling.available()).toBe(true);
    expect(await kling.estimate(job)).toBe(15);
    // The page learns that a key is set, never what it is.
    const seen = JSON.stringify(K.connections());
    expect(seen).not.toContain("kl-test-key");
    expect(K.connections().find((c) => c.id === "kling")).toMatchObject({ connected: true, rate: 2.5 });
    expect(fs.readFileSync(K.keysFile(), "utf8")).toContain("KLING_API_KEY=");
    if (process.platform !== "win32") expect(fs.statSync(K.keysFile()).mode & 0o077).toBe(0);
    expect(fs.existsSync(path.join(HOME, SAMPLE_ID, "keys.env"))).toBe(false);
    expect(redact("it said kl-test-key-000000000001")).not.toContain("kl-test-key");
    expect(() => K.saveConnection("kling", { keys: { KLING_API_KEY: "has space in it" } })).toThrow(/API key/);
    expect(() => K.saveConnection("nowhere", {})).toThrow();
  });
  it("films one shot through a site: create, ask, download, and only ever talks to that site", async () => {
    const png = path.join(HOME, "out", "sheet.png");
    fs.mkdirSync(path.dirname(png), { recursive: true });
    fs.writeFileSync(png, Buffer.from("89504e470d0a1a0a0000", "hex"));
    const calls: { url: string; auth: string; body: string }[] = [];
    let asked = 0;
    testWith(async (input, init) => {
      const url = String(input);
      const h = new Headers(init?.headers as HeadersInit);
      calls.push({ url, auth: h.get("authorization") ?? "", body: typeof init?.body === "string" ? init.body : "" });
      const json = (data: unknown, status = 200) => new Response(JSON.stringify(data), { status });
      if (url.endsWith("/omni-video/kling-4.0")) return json({ code: 0, data: { id: "task-1" } });
      if (url.includes("/tasks?task_ids=task-1")) return json({ data: [++asked < 2 ? { status: "processing" } : { status: "succeeded", outputs: [{ url: "https://cdn.example.com/clip.mp4" }] }] });
      if (url === "https://cdn.example.com/clip.mp4") return new Response(Buffer.alloc(4096, 7));
      return json({ message: "no" }, 404);
    }, async () => undefined);
    const kling = media("video", "kling-api");
    const r = await kling.generate({ kind: "video", label: "Shot 1 v1", prompt: "A woman pours tea.", references: [png], seconds: 2, aspect: "9:16", outBase: path.join(HOME, "out", "shot-01") });
    expect(fs.statSync(r.file).size).toBe(4096);
    expect(r.tool).toMatch(/Kling/);
    expect(r.note).toMatch(/made at 3 s/); // the site's shortest clip
    const made = JSON.parse(calls[0].body) as { contents: { type: string }[]; settings: { duration: number; aspect_ratio: string } };
    expect(made.contents.map((c) => c.type)).toEqual(["prompt", "first_frame"]);
    expect(made.settings).toMatchObject({ duration: 3, aspect_ratio: "9:16" });
    expect(calls[0].auth).toBe("Bearer kl-test-key-000000000001");
    expect(calls[calls.length - 1].auth).toBe(""); // the key is not sent to the download address
    for (const c of calls.slice(0, -1)) expect(new URL(c.url).hostname).toBe("api-singapore.klingai.com");
  });
  it("says why a shot failed without ever showing the key", async () => {
    testWith(async () => new Response(JSON.stringify({ message: "bad key kl-test-key-000000000001" }), { status: 401 }), async () => undefined);
    const err = await media("video", "kling-api").generate({ kind: "video", label: "Shot 1 v1", prompt: "x", references: [], seconds: 5, aspect: "9:16", outBase: path.join(HOME, "out", "shot-02") }).catch((e: Error) => e.message);
    expect(err).toMatch(/Kling AI answered 401/);
    expect(err).not.toContain("kl-test-key");
  });
  it("still stops at the cost check: paid tools are off until the learner switches them on", async () => {
    const s = W.loadSeries(SAMPLE_ID);
    W.saveSeries({ ...s, providers: { ...s.providers, video: "kling-api" } });
    P.buildPrompts(SAMPLE_ID, 1);
    W.saveLog(SAMPLE_ID, 1, []); // no version yet, so every shot is in the batch
    let sent = 0;
    testWith(async () => (sent++, new Response("{}", { status: 500 })), async () => undefined);
    const est = await P.estimate(SAMPLE_ID, 1, "shots");
    expect(est.jobs.length).toBeGreaterThan(0);
    expect(est.jobs[0].provider).toBe("kling-api");
    expect(est.allowed).toBe(false);
    expect(est.blocked_reason).toMatch(/switched off/);
    await expect(P.generate(SAMPLE_ID, 1, "shots", est.token)).rejects.toThrow(/switched off/);
    expect(sent).toBe(0); // the site was not contacted, not even for a price
    W.saveSeries(s);
  });
  it("forgets a key when asked", () => {
    K.saveConnection("kling", { forget: true });
    expect(K.connections().find((c) => c.id === "kling")).toMatchObject({ connected: false, rate: 0 });
    expect(fs.readFileSync(K.keysFile(), "utf8")).not.toContain("KLING_API_KEY");
    expect(process.env[rateEnv("kling")]).toBeUndefined();
  });
});

describe("LahLah Video", () => {
  it("is reported as not open when nothing answers, without starting it", async () => {
    const v = await videoStatus();
    expect(v.running).toBe(false);
    expect(v.download).toMatch(/^https:\/\/github\.com\/alfredang\/LahLahVideo/);
  });
});

// ---------------------------------------------------------------- the studio canvas and the check before filming
import { cleanLayout, plannedLine } from "../shared/flow";
import { failureMemory, gateCount, riskGate } from "../shared/gate";
import { emptyContinuity } from "../shared/continuity";

describe("studio", () => {
  it("keeps only sane box positions", () => {
    expect(cleanLayout({ "ep:1": { x: 10.4, y: 20 }, "bad key!": { x: 1, y: 2 }, story: { x: "a", y: 2 }, film: { x: 9e9, y: -900 } })).toEqual({ "ep:1": { x: 10, y: 20 }, film: { x: 40000, y: -200 } });
    expect(cleanLayout(null)).toEqual({});
  });

  it("saves who and where you planned for an episode, and tells the writer", async () => {
    const W = await import("../server/workspace");
    const id = W.listSeries()[0].id;
    const series = W.loadSeries(id);
    const season = W.loadSeason(id);
    const who = series.characters[0], where = series.locations[0];
    W.saveSeason(id, { episodes: season.episodes.map((e) => (e.n === 1 ? { ...e, cast: [who.id], places: [where.id] } : e)) });
    const row = W.loadSeason(id).episodes[0];
    expect(row.cast).toEqual([who.id]);
    expect(plannedLine(series, row)).toContain(who.name);
    expect(plannedLine(series, row)).toContain(where.name);
    expect(plannedLine(series, { ...row, cast: [], places: [] })).toBe("");
    W.saveSeason(id, season);
  });

  it("stops a risky shot before it is filmed", async () => {
    const W = await import("../server/workspace");
    const id = W.listSeries()[0].id;
    const series = W.loadSeries(id);
    const ep = W.loadEpisode(id, 1);
    const filmed = ep.shots.filter((s) => s.coverage === "generate");
    expect(filmed.length).toBeGreaterThan(0);
    // No pictures on disk: every shot with a person is held back for the picture.
    const bare = riskGate(series, ep, emptyContinuity(), () => false);
    expect(bare).toHaveLength(filmed.length);
    expect(bare.some((g) => g.risks.some((r) => r.id === "identity" || r.id === "place"))).toBe(true);
    // Two actions in one shot is sent another way.
    const busy = { ...ep, shots: ep.shots.map((s) => (s.shot === filmed[0].shot ? { ...s, action: "opens the door and then runs down the stairs" } : s)) };
    const g = riskGate(series, busy, emptyContinuity()).find((x) => x.shot === filmed[0].shot)!;
    expect(g.verdict).toBe("route");
    expect(g.risks.map((r) => r.id)).toContain("action");
    // A clip that was turned down is remembered on the next try.
    const log = [{ shot: String(filmed[0].shot), version: "1", tool: "Practice", prompt: "", result_vs_script: "her jacket turned blue", change_made: "", accepted: "no", asset: "" }];
    const again = riskGate(series, { ...ep, log }, emptyContinuity()).find((x) => x.shot === filmed[0].shot)!;
    expect(again.risks.find((r) => r.id === "memory")?.text).toContain("her jacket turned blue");
    expect(failureMemory([{ n: 1, log }])[0]).toMatchObject({ episode: 1, what: "her jacket turned blue" });
    const c = gateCount(bare);
    expect(c.go + c.fix + c.route).toBe(filmed.length);
  });
});
