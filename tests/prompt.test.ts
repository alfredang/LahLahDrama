// Prompts, continuity, the course's file formats and the provider safeguards.
import { describe, expect, it } from "vitest";
import { checkContinuity, storySoFar, syncContinuity } from "../shared/continuity";
import * as C from "../shared/courseCsv";
import { parseCsv, toCsv } from "../shared/csv";
import { buildPrompt, changedParts, identityPhrase, missingIdentity, parsePrompt, promptText, resolveCharacter, resolveLocation } from "../shared/prompt";
import { checkArc, checkShots, FIVE_PARTS } from "../shared/rules";
import type { Script } from "../shared/types";
import { redact } from "../server/env";
import { higgsfieldArgs, mediaUrls } from "../server/providers/media/higgsfield";
import { svgCard, wavTone } from "../server/providers/media/mock";
import { sampleArc, sampleBeats, sampleContinuity, sampleScript, sampleSeries, sampleShots } from "../server/sample";

const series = { ...sampleSeries() };
series.characters = series.characters.map((c) => ({ ...c, reference_image: `refs/char-${c.id}.svg` }));
series.locations = series.locations.map((l) => ({ ...l, backplate: `refs/bg-${l.id}.svg` }));
const shots = sampleShots();

describe("five-part prompts", () => {
  const text = (i: number, script: Script | null = null, s = series) => promptText(s, buildPrompt(s, shots[i]), shots[i], script);
  it("puts the words spoken in the shot inside AUDIO, and says whose lips move", () => {
    const script = sampleScript();
    const darren = parsePrompt(text(3, script)).audio;
    expect(darren).toContain('"Thirty days, Mei Lin. After that, the shop is sold."');
    expect(darren).toMatch(/Darren.*on camera, lips in sync/);
    expect(text(1, script)).not.toContain("lips in sync"); // a voice-over: nobody on screen speaks
    expect(text(0, script)).toBe(text(0)); // nobody speaks in shot 1
  });
  it("writes all five parts plus AUDIO and AVOID, each on its own line, in vertical 9:16", () => {
    for (const part of [...FIVE_PARTS, "AUDIO", "AVOID"]) expect(text(1)).toMatch(new RegExp(`^${part}: `, "m"));
    expect(text(1)).toContain("vertical 9:16");
  });
  it("numbers the pictures in the order they are attached, and never counts a placeholder", () => {
    expect(text(1)).toMatch(/REFERENCES: Mei Lin Tan is 27/); // .svg placeholders only: described in words
    expect(text(1)).not.toContain("Image 1");
    const drawn = { ...series, characters: series.characters.map((c) => ({ ...c, reference_image: `refs/char-${c.id}.jpg` })), locations: series.locations.map((l) => ({ ...l, backplate: `refs/bg-${l.id}.jpg` })) };
    expect(text(1, null, drawn)).toMatch(/REFERENCES: Image 1 shows Mei Lin.*Image 2 is the place/);
    const placeOnly = { ...drawn, characters: series.characters };
    expect(text(1, null, placeOnly)).toMatch(/REFERENCES: Mei Lin Tan is 27.* Image 1 is the place/);
  });
  it("injects the character's identity words verbatim into every prompt that shows them", () => {
    const mei = series.characters[0];
    for (const s of shots.filter((x) => x.character === "mei-lin")) {
      const p = buildPrompt(series, s);
      for (const w of mei.identity) expect(p.parts.subject).toContain(w);
      expect(p.parts.subject).toContain(identityPhrase(mei));
      expect(p.character).toBe("mei-lin");
    }
    expect(buildPrompt(series, shots[3]).parts.subject).toContain("property folder under one arm"); // Darren
  });
  it("attaches the character sheet and the backplate as references", () => {
    expect(buildPrompt(series, shots[1]).references).toEqual(["refs/char-mei-lin.svg", "refs/bg-shop-night.svg"]);
    expect(buildPrompt(series, shots[3]).references).toEqual(["refs/char-darren.svg", "refs/bg-shop-night.svg"]);
  });
  it("finds the character from the row, the name or an alias, and the place from its keywords", () => {
    expect(resolveCharacter({ ...shots[0], character: "" }, series.characters)?.id).toBe("mei-lin"); // "silver watch"
    expect(resolveCharacter({ ...shots[3], character: "" }, series.characters)?.id).toBe("darren");
    expect(resolveCharacter({ ...shots[2], character: "" }, series.characters)).toBeUndefined();
    expect(resolveLocation(shots[3], series.locations)?.id).toBe("shop-night"); // "shop doorway"
    expect(resolveLocation({ ...shots[3], location: "five-foot way outside" }, series.locations)?.id).toBe("five-foot-way");
  });
  it("reads a prompt back from its text", () => {
    const parts = buildPrompt(series, shots[5]).parts;
    const back = parsePrompt(text(5));
    for (const k of ["shot_type", "action", "lighting", "style"] as const) expect(back[k].toLowerCase()).toContain(parts[k].replace(/\.$/, "").toLowerCase());
  });
  it("counts the parts that changed and spots a lost identity word", () => {
    const p = buildPrompt(series, shots[1]).parts;
    expect(changedParts(p, { ...p, action: "she taps the empty gap" })).toEqual(["ACTION"]);
    expect(changedParts(p, { ...p, action: "x", lighting: "y" })).toEqual(["ACTION", "LIGHTING"]);
    expect(missingIdentity({ ...p, subject: p.subject.replaceAll("low ponytail", "ponytail") }, series.characters[0])).toEqual(["low ponytail"]);
  });
});

