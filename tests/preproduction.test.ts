// Pre-production for the course: a prompt for every shot, and picture sets with extra views for people and places.
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readZip } from "./readZip";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "lahlah-pre-"));
process.env.LAHLAH_DRAMA_HOME = path.join(tmp, "series");
process.env.LAHLAH_DOWNLOADS = path.join(tmp, "downloads");
process.env.LAHLAH_VIDEO_CONTROL = path.join(tmp, "control.json");

const { SAMPLE_ID: id, seedInterview, seedSample } = await import("../server/sample");
const { INTERVIEW_ID: cup } = await import("../server/sampleInterview");
const W = await import("../server/workspace");
const P = await import("../server/pipeline");
const S = await import("../server/studio");
const { handle } = await import("../server/api");
const { filmPack, onDisk } = await import("../server/filmPack");
const { assetPack } = await import("../server/assetPack");
const { plainPng } = await import("../server/pack");
const { buildPrompt, filmShots, promptText, stillPlan, stillShots } = await import("../shared/prompt");
const { preProduction } = await import("../shared/readiness");
const { PLACE_VIEWS, readPlaceSet, referencePictures } = await import("../shared/studio");

let api: http.Server;
let base = "";
beforeAll(async () => {
  fs.mkdirSync(process.env.LAHLAH_DRAMA_HOME!, { recursive: true });
  seedSample();
  seedInterview();
  api = http.createServer((req, res) => void handle(req, res, new URL(req.url!, "http://x")));
  await new Promise<void>((ok) => api.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${(api.address() as AddressInfo).port}/api/series/${id}`;
});
afterAll(() => {
  api.close();
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
});
const send = async (route: string, data: Buffer) => {
  const res = await fetch(base + route, { method: "POST", headers: { "content-type": "image/png" }, body: new Uint8Array(data) });
  return { status: res.status, json: (await res.json()) as Record<string, any> };
};
const png = plainPng(8, 4, "336699");

describe("a prompt for every shot", () => {
  it("gives each shot of both samples a video prompt, a picture prompt or words to type, and stores only the video prompts", () => {
    P.buildPrompts(id, 1);
    for (const sid of [id, cup])
      for (const { n } of W.loadSeason(sid).episodes) {
        const series = W.loadSeries(sid);
        const ep = W.loadEpisode(sid, n);
        for (const s of ep.shots) {
          const at = `${sid} ${n}, shot ${s.shot}`;
          const still = stillPlan(series, n, s, ep.script, onDisk(sid));
          expect(!!still, at).toBe(s.coverage !== "generate");
          expect(ep.prompts.some((p) => p.shot === s.shot), at).toBe(s.coverage === "generate"); // the course counts these
          if (!still) continue;
          expect(still.text || still.words.length, at).toBeTruthy();
          for (const w of still.words) expect(still.text, at).not.toContain(w.text);
          expect(still.text, at).not.toMatch(/AUDIO:|seconds long|camera shake|people in the picture|\btyped (name|line)/i);
        }
      }
  });
  it("tells you to type both the words on an object and the closing card, in that order", () => {
    const ep = W.loadEpisode(cup, 2);
    const still = stillPlan(W.loadSeries(cup), 2, ep.shots[7], ep.script, onDisk(cup))!;
    expect(still.words).toEqual([{ text: "SEAH KOPI", on: "picture" }, { text: "EP 3 · TOMORROW 8PM", on: "black" }]);
    expect(still.text).toContain("a photo of a closed coffee stall");
    expect(still.file).toBe("ep02-still-08");
  });
  it("numbers the pictures the way a video prompt does: person first, then place, with the fixed look words", () => {
    const series = W.loadSeries(cup);
    const ep = W.loadEpisode(cup, 4);
    const still = stillShots(series, ep, onDisk(cup)).find((s) => s.shot.coverage === "imply")!;
    expect(still.attach.map((x) => [x.kind, x.image])).toEqual([["person", 1], ["place", 2]]);
    for (const w of series.characters.find((c) => c.id === "rachel")!.identity) expect(still.text).toContain(w);
  });
  it("does not show a person whose name is typed on an object", () => {
    const series = W.loadSeries(cup);
    const ep = W.loadEpisode(cup, 4);
    const c = series.characters[0];
    const still = stillPlan(series, 4, { ...ep.shots[6], character: c.id, subject: `folded letter with a typed name: ${c.name.toUpperCase()}` }, ep.script, onDisk(cup))!;
    for (const w of c.identity) expect(still.text).not.toContain(w);
    expect(still.attach.map((x) => x.kind)).toEqual(["place"]);
    expect(still.text).toContain("SUBJECT: Folded letter.");
  });
  it("keeps a two-part first name whole in front of 's", () => {
    const series = W.loadSeries(id);
    const shot = { ...W.loadEpisode(id, 1).shots[7], coverage: "generate" as const };
    expect(promptText(series, buildPrompt(series, shot), shot, null)).toContain("In this shot: Mei Lin's reaction");
  });
});

describe("picture sets", () => {
  it("puts the light and the empty-place rules back when the writer drops them", () => {
    const series = W.loadSeries(id);
    const l = series.locations[0];
    const set = readPlaceSet({ views: [{ view: "Opposite side", prompt: "The shop from the back." }] }, series, l);
    expect(set.map((v) => v.view)).toEqual(PLACE_VIEWS);
    for (const w of ["The shop from the back", l.lighting, "no people", "no readable signs"]) expect(set[1].prompt).toContain(w);
  });
  it("draws nothing without the token, main pictures first, then the views, never more than one run allows", async () => {
    for (const c of W.loadSeries(id).characters) await S.generateRefSet(id, c.id);
    for (const l of W.loadSeries(id).locations) expect((await fetch(`${base}/locations/${l.id}/refset`, { method: "POST", body: "{}" })).status).toBe(200);
    const drawn = W.loadSeries(id);
    W.saveSeries({ ...drawn, characters: drawn.characters.map((c) => ({ ...c, reference_image: "" })), locations: drawn.locations.map((l) => ({ ...l, backplate: "" })) });
    const s = W.loadSeries(id);
    const things = s.characters.length + s.locations.length;
    const first = await P.estimate(id, 1, "sets");
    expect(first.jobs.map((j) => j.target).sort()).toEqual([...s.characters.map((c) => `char-${c.id}`), ...s.locations.map((l) => `bg-${l.id}`)].sort());
    expect(first.later).toBe(things * 4);
    await expect(P.generate(id, 1, "sets", "made-up")).rejects.toThrow(/batch changed/);
    await P.generate(id, 1, "sets", first.token);
    let left = things * 4;
    while (left) {
      const est = await P.estimate(id, 1, "sets");
      expect(est.jobs.length).toBe(Math.min(left, est.cap_jobs));
      left -= est.jobs.length;
      expect(est.later ?? 0).toBe(left);
      await P.generate(id, 1, "sets", est.token);
    }
    expect((await P.estimate(id, 1, "sets")).allowed).toBe(false); // nothing left
    expect(referencePictures(W.loadSeries(id)).filter((r) => !r.image)).toEqual([]);
    expect(W.loadEpisode(id, 1).log.some((r) => /^(view|place)-/.test(r.shot))).toBe(false);
  }, 60_000);
  it("does not contact a paid image tool while paid tools are off", async () => {
    const s = W.loadSeries(id);
    W.saveSeries({ ...s, providers: { ...s.providers, image: "higgsfield" } });
    const est = await P.estimate(id, 1, "sets");
    W.saveSeries(s);
    expect(est).toMatchObject({ paid: true, allowed: false, unknown_cost: true });
    expect(est.blocked_reason).toMatch(/switched off/);
  });
  it("takes a picture made elsewhere for a main picture, an extra view and a shot, and keeps the earlier one", async () => {
    const c = W.loadSeries(id).characters[0];
    const l = W.loadSeries(id).locations[0];
    expect((await send(`/refs/char/${c.id}/picture`, png)).status).toBe(200);
    const sheet = W.loadSeries(id).characters[0].reference_image;
    for (const p of W.loadEpisode(id, 1).prompts.filter((x) => x.character === c.id)) expect(p.references).toContain(sheet);
    expect((await send(`/refs/place/${l.id}/picture?view=2`, png)).status).toBe(200);
    const place = W.loadSeries(id).locations[0];
    expect(place.reference_set![1].image).toMatch(/place-.*-2-added-1\.png$/);
    expect(place.backplate).toBe(l.backplate); // the main picture is untouched
    expect((await send(`/refs/place/${l.id}/picture?view=9`, png)).status).toBe(400);
    expect((await send(`/refs/char/${c.id}/picture?view=1`, Buffer.from("not a picture"))).status).toBe(400);
    expect((await send(`/refs/char/${c.id}/picture`, png)).status).toBe(200);
    expect(W.loadSeries(id).characters[0].reference_image).not.toBe(sheet);
    expect(fs.existsSync(W.inside(id, sheet))).toBe(true);

    expect((await send("/episodes/1/frame/3", png)).status).toBe(400); // no storyboard yet
    await S.generateStoryboard(id, 1);
    const { status, json } = await send("/episodes/1/frame/3", png);
    expect(status).toBe(200);
    expect(json.episode.storyboard[2].image).toBe("episodes/ep01/assets/board-03-added-1.png");
    expect((await send("/episodes/1/frame/99", png)).status).toBe(400);
  });
  it("asks for the same person or place only when the main picture goes with the prompt", () => {
    const refs = referencePictures(W.loadSeries(id), onDisk(id));
    const [lead, other] = W.loadSeries(id).characters;
    expect(refs.find((r) => r.key === `view-${lead.id}-1`)).toMatchObject({ attach: `char-${lead.id}.png`, text: expect.stringContaining("attached character sheet") });
    expect(refs.find((r) => r.key === `view-${other.id}-1`)).toMatchObject({ attach: "", text: expect.not.stringContaining("attached") }); // only a practice placeholder
  });
  it("follows a new shape until a view is drawn", () => {
    const s = W.loadSeries(id);
    W.saveSeries({ ...s, format: { ...s.format, aspect_ratio: "16:9" }, locations: s.locations.map((l) => ({ ...l, reference_set: l.reference_set!.map((v, i) => (i ? v : { ...v, image: "" })) })) });
    P.reshape(id, "9:16");
    const [a, b] = W.loadSeries(id).locations[0].reference_set!;
    expect(a.prompt).toContain("16:9");
    expect(b.prompt).toContain("9:16");
    W.saveSeries(s);
    P.reshape(id, "16:9");
  });
  it("never fails the check for a series without extra views", () => {
    const series = W.loadSeries(cup);
    const ep = W.loadEpisode(cup, 1);
    expect(series.locations.some((l) => l.reference_set)).toBe(false);
    const rows = preProduction(series, ep, onDisk(cup));
    expect(rows.every((r) => r.ok)).toBe(true);
    const drafted = { ...series, locations: series.locations.map((l) => ({ ...l, reference_set: [{ view: "Opposite side", prompt: "p", image: "" }] })) };
    expect(preProduction(drafted, ep, onDisk(cup))).toEqual(rows);
  });
});

it("puts the extra views, their prompts and every still, word for word, in both ZIPs", () => {
  const series = W.loadSeries(id);
  const ep = W.loadEpisode(id, 1);
  const l = series.locations[0];
  const stills = stillShots(series, ep, onDisk(id)).filter((s) => s.text);
  const film = readZip(filmPack(id, [1]).file);
  const all = readZip(assetPack(id).file);
  const f = (name: string) => film.get(`${id}-ep01-muse/${name}`)?.toString() ?? "";
  const e = (name: string) => all.get(`${id}-everything/${name}`)?.toString() ?? "";
  expect([...film.keys()]).toContain(`${id}-ep01-muse/location-set/extra/loc-${l.id}-extra-2.png`);
  for (const s of stills) {
    expect(f("stills-ep01.txt")).toContain(s.text);
    expect(e("stills-ep01.txt")).toContain(s.text);
    expect(e("BRIEF.md")).toContain(s.text);
    expect(f("prompts-ep01.txt")).not.toContain(s.text); // the prompts file stays one block per clip
  }
  expect(f("stills-ep01.txt")).toContain("WORDS TO TYPE OVER THE PICTURE: SOLD IN 30 DAYS");
  expect(JSON.parse(f("clips.json")).clips).toHaveLength(filmShots(series, ep).length);
  for (const text of [f("picture-set-prompts.txt"), e("picture-set-prompts.txt")]) {
    for (const r of referencePictures(series, onDisk(id))) expect(text).toContain(r.text);
    expect(text).toContain("STILL TO MAKE");
    expect(text).toContain(`ALREADY MADE: location-set/extra/loc-${l.id}-extra-2.png`);
  }
});
