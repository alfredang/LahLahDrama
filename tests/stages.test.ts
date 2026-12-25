// Version 0.2: project kinds, pictures added by hand, the tool ZIPs, the Pre-Production check and its PDF.
import fs from "node:fs";
import http from "node:http";
import type { AddressInfo } from "node:net";
import os from "node:os";
import path from "node:path";
import zlib from "node:zlib";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { readZip } from "./readZip";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "lahlah-stages-"));
process.env.LAHLAH_DRAMA_HOME = path.join(tmp, "series");
process.env.LAHLAH_DOWNLOADS = path.join(tmp, "downloads");
process.env.LAHLAH_VIDEO_CONTROL = path.join(tmp, "control.json");

const { seedInterview } = await import("../server/sample");
const { INTERVIEW_ID: id } = await import("../server/sampleInterview");
const { handle } = await import("../server/api");
const { plainPng } = await import("../server/pack");
const { KINDS } = await import("../shared/kinds");
const W = await import("../server/workspace");
const P = await import("../server/pipeline");

let api: http.Server;
let base = "";
const call = async (method: string, route: string, body?: unknown) => {
  const res = await fetch(base + route, { method, body: body === undefined ? undefined : JSON.stringify(body) });
  return { status: res.status, json: (await res.json()) as Record<string, any> };
};
const upload = async (route: string, data: Buffer) => {
  const res = await fetch(base + route, { method: "POST", headers: { "content-type": "image/png", connection: "close" }, body: new Uint8Array(data) });
  return { status: res.status, json: (await res.json()) as Record<string, any> };
};
const view = async () => (await call("GET", `/api/series/${id}/episodes/1`)).json;
const row = (v: Record<string, any>, which: string) => v.ready.find((r: { id: string }) => r.id === which);
const everyFile = (dir: string): string[] => fs.readdirSync(dir, { recursive: true }).map(String).sort();

beforeAll(async () => {
  fs.mkdirSync(process.env.LAHLAH_DRAMA_HOME!, { recursive: true });
  seedInterview();
  // Start with no pictures, like a learner who has no image tool.
  const s = W.loadSeries(id);
  W.saveSeries({ ...s, characters: s.characters.map((c) => ({ ...c, reference_image: "" })), locations: s.locations.map((l) => ({ ...l, backplate: "" })) });
  P.buildPrompts(id, 1);
  api = http.createServer((req, res) => void handle(req, res, new URL(req.url!, "http://x")));
  await new Promise<void>((ok) => api.listen(0, "127.0.0.1", ok));
  base = `http://127.0.0.1:${(api.address() as AddressInfo).port}`;
});
afterAll(() => {
  api.close();
  fs.rmSync(tmp, { recursive: true, force: true, maxRetries: 5 });
});

describe("what are you making", () => {
  it("makes a micro drama series when nothing is chosen", async () => {
    const { json } = await call("POST", "/api/series", { title: "Plain" });
    const s = W.loadSeries(json.id);
    expect(s.kind ?? "drama").toBe("drama");
    expect(s.format).toMatchObject({ episode_length_sec: 60, aspect_ratio: "9:16" });
  });
  it.each(KINDS.slice(1).map((k) => [k.id, k] as const))("starts %s with its own length and shape, and drops the drama rules", async (_, k) => {
    const { json } = await call("POST", "/api/series", { title: `Test ${k.id}`, kind: k.id });
    const { json: v } = await call("GET", `/api/series/${json.id}`);
    expect(v.series).toMatchObject({ kind: k.id, format: { episode_count: k.count, episode_length_sec: k.length, aspect_ratio: k.aspect } });
    const rules = v.checks.flatMap((c: any) => c.checks.map((x: any) => x.rule)).join("\n");
    expect(rules).not.toMatch(/tension|stakes|open question/i);
  });
  it("ignores a kind it does not know", async () => {
    const { json } = await call("POST", "/api/series", { title: "Odd", kind: "../x" });
    expect(W.loadSeries(json.id).kind ?? "drama").toBe("drama");
  });
});

