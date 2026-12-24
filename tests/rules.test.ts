// The validation rules the course teaches, checked against its own reference answers and against broken copies.
import { describe, expect, it } from "vitest";
import { draftArc, draftBeats, draftScript, draftShots, stakesRamp } from "../shared/draft";
import * as R from "../shared/rules";
import type { ArcEpisode, EdlRow, PromptLogRow } from "../shared/types";
import { sampleArc, sampleBeats, sampleScript, sampleSeries, sampleShots } from "../server/sample";

const failed = (r: { checks: { rule: string; ok: boolean; level?: string }[] }) => r.checks.filter((c) => !c.ok && c.level !== "advice").map((c) => c.rule);
const series = sampleSeries();
const Q = series.series_question;

describe("season arc", () => {
  it("passes the course's six-episode arc", () => {
    const r = R.checkArc(sampleArc(), 6, Q);
    expect(failed(r)).toEqual([]);
    expect(r.ok).toBe(true);
  });
  it("fails when stakes fall", () => {
    const arc = sampleArc();
    arc[3].stakes = 2; // Ep 4 drops from 3 to 2
    const r = R.checkArc(arc, 6, Q);
    expect(failed(r)).toContain("stakes are 1 to 5 and never fall");
    expect(r.checks.find((c) => c.rule.startsWith("stakes"))?.detail).toContain("Ep 4");
  });
  it("fails when stakes leave the 1 to 5 scale", () => {
    const arc = sampleArc();
    arc[5].stakes = 6;
    expect(failed(R.checkArc(arc, 6, Q))).toContain("stakes are 1 to 5 and never fall");
  });
  it("fails a repeated cliffhanger, whatever the capitals and punctuation", () => {
    const arc = sampleArc();
    arc[4].cliffhanger = arc[1].cliffhanger.toUpperCase() + "!!";
    expect(failed(R.checkArc(arc, 6, Q))).toContain("no cliffhanger repeats an earlier one");
  });
  it("fails a fake-out cliffhanger", () => {
    const arc = sampleArc();
    arc[2].cliffhanger = "Mei Lin wakes up: it was all a dream";
    expect(failed(R.checkArc(arc, 6, Q))).toContain("no cliffhanger is a fake-out (dream, prank, joke)");
  });
  it("fails an episode that does not end on a question", () => {
    const arc = sampleArc();
    arc[0].open_question = "She must not trust Vivian.";
    expect(failed(R.checkArc(arc, 6, Q))).toContain("every episode leaves an open question");
  });
  it("fails when the last episode does not pay off the series question", () => {
    const arc = sampleArc();
    arc[5].payoff = "";
    expect(failed(R.checkArc(arc, 6, Q))).toContain("the last episode pays off the series question");
    expect(failed(R.checkArc(sampleArc(), 6, ""))).toContain("the last episode pays off the series question");
  });
  it("fails when the episode count does not match the format sheet", () => {
    expect(R.checkArc(sampleArc().slice(0, 5), 6, Q).ok).toBe(false);
  });
  it("accepts a drafted arc of any length from 5 to 100", () => {
    for (const n of [5, 6, 12, 37, 100]) {
      const arc = draftArc(series, n);
      expect(arc).toHaveLength(n);
      expect(failed(R.checkArc(arc, n, Q)), `${n} episodes`).toEqual([]);
    }
  });
  it("keeps the rows you already wrote when it extends the arc", () => {
    const arc = draftArc(series, 20, sampleArc());
    expect(arc.slice(0, 6).map((e) => e.title)).toEqual(sampleArc().map((e) => e.title));
    expect(arc[6].stakes).toBeGreaterThanOrEqual(arc[5].stakes); // never falls across the join
    expect(failed(R.checkArc(arc, 20, Q)).filter((x) => !x.includes("pays off"))).toEqual([]);
  });
  it("ramps stakes without ever falling", () => {
    for (const n of [1, 5, 6, 50, 100]) {
      const s = stakesRamp(n);
      expect(s.every((v, i) => v >= 1 && v <= 5 && (i === 0 || v >= s[i - 1]))).toBe(true);
    }
  });
});

