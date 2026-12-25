// The studio steps: bible, reference sets, storyboard, polished prompts, the assistant's output and
// the one-click generator. Nothing here calls a model or a paid provider.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { polishBrief, readBible, readPolish, readRefSet, readStoryboard } from "../shared/studio";
import { readAgentLine } from "../server/agent";
import * as Auto from "../server/autopilot";
import * as P from "../server/pipeline";
import { SAMPLE_ID, sampleSeries, sampleShots, seedSample } from "../server/sample";
import * as S from "../server/studio";
import * as W from "../server/workspace";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lahlah-studio-"));
beforeAll(() => {
  process.env.LAHLAH_DRAMA_HOME = dir;
  seedSample();
});
afterAll(() => fs.rmSync(dir, { recursive: true, force: true }));

describe("what the writer sends back", () => {
  it("adds identity words the writer dropped from a reference view", () => {
    const c = sampleSeries().characters[0];
    const set = readRefSet({ views: [{ view: "Profile", prompt: "A woman in profile." }] }, sampleSeries(), c);
    const profile = set.find((v) => v.view === "Profile")!;
    for (const w of c.identity) expect(profile.prompt).toContain(w);
  });
  it("makes one storyboard panel per shot, even when the writer skips one", () => {
    expect(readStoryboard({ panels: [{ shot: 1, composition: "x" }] }, sampleShots()).map((p) => p.shot)).toEqual(sampleShots().map((s) => s.shot));
  });
  it("never lets the writer touch SUBJECT, STYLE or AVOID", () => {
    const { prompts } = P.buildPrompts(SAMPLE_ID, 1);
    const [p] = readPolish({ prompts: [{ shot: prompts[0].shot, action: "new", subject: "someone else", avoid: "" }] }, prompts);
    expect(p.parts.action).toBe("new");
    expect(p.parts.subject).toBe(prompts[0].parts.subject);
    expect(p.parts.avoid).toBe(prompts[0].parts.avoid);
    expect(polishBrief(sampleSeries(), prompts, sampleShots(), "")).toContain("OUTPUT");
  });
  it("refuses a bible without characters", () => {
    expect(() => readBible({ logline: {} }, sampleSeries())).toThrow();
  });
});

describe("storyboard and clips", () => {
  it("draws frames without adding them to the Prompt Log", async () => {
    await S.generateStoryboard(SAMPLE_ID, 1);
    const est = await P.estimate(SAMPLE_ID, 1, "board", ["board-1"]);
    await P.generate(SAMPLE_ID, 1, "board", est.token, ["board-1"]);
    const ep = W.loadEpisode(SAMPLE_ID, 1);
    expect(ep.storyboard[0].image).toMatch(/board-01/);
    expect(ep.log.some((r) => r.shot.startsWith("board"))).toBe(false);
  });
  it("logs a clip pasted from Gemini as the next version, with the disclosure row", () => {
    P.addClip(SAMPLE_ID, 1, 1, "Gemini", "mp4", Buffer.from("clip"));
    P.addClip(SAMPLE_ID, 1, 1, "Gemini", "mp4", Buffer.from("clip"));
    const rows = W.loadEpisode(SAMPLE_ID, 1).log;
    const mine = rows.filter((r) => r.shot === "1");
    expect(mine.map((r) => r.version)).toEqual(["1", "2"]);
    expect(mine[0].tool).toContain("Gemini video");
    expect(mine[1].change_made).not.toBe("");
    expect(rows.some((r) => r.shot === "DISCLOSURE")).toBe(true);
  });
});

describe("the generator", () => {
  it("keeps the numbers in range", () => {
    expect(Auto.cleanOptions({ idea: "x", episodes: 500, produce: 900 })).toMatchObject({ episodes: 100, produce: 100, video: "none" });
    expect(Auto.cleanOptions({ idea: "x", episodes: 3, video: "anything" })).toMatchObject({ episodes: 3, produce: 3, video: "none" });
  });
  it("needs a storyline and a real writer", () => {
    expect(() => Auto.startNew({ idea: "short" })).toThrow(/storyline/);
    expect(() => Auto.startNew({ idea: "A long enough storyline here", writing: "mock" })).toThrow(/writer/);
  });
  it("films nothing without a quote", () => {
    expect(() => Auto.film(SAMPLE_ID, 1, 0)).toThrow(/no quote/);
  });
  it("shows an interrupted run as paused, not running", () => {
    W.writeJson(path.join(W.seriesDir(SAMPLE_ID), "autopilot.json"), { status: "confirm", options: Auto.cleanOptions({ idea: "x" }), stage: "", done: 1, total: 2, notes: [], started: "", quote: { shots: [], balance: 1, cap: 1 } });
    expect(Auto.autopilotStatus(SAMPLE_ID)).toMatchObject({ status: "stopped", quote: undefined });
  });
});

describe("assistant output", () => {
  it("reads Claude Code and Codex lines", () => {
    expect(readAgentLine("claude", '{"type":"assistant","message":{"content":[{"type":"tool_use","name":"Edit","input":{"file_path":"/w/season.json"}},{"type":"text","text":"Done"}]}}', "/w")).toEqual([{ type: "tool", text: "Edit season.json" }, { type: "text", text: "Done" }]);
    expect(readAgentLine("codex", '{"type":"item.completed","item":{"type":"agent_message","text":"Hi"}}', "/w")).toEqual([{ type: "text", text: "Hi" }]);
    expect(readAgentLine("codex", "not json", "/w")).toEqual([]);
  });
});