describe("continuity for a long series", () => {
  const arc = sampleArc();
  const cont = syncContinuity(sampleContinuity(), arc);
  it("opens one thread per episode and writes a summary from the arc row", () => {
    expect(cont.threads).toHaveLength(6);
    expect(cont.summaries[2]).toContain("Vivian recites");
  });
  it("sends only what came before, with the facts that still hold", () => {
    const ep1 = storySoFar(series, arc, cont, 1);
    expect(ep1).toContain("this is the first episode");
    const ep5 = storySoFar(series, arc, cont, 5);
    expect(ep5).toContain('Ep 4 "The Regular"');
    expect(ep5).not.toContain('Ep 5 "The Other Half"');
    expect(ep5).toContain("FACTS THAT STILL HOLD");
    expect(ep5).toContain("sold in 3 days");
    expect(ep5.split("NO LONGER TRUE")[1]).toContain("card is missing"); // retired in Ep 3
    expect(ep5).toContain("After Ep 3: knows Vivian has made the recipe before"); // Mei Lin's latest state
    expect(ep5).toContain("low ponytail, pale blue office shirt, rolled sleeves, thin silver watch");
  });
  it("stays compact at episode 100", () => {
    const big = Array.from({ length: 100 }, (_, i) => ({ ...arc[i % 6], n: i + 1, title: `T${i + 1}` }));
    const text = storySoFar(series, big, syncContinuity(sampleContinuity(), big), 100);
    expect(text).toContain("Ep 99");
    expect(text.length).toBeLessThan(20000);
    expect(text).not.toContain("Ep 3 \"T3\" (stakes 3): She refuses Darren's help and bakes alone from half a recipe; the queue outside walks away. Ends on:"); // old episodes are squeezed
  });
  it("flags a question answered before it was asked", () => {
    const bad = { ...cont, threads: cont.threads.map((t) => (t.opened === 4 ? { ...t, answered: 2 } : t)) };
    expect(checkContinuity(series, arc, bad).ok).toBe(false);
    expect(checkContinuity(series, arc, cont).ok).toBe(true);
  });
});

