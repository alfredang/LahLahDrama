// The whole mock pipeline for one episode, end to end, in a throwaway series folder. No key, no credits.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const HOME = fs.mkdtempSync(path.join(os.tmpdir(), "lahlah-drama-test-"));
process.env.LAHLAH_DRAMA_HOME = HOME;
process.env.FAKE_PROVIDER_API_KEY = "zz-secret-value-1234567890";

const P = await import("../server/pipeline");
const W = await import("../server/workspace");
const { exportPack } = await import("../server/exportPack");
const { SAMPLE_ID, seedSample } = await import("../server/sample");
const { checkArc } = await import("../shared/rules");
const id = SAMPLE_ID;
const failed = (r: { checks: { rule: string; ok: boolean; level?: string }[] }) => r.checks.filter((c) => !c.ok && c.level !== "advice").map((c) => c.rule);

beforeAll(() => {
  seedSample();
});
afterAll(() => {
  fs.rmSync(HOME, { recursive: true, force: true });
  delete process.env.FAKE_PROVIDER_API_KEY;
});

describe("series workspace", () => {
  it("seeds the sample as plain files a learner can open", () => {
    const dir = W.seriesDir(id);
    for (const f of ["series.json", "season.json", "continuity.json", "series-bible.csv", "format-sheet.csv", "episodes/ep01/beat-sheet.csv", "episodes/ep01/script.txt", "episodes/ep01/shot-list.csv", "refs/char-mei-lin.svg", "refs/bg-shop-night.svg"])
      expect(fs.existsSync(path.join(dir, f)), f).toBe(true);
    expect(W.loadSeason(id).episodes).toHaveLength(6);
    expect(W.loadEpisode(id, 1).shots).toHaveLength(8);
    expect(W.loadSeries(id).providers).toEqual({ writing: "mock", image: "mock", video: "mock", voice: "mock" }); // mock is the default
  });
  it("refuses paths that climb out of the series folder", () => {
    expect(() => W.inside(id, "../../etc/passwd")).toThrow();
    expect(() => W.seriesDir("../x")).toThrow();
    expect(W.inside(id, "refs/char-mei-lin.svg")).toContain("refs");
  });
});

describe("mock pipeline, Episode 2", () => {
  const n = 2;
  it("writes beats, script and shots that pass the rules", async () => {
    expect((await P.generateBeats(id, n)).check.ok).toBe(true);
    expect((await P.generateScript(id, n)).check.ok).toBe(true);
    expect((await P.generateShots(id, n)).check.ok).toBe(true);
    expect(W.loadSeason(id).episodes[1].status).toBe("scripted");
  });
  it("builds a five-part prompt for every generate shot, with identity words and references", () => {
    const { prompts } = P.buildPrompts(id, n);
    const ep = W.loadEpisode(id, n);
    expect(prompts.length).toBe(ep.shots.filter((s) => s.coverage === "generate").length);
    const mei = W.loadSeries(id).characters[0];
    const withMei = prompts.filter((p) => p.character === "mei-lin");
    expect(withMei.length).toBeGreaterThan(0);
    for (const p of withMei) {
      for (const w of mei.identity) expect(p.parts.subject).toContain(w);
      expect(p.references).toContain("refs/char-mei-lin.svg");
      expect(p.references.some((r) => r.startsWith("refs/bg-"))).toBe(true);
    }
  });
  it("shows the cost first and will not run without the matching confirmation", async () => {
    const est = await P.estimate(id, n, "shots");
    expect(est.allowed).toBe(true);
    expect(est.paid).toBe(false);
    expect(est.total_credits).toBe(0);
    await expect(P.generate(id, n, "shots", "wrong-token")).rejects.toThrow(/changed since you confirmed/);
    const r = await P.generate(id, n, "shots", est.token);
    expect(r.results.every((x) => x.ok)).toBe(true);
    const ep = W.loadEpisode(id, n);
    expect(ep.assets.filter((f) => f.startsWith("shot-")).length).toBe(est.jobs.length);
    expect(ep.log.find((x) => x.shot === "DISCLOSURE")?.prompt).toMatch(/AI-generated.*label ON/i); // disclosure row
    expect(ep.log.some((x) => x.shot === "char-mei-lin" && x.accepted === "yes")).toBe(true); // the reused sheet is logged
    expect((await P.estimate(id, n, "shots")).allowed).toBe(false); // nothing left to make
  });
  it("makes voice lines with the mock voice", async () => {
    const est = await P.estimate(id, n, "voices");
    const r = await P.generate(id, n, "voices", est.token);
    expect(r.results.length).toBeGreaterThan(0);
    expect(W.loadEpisode(id, n).assets.some((f) => f.endsWith(".wav"))).toBe(true);
  });
  it("needs a verdict against the script, and allows one change per version", async () => {
    const first = W.loadEpisode(id, n).prompts[0];
    const key = String(first.shot);
    expect(() => P.judge(id, n, key, "1", "", true)).toThrow(/compares with the script/);
    await expect(P.estimate(id, n, "shots", [key])).rejects.toThrow(/change ONE part/i); // version 2 without a change
    P.judge(id, n, key, "1", "the gap is hidden by the lid", false);
    P.refinePrompt(id, n, first.shot, "action", "the hands spread the cards apart to show one empty gap");
    expect(() => P.refinePrompt(id, n, first.shot, "lighting", "cold daylight")).toThrow(/One change per version/); // a second part
    const who = W.loadSeries(id).characters.find((c) => c.id === first.character);
    if (who) expect(() => P.refinePrompt(id, n, first.shot, "subject", "a different woman")).toThrow();
    const est = await P.estimate(id, n, "shots", [key]);
    expect(est.jobs).toHaveLength(1);
    await P.generate(id, n, "shots", est.token, [key]);
    const rows = W.loadEpisode(id, n).log.filter((r) => r.shot === key);
    expect(rows.map((r) => r.version)).toEqual(["1", "2"]);
    expect(rows[1].change_made).toContain("ACTION:");
    P.judge(id, n, key, "2", "matches the shot list: gap clear in the first second", true);
    expect(W.loadEpisode(id, n).log.filter((r) => r.shot === key).map((r) => r.accepted)).toEqual(["no", "yes"]);
    expect(W.loadEpisode(id, n).prompts[0].pending_change).toBeUndefined();
  });
  it("passes the Prompt Log check once every version is judged", () => {
    for (const r of W.loadEpisode(id, n).log) if (r.shot !== "DISCLOSURE" && !r.accepted) P.judge(id, n, r.shot, r.version, "matches the shot list row", true);
    const log = P.episodeChecks(id, n).find((c) => c.name === "Prompt log")!;
    expect(failed(log)).toEqual([]);
  });
  it("builds the edit list, and it fails until a continuity fix is logged", () => {
    const rows = P.buildEdl(id, n);
    const before = P.episodeChecks(id, n).find((c) => c.name === "Edit decision list")!;
    expect(failed(before)).toEqual(["at least one continuity fix is logged"]);
    rows[1].continuity_fix = "matched the colour of shots 2 and 6";
    W.saveEdl(id, n, rows);
    expect(P.episodeChecks(id, n).find((c) => c.name === "Edit decision list")!.ok).toBe(true);
    expect(P.buildEdl(id, n)[1].continuity_fix).toContain("matched the colour"); // a rebuild keeps your notes
  });
  it("exports a pack an editor can open, with the AI disclosure note", async () => {
    const pack = await exportPack(id, n);
    for (const f of ["lahlah-edit.json", "edit-decision-list.csv", "shot-list.csv", "script.txt", "prompt-log.csv", "captions.srt", "AI-DISCLOSURE.txt", "README.txt"]) expect(pack.files, f).toContain(f);
    const read = (f: string) => fs.readFileSync(path.join(pack.dir, f), "utf8");
    expect(read("AI-DISCLOSURE.txt")).toMatch(/AI-generated/);
    expect(read("AI-DISCLOSURE.txt")).toMatch(/TikTok/);
    const handoff = JSON.parse(read("lahlah-edit.json"));
    expect(handoff.schema).toBe("lahlah-edit/1");
    expect(handoff.aspect).toBe("9:16");
    expect([...new Set(handoff.clips.map((c: { shot: number }) => c.shot))]).toEqual(W.loadEpisode(id, n).shots.map((s) => s.shot)); // a still stands in for every shot made in the editor
    for (const c of handoff.clips) expect(fs.existsSync(path.join(pack.dir, c.src)), c.src).toBe(true);
    expect(read("shot-list.csv").split("\n")[0]).toBe("shot,start_sec,end_sec,framing,subject,action,location,sound,coverage"); // the course's columns
    expect(W.loadSeason(id).episodes[1].status).toBe("cut");
  });
});

