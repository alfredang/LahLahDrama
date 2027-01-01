// A whole series as one file: out to Downloads, back in as a new series. Nothing here leaves the temp folders.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { newProject } from "../shared/phone";
import { act } from "../shared/phone";
import { zip } from "../server/pack";
import { INTERVIEW_ID } from "../server/sampleInterview";
import { seedInterview } from "../server/sample";
import { exportSeries, importSeries, unzip } from "../server/seriesFile";
import * as W from "../server/workspace";

const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lahlah-file-"));
const down = fs.mkdtempSync(path.join(os.tmpdir(), "lahlah-down-"));
beforeAll(() => {
  process.env.LAHLAH_DRAMA_HOME = dir;
  process.env.LAHLAH_DOWNLOADS = down;
  seedInterview();
});
afterAll(() => { fs.rmSync(dir, { recursive: true, force: true }); fs.rmSync(down, { recursive: true, force: true }); });

describe("series file", () => {
  it("exports a series and imports it as a new one, with every picture and episode", () => {
    fs.mkdirSync(path.join(W.seriesDir(INTERVIEW_ID), ".undo"), { recursive: true });
    fs.writeFileSync(path.join(W.seriesDir(INTERVIEW_ID), ".undo", "old.json"), "{}");
    fs.writeFileSync(path.join(W.seriesDir(INTERVIEW_ID), "autopilot.json"), "{}");
    const out = exportSeries(INTERVIEW_ID, "test");
    expect(path.dirname(out.file)).toBe(down);
    expect(path.basename(out.file)).toBe("the-last-cup.lahlahdrama.zip");
    const names = unzip(fs.readFileSync(out.file)).map((e) => e.name);
    expect(names).toContain("lahlah-drama-series.json");
    expect(names).toContain("series/series.json");
    expect(names.some((n) => n.includes(".undo") || n.endsWith("autopilot.json"))).toBe(false);

    const back = importSeries(fs.readFileSync(out.file));
    expect(back).toMatchObject({ id: "the-last-cup-2", title: "The Last Cup", episodes: 6, from: "computer", left_out: 0 });
    const a = W.loadSeries(INTERVIEW_ID), b = W.loadSeries(back.id);
    expect(b.id).toBe("the-last-cup-2");
    expect({ ...b, id: a.id }).toEqual(a);
    for (let n = 1; n <= 6; n++) expect(W.loadEpisode(back.id, n)).toEqual(W.loadEpisode(INTERVIEW_ID, n));
    const pic = b.characters[0].reference_image;
    expect(pic && fs.existsSync(W.inside(back.id, pic))).toBe(true);
    expect(W.loadSeries(INTERVIEW_ID).title).toBe("The Last Cup"); // the first one is untouched
  });

  it("refuses files that are not a series, and never writes outside the series folder", () => {
    expect(() => importSeries(Buffer.from("hello"))).toThrow(/not a LahLah Drama series file/);
    expect(() => importSeries(zip([{ name: "notes.txt", data: Buffer.from("x") }]))).toThrow(/not a series exported from LahLah Drama/);
    const series = Buffer.from(JSON.stringify({ ...W.loadSeries(INTERVIEW_ID), title: "Sneaky" }));
    const manifest = Buffer.from(JSON.stringify({ schema: "lahlah-drama-series/1" }));
    const before = fs.readdirSync(dir).sort();
    const r = importSeries(zip([
      { name: "lahlah-drama-series.json", data: manifest },
      { name: "series/series.json", data: series },
      { name: "series/../../escaped.txt", data: Buffer.from("out") },
      { name: "series/refs/run.sh", data: Buffer.from("#!/bin/sh") },
      { name: "series/.env", data: Buffer.from("KEY=1") },
    ]));
    expect(r).toMatchObject({ id: "sneaky", left_out: 3 });
    expect(fs.existsSync(path.join(dir, "..", "escaped.txt"))).toBe(false);
    expect(fs.existsSync(path.join(dir, "escaped.txt"))).toBe(false);
    expect(fs.existsSync(path.join(dir, "sneaky", "refs", "run.sh"))).toBe(false);
    expect(fs.existsSync(path.join(dir, "sneaky", ".env"))).toBe(false);
    expect(fs.readdirSync(dir).sort()).toEqual([...before, "sneaky"].sort());
    // A broken series leaves nothing behind.
    expect(() => importSeries(zip([{ name: "lahlah-drama-series.json", data: manifest }, { name: "series/series.json", data: Buffer.from("{}") }]))).toThrow(/could not be read/);
    expect(fs.readdirSync(dir).sort()).toEqual([...before, "sneaky"].sort());
  });

  it("opens a series file from the phone app, words only", () => {
    const base = W.loadSeries(INTERVIEW_ID);
    let p = newProject(base, "Night Shift", "Hidden identity", "A rider is tomorrow's inspector.", 6, 60);
    p = act(p, "write:1").project;
    p.series.characters[0].reference_image = "char-x.jpg";
    const r = importSeries(Buffer.from(JSON.stringify(p)));
    expect(r).toMatchObject({ id: "night-shift", episodes: 6, from: "phone" });
    const s = W.loadSeries("night-shift");
    expect(s.characters.every((c) => c.reference_image === "")).toBe(true);
    const ep = W.loadEpisode("night-shift", 1);
    expect(ep.beats).toHaveLength(5);
    expect(ep.shots.length).toBe(p.episodes[0].shots.length);
    expect(ep.prompts.length).toBe(p.episodes[0].prompts.length);
    expect(W.loadSeason("night-shift").episodes).toHaveLength(6);
  });
});