describe("format sheet and bible", () => {
  it("passes the course's format sheet", () => expect(failed(R.checkFormat(series.format))).toEqual([]));
  it("fails a shape no video tool makes and a 300-second episode", () => {
    const f = failed(R.checkFormat({ ...series.format, aspect_ratio: "3:1", episode_length_sec: 300 }));
    expect(f).toContain("aspect_ratio is 9:16, 16:9, 1:1 or 4:5");
    expect(f).toContain("episode_length_sec is 45 to 180");
  });
  it("accepts a landscape series, with a matching resolution", () => {
    expect(failed(R.checkFormat({ ...series.format, aspect_ratio: "16:9", resolution: "1920x1080" }))).toEqual([]);
    expect(failed(R.checkFormat({ ...series.format, aspect_ratio: "16:9" }))).toEqual(["resolution is 1920x1080"]);
  });
  it("passes the course's bible and fails a 36-word logline", () => {
    expect(failed(R.checkBible(series.logline, series.characters))).toEqual([]);
    const long = { ...series.logline, text: Array(36).fill("word").join(" ") };
    expect(failed(R.checkBible(long, series.characters))).toContain("logline present, 35 words or fewer");
  });
});

describe("beats and script", () => {
  it("passes the course's Episode 1 beat sheet and script", () => {
    expect(failed(R.checkBeats(sampleBeats(), 60))).toEqual([]);
    expect(R.spokenWords(sampleScript())).toBeLessThanOrEqual(58);
    expect(failed(R.checkScript(sampleScript(), 60))).toEqual([]);
  });
  it("fails a script over the word limit and a line over 12 words", () => {
    const s = sampleScript();
    s.lines[0].text = Array(13).fill("kueh").join(" ");
    expect(failed(R.checkScript(s, 60))).toContain("every line is 12 words or fewer");
    s.lines[1].text = Array(95).fill("kueh").join(" ");
    expect(failed(R.checkScript(s, 60)).some((x) => x.startsWith("spoken words"))).toBe(true);
    expect(R.wordLimit(60)).toBe(90);
  });
  it("fails a hook that runs past second 3", () => {
    const b = sampleBeats();
    b[0].end_sec = 5;
    b[1].start_sec = 5;
    expect(failed(R.checkBeats(b, 60))).toContain("the hook ends by second 3");
  });
});

describe("shot list", () => {
  it("passes the course's Episode 1 shot list", () => expect(failed(R.checkShots(sampleShots(), 60))).toEqual([]));
  it("fails a shot longer than 10 seconds", () => {
    const s = sampleShots();
    s[5].end_sec = 46; // 12 seconds
    s[6].start_sec = 46;
    expect(failed(R.checkShots(s, 60))).toContain("no shot is longer than 10 seconds");
  });
  it("fails two actions or two characters in one shot", () => {
    const s = sampleShots();
    s[1].action = "she counts the cards and then looks up";
    expect(failed(R.checkShots(s, 60))).toContain("each shot has one action and one character");
    const t = sampleShots();
    t[3].subject = "Darren and Mei Lin together";
    expect(failed(R.checkShots(t, 60))).toContain("each shot has one action and one character");
  });
  it("fails readable text left as generate, and forces it to the editor", () => {
    const s = sampleShots();
    s[4].coverage = "generate"; // the sale notice
    expect(failed(R.checkShots(s, 60))).toContain("readable text is coverage = editor");
    const fixed = R.forceEditorForText(s);
    expect(fixed.changed).toEqual([5]);
    expect(fixed.shots[4].coverage).toBe("editor");
    expect(failed(R.checkShots(fixed.shots, 60))).toEqual([]);
  });
  it("fails a gap between shots and a slow first shot", () => {
    const s = sampleShots();
    s[2].start_sec = 12;
    expect(failed(R.checkShots(s, 60))).toContain("shots run in order with no gaps");
    const t = sampleShots();
    t[0].end_sec = 5;
    t[1].start_sec = 5;
    expect(failed(R.checkShots(t, 60))).toContain("shot 1 is 3 seconds or less");
  });
  it("drafts a rule-passing beat sheet, script and shot list for every episode length", () => {
    for (const len of [45, 60, 75, 90, 120, 180]) {
      const s = { ...series, format: { ...series.format, episode_length_sec: len } };
      for (const row of sampleArc()) {
        const beats = draftBeats(s, row);
        const script = draftScript(s, row, beats);
        const shots = draftShots(s, row, beats, script);
        expect(failed(R.checkBeats(beats, len)), `beats ${len}s ep${row.n}`).toEqual([]);
        expect(failed(R.checkScript(script, len)), `script ${len}s ep${row.n}`).toEqual([]);
        expect(failed(R.checkShots(shots, len)), `shots ${len}s ep${row.n}`).toEqual([]);
      }
    }
  });
});