describe("safeguards", () => {
  it("blocks a paid provider while paid generation is off, without contacting it", async () => {
    const s = W.loadSeries(id);
    W.saveSeries({ ...s, providers: { ...s.providers, video: "seedance-2.5" } });
    try {
      P.buildPrompts(id, 1);
      const est = await P.estimate(id, 1, "shots");
      expect(est.paid).toBe(true);
      expect(est.allowed).toBe(false);
      expect(est.blocked_reason).toMatch(/Paid generation is switched off/);
      expect(est.jobs.every((j) => j.credits === null)).toBe(true); // no quote was requested
      await expect(P.generate(id, 1, "shots", est.token)).rejects.toThrow(/switched off/);
      expect(W.loadEpisode(id, 1).assets).toEqual([]);
    } finally {
      W.saveSeries({ ...W.loadSeries(id), providers: { ...s.providers, video: "mock" } });
    }
  });
  it("caps the number of jobs in one run", async () => {
    W.saveSettings({ max_jobs_per_run: 2 });
    const est = await P.estimate(id, 1, "shots");
    expect(est.jobs.length).toBeGreaterThan(2);
    expect(est.allowed).toBe(false);
    expect(est.blocked_reason).toMatch(/cap is 2 per run/);
    W.saveSettings({ max_jobs_per_run: 12 });
  });
  it("never writes a key into the series folder", () => {
    const walk = (d: string): string[] => fs.readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)]));
    for (const f of walk(HOME).filter((x) => /\.(json|csv|txt|srt)$/.test(x))) expect(fs.readFileSync(f, "utf8"), f).not.toContain("zz-secret-value");
    expect(Object.keys(W.getSettings()).sort()).toEqual(["allow_paid", "max_credits_per_run", "max_jobs_per_run", "theme"]);
    expect(W.getSettings().theme).toBe("light");
    W.saveSettings({ theme: "dark" });
    W.saveSettings({ max_jobs_per_run: 12 });
    expect(W.getSettings().theme).toBe("dark"); // saving the limits keeps it
    W.saveSettings({ theme: "pink" as never });
    expect(W.getSettings().theme).toBe("dark");
    W.saveSettings({ theme: "light" });
  });
  it("extends the arc to a long series and keeps the rows already written", async () => {
    const r = await P.generateArc(id, 24, true);
    expect(r.arc).toHaveLength(24);
    expect(r.arc[0].title).toBe("The Tin");
    expect(failed(checkArc(r.arc, 24, W.loadSeries(id).series_question)).filter((x) => !x.includes("pays off"))).toEqual([]);
    expect(W.loadSeries(id).format.episode_count).toBe(24);
    expect(W.loadContinuity(id).threads).toHaveLength(24);
  });
});