describe("the course's file formats", () => {
  it("reads and writes CSV with commas, quotes and line breaks", () => {
    const rows = [["a", 'he said "wait"', "x, y"], ["1", "two\nlines", ""]];
    expect(parseCsv(toCsv(rows))).toEqual(rows);
    expect(parseCsv("﻿a,b\r\n1,2\r\n")).toEqual([["a", "b"], ["1", "2"]]);
  });
  it("round-trips the series bible, keeping identity words when the look is unchanged", () => {
    const csv = C.bibleToCsv(series.logline, series.characters, sampleArc());
    expect(csv.split("\n")[3]).toBe("part,id,name_or_title,a,b,c,d,e");
    const back = C.bibleFromCsv(csv, series.characters);
    expect(back.logline).toBe(series.logline.text);
    expect(back.characters.map((c) => [c.id, c.role])).toEqual([["mei-lin", "lead"], ["vivian", "opponent"], ["darren", "ally"]]);
    // The same people keep their id, pictures and voice, whatever the id looks like.
    const kept = [{ ...series.characters[0], id: "lead-1", reference_image: "refs/char-lead-1.jpg", reference_set: [{ view: "Profile", prompt: "p", image: "refs/v.jpg" }] }];
    expect(C.bibleFromCsv(csv, kept).characters[0]).toEqual(kept[0]);
    expect(back.arc).toHaveLength(6);
    expect(back.arc[3].stakes).toBe(4);
    expect(checkArc(back.arc.map((e, i) => ({ ...e, payoff: i === 5 ? "answered" : "" })), 6, series.series_question).ok).toBe(true);
    expect(C.identityFromLook("27, low ponytail, pale blue office shirt with rolled sleeves, thin silver watch")).toEqual(["low ponytail", "pale blue office shirt with rolled sleeves", "thin silver watch"]);
  });
  it("round-trips the shot list, the beat sheet, the format sheet and the script", () => {
    expect(C.shotsFromCsv(C.shotsToCsv(shots))).toEqual(shots);
    expect(C.shotsToCsv(shots, false).split("\n")[0]).toBe("shot,start_sec,end_sec,framing,subject,action,location,sound,coverage");
    expect(checkShots(C.shotsFromCsv(C.shotsToCsv(shots, false)), 60).ok).toBe(true);
    expect(C.beatsFromCsv(C.beatsToCsv(sampleBeats()))).toEqual(sampleBeats());
    expect(C.formatFromCsv(C.formatToCsv(series.format), series.format)).toEqual(series.format);
    const text = C.scriptToText(sampleScript());
    expect(text).toContain("(47 words)"); // spoken words only: VO and dialogue
    expect(C.scriptFromText(text)).toEqual(sampleScript());
  });
});

describe("providers and safeguards", () => {
  const job = { kind: "video" as const, label: "Shot 2 v1", prompt: "SHOT TYPE: x", references: [], seconds: 3, aspect: "9:16", outBase: "/tmp/x" };
  it("builds Seedance 2.5 arguments: 9:16, at least 4 seconds, and a cost quote that uploads nothing", () => {
    const cost = higgsfieldArgs({ ...job, references: ["/nowhere/sheet.png"] }, "cost");
    expect(cost.slice(0, 3)).toEqual(["generate", "cost", "seedance_2_5"]);
    expect(cost[cost.indexOf("--aspect_ratio") + 1]).toBe("9:16");
    expect(cost[cost.indexOf("--duration") + 1]).toBe("4"); // a 3-second shot is asked for at the 4-second minimum and trimmed in the edit
    expect(cost).not.toContain("--image-references");
    expect(higgsfieldArgs(job, "create")).not.toContain("--mode"); // no usable reference: plain text-to-video
  });
  it("finds a result link in any JSON shape", () => {
    expect(mediaUrls({ job: { results: [{ raw: { url: "https://cdn.example/a/b.mp4?sig=1" } }] }, page: "https://higgsfield.ai/x" })).toEqual(["https://cdn.example/a/b.mp4?sig=1"]);
  });
  it("hides keys in anything it logs", () => {
    process.env.TEST_SERVICE_API_KEY = "abcd1234efgh5678";
    expect(redact("calling with abcd1234efgh5678 now")).toBe("calling with [hidden] now");
    expect(redact("Authorization: Bearer sk-live-aaaaaaaaaaaaaaaa")).not.toContain("aaaaaaaa");
    delete process.env.TEST_SERVICE_API_KEY;
  });
  it("makes the same placeholder every time", () => {
    expect(svgCard({ kind: "image", label: "A", prompt: "p" })).toBe(svgCard({ kind: "image", label: "A", prompt: "p" }));
    expect(svgCard({ kind: "image", label: "A <b>", prompt: "p & q" })).not.toContain("<b>");
    expect(wavTone(1, 220).equals(wavTone(1, 220))).toBe(true);
    expect(wavTone(1, 220).subarray(0, 4).toString()).toBe("RIFF");
  });
});