describe("prompt log and edit decision list", () => {
  const P = "SHOT TYPE: extreme close-up, vertical 9:16. SUBJECT: hands. ACTION: the lid lifts. LIGHTING: one bulb. STYLE: drama.";
  const row = (shot: string, version: string, tool: string, accepted: string, change = "", prompt = P): PromptLogRow => ({ shot, version, tool, prompt, result_vs_script: "matches the shot list", change_made: change, accepted, asset: "" });
  const good: PromptLogRow[] = [
    row("char-mei-lin", "1", "Mock image", "yes", "", "Character reference sheet, no text."),
    row("1", "1", "Mock video", "no"),
    row("1", "2", "Mock video", "yes", "ACTION: lid already off"),
    row("2", "1", "Mock video", "yes"),
    row("4", "1", "Mock video", "yes"),
    { shot: "DISCLOSURE", version: "", tool: "", prompt: "All video is AI-generated. AI label ON.", result_vs_script: "", change_made: "", accepted: "", asset: "" },
  ];
  it("passes a complete log", () => expect(failed(R.checkPromptLog(good))).toEqual([]));
  it("fails a later version with no change recorded", () => {
    const bad = good.map((r) => (r.version === "2" ? { ...r, change_made: "" } : r));
    expect(failed(R.checkPromptLog(bad))).toContain("every later version records the ONE change made");
  });
  it("fails two accepted versions of one shot, and none", () => {
    expect(failed(R.checkPromptLog(good.map((r) => (r.shot === "1" ? { ...r, accepted: "yes" } : r))))).toContain("each shot has exactly one accepted version");
    expect(failed(R.checkPromptLog(good.map((r) => (r.shot === "2" ? { ...r, accepted: "" } : r))))).toContain("each shot has exactly one accepted version");
  });
  it("fails a prompt with a part missing, no 9:16, or no disclosure row", () => {
    expect(failed(R.checkPromptLog(good.map((r) => (r.shot === "2" ? { ...r, prompt: P.replace("LIGHTING: one bulb. ", "") } : r))))).toContain("every video prompt names shot type, subject, action, lighting and style");
    expect(failed(R.checkPromptLog(good.map((r) => (r.shot === "2" ? { ...r, prompt: P.replace("9:16", "16:9") } : r))))).toContain("every video prompt asks for vertical 9:16");
    expect(failed(R.checkPromptLog(good.slice(0, -1)))).toContain("the disclosure row is filled in");
  });

  const edl = (): EdlRow[] => [
    ...sampleShots().map((s) => ({ shot: String(s.shot), in_sec: String(s.start_sec), out_sec: String(s.end_sec), length_sec: String(s.end_sec - s.start_sec), reason_for_the_cut: "cut on the action", continuity_fix: s.shot === 4 ? "flipped so Darren looks screen-left" : "" })),
    { shot: "META:captions_in_safe_zone", in_sec: "", out_sec: "", length_sec: "", reason_for_the_cut: "yes", continuity_fix: "" },
    { shot: "META:dialogue_peak_db", in_sec: "", out_sec: "", length_sec: "", reason_for_the_cut: "-6", continuity_fix: "" },
    { shot: "META:music_below_dialogue_db", in_sec: "", out_sec: "", length_sec: "", reason_for_the_cut: "15", continuity_fix: "" },
    { shot: "META:export", in_sec: "", out_sec: "", length_sec: "", reason_for_the_cut: "1080x1920 30fps mp4", continuity_fix: "" },
  ];
  it("passes a complete edit decision list", () => expect(failed(R.checkEdl(edl(), 60))).toEqual([]));
  it("fails with no continuity fix, a cut with no reason, or loud music", () => {
    expect(failed(R.checkEdl(edl().map((r) => ({ ...r, continuity_fix: "" })), 60))).toContain("at least one continuity fix is logged");
    expect(failed(R.checkEdl(edl().map((r, i) => (i === 2 ? { ...r, reason_for_the_cut: "" } : r)), 60))).toContain("every cut has a reason");
    expect(failed(R.checkEdl(edl().map((r) => (r.shot === "META:music_below_dialogue_db" ? { ...r, reason_for_the_cut: "5" } : r)), 60))).toContain("dialogue peaks near -6 dB; music 12 to 18 dB below");
  });
});

// A type-level reminder that the arc rows carry what the rules read.
const _row: ArcEpisode = sampleArc()[0];
void _row;