describe("pictures added by hand", () => {
  it("refuses what is not a picture, a person who is not there and a path outside the project, and writes nothing", async () => {
    const before = everyFile(tmp);
    expect((await upload(`/api/series/${id}/refs/char/rachel/picture`, Buffer.from("<svg onload='x'/>"))).status).toBe(400);
    expect((await upload(`/api/series/${id}/refs/char/nobody/picture`, plainPng(4, 4, "336699"))).status).toBeGreaterThanOrEqual(400);
    expect((await upload(`/api/series/${id}/refs/char/${encodeURIComponent("../../evil")}/picture`, plainPng(4, 4, "336699"))).status).toBeGreaterThanOrEqual(400);
    expect(everyFile(tmp)).toEqual(before);
  });
  it("refuses a picture that is too large", async () => {
    const big = Buffer.concat([plainPng(4, 4, "336699"), Buffer.alloc(26 * 1024 * 1024)]);
    const r = await upload(`/api/series/${id}/refs/char/rachel/picture`, big).catch(() => ({ status: 413 }));
    expect(r.status).toBeGreaterThanOrEqual(400);
    expect(W.loadSeries(id).characters.find((c) => c.id === "rachel")!.reference_image).toBe("");
  });
  it("completes both sets without an image tool: the check turns to Pass and the prompts name the pictures", async () => {
    let v = await view();
    expect(row(v, "characters")).toMatchObject({ ok: false });
    expect(row(v, "characters").detail).toContain("Rachel Seah");
    expect(v.films[0].text).toContain("REFERENCES: Rachel Seah is"); // in words, until there is a picture
    expect(v.prompts_text).not.toContain("Image 1");
    const s = W.loadSeries(id);
    for (const c of s.characters) expect((await upload(`/api/series/${id}/refs/char/${c.id}/picture`, plainPng(16, 9, "336699"))).status).toBe(200);
    for (const l of s.locations) expect((await upload(`/api/series/${id}/refs/place/${l.id}/picture`, plainPng(9, 16, "996633"))).status).toBe(200);
    v = await view();
    expect(v.ready.map((r: any) => [r.id, r.ok])).toEqual(["story", "script", "shots", "characters", "locations", "prompts"].map((x) => [x, true]));
    expect(row(v, "prompts").count).toBe("7 of 7 shots have a prompt");
    expect(v.films.find((f: any) => f.shot.shot === 2).text).toMatch(/Image 1 shows Rachel Seah.*Image 2 is the place/);
  });
  it("downloads a picture under the name the prompt card shows", async () => {
    const a = (await view()).films.find((f: any) => f.shot.shot === 2).attach[0];
    expect(a.file).toBe("char-rachel.png");
    const res = await fetch(`${base}/files/${id}/${a.path}?download=${a.file}`);
    expect(res.headers.get("content-disposition")).toContain('filename="char-rachel.png"');
    await res.arrayBuffer();
  });
});

describe("one text everywhere", () => {
  it.each([["meta", "muse"], ["higgsfield", "higgsfield"]])("the %s ZIP carries each prompt word for word, with its pictures", async (tool, end) => {
    const v = await view();
    const { status, json } = await call("POST", `/api/series/${id}/muse`, { episodes: [1], tool });
    expect(status).toBe(200);
    expect(path.basename(json.file)).toBe(`${id}-ep01-${end}.zip`);
    const files = readZip(json.file);
    const root = `${id}-ep01-${end}`;
    const get = (name: string) => files.get(`${root}/${name}`)?.toString() ?? "";
    const clips = JSON.parse(get("clips.json")).clips;
    expect(clips).toHaveLength(v.films.length);
    v.films.forEach((f: any, i: number) => {
      expect(get("prompts-ep01.txt")).toContain(f.text);
      expect(v.prompts_text).toContain(f.text);
      expect(clips[i].prompt).toBe(f.text);
      expect(clips[i].save_as).toBe(f.file);
      for (const x of clips[i].attach) expect(files.has(`${root}/${x}`), x).toBe(true);
    });
    const start = get("START-HERE.txt");
    expect(start).toContain(tool === "meta" ? "Muse" : "Higgsfield");
    if (tool === "higgsfield") expect(start).not.toContain("Muse");
  });
  it("so does the ChatGPT ZIP", async () => {
    const v = await view();
    const { json } = await call("POST", `/api/series/${id}/assets`, {});
    const files = readZip(json.file);
    for (const f of v.films) {
      expect(files.get(`${id}-everything/prompts-ep01.txt`)!.toString()).toContain(f.text);
      expect(files.get(`${id}-everything/BRIEF.md`)!.toString()).toContain(f.text);
    }
  });
  it("records a Higgsfield clip added by hand as Higgsfield", async () => {
    const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from("ftypmp42"), Buffer.alloc(64)]);
    const res = await fetch(`${base}/api/series/${id}/episodes/1/clip/1?tool=higgsfield`, { method: "POST", headers: { "content-type": "video/mp4" }, body: new Uint8Array(mp4) });
    const v = (await res.json()) as Record<string, any>;
    expect(v.episode.log.find((r: any) => r.shot === "1")).toMatchObject({ tool: expect.stringMatching(/^Higgsfield/), prompt: v.films[0].text });
  });
});

describe("Pre-Production Pack", () => {
  /** The words on each page: page streams are Flate, every string is hex. */
  const wordsIn = (pdf: Buffer) => {
    const out: string[] = [];
    let at = 0;
    for (;;) {
      const s = pdf.indexOf("stream\n", at);
      if (s < 0) return out.join(" ");
      const e = pdf.indexOf("endstream", s);
      try {
        const body = zlib.inflateSync(pdf.subarray(s + 7, e)).toString("latin1");
        for (const m of body.matchAll(/<([0-9a-f]+)> Tj/gi)) out.push(Buffer.from(m[1], "hex").toString("latin1"));
      } catch {
        // a picture
      }
      at = e + 9;
    }
  };
  it("is one sound PDF with page numbers, every section, the pictures and every prompt", async () => {
    const v = await view();
    const { status, json } = await call("POST", `/api/series/${id}/episodes/1/pack`, {});
    expect(status).toBe(200);
    expect(path.basename(json.file)).toBe(`${id}-ep1-pre-production-pack.pdf`);
    const pdf = fs.readFileSync(json.file);
    expect(pdf.subarray(0, 5).toString()).toBe("%PDF-");
    expect(pdf.toString("latin1").trimEnd().endsWith("%%EOF")).toBe(true);
    // The cross-reference table points at the objects it says it does.
    const raw = pdf.toString("latin1");
    const xref = Number(/startxref\s+(\d+)/.exec(raw)![1]);
    expect(raw.slice(xref, xref + 4)).toBe("xref");
    const offsets = [...raw.slice(xref).matchAll(/^(\d{10}) \d{5} n/gm)].map((m) => Number(m[1]));
    offsets.forEach((o, i) => expect(raw.slice(o, o + 12)).toMatch(new RegExp(`^${i + 1} 0 obj`)));
    expect(raw.match(/\/Subtype\s*\/Image/g)!.length).toBeGreaterThanOrEqual(2);
    const words = wordsIn(pdf).replace(/\s+/g, " ");
    for (const t of ["Story and arc", "Characters", "Script", "Shot list", "Character set", "Location set", "Prompts, one per shot", `Page 1 of ${json.pages}`]) expect(words).toContain(t);
    for (const f of v.films) {
      expect(words).toContain(f.file);
      const squeeze = (x: string) => x.replace(/[^A-Za-z0-9]/g, "");
      for (const line of f.text.split("\n")) expect(squeeze(words)).toContain(squeeze(line.replace(/^[A-Z][A-Z ]+: /, "")));
    }
  });
});
