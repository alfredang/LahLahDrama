import { describe, expect, it } from "vitest";
import { emptyContinuity } from "../shared/continuity";
import { act, filmSeconds, newProject, phoneGenres, screen, setField, summary, type Project } from "../shared/phone";
import { buildPrompt } from "../shared/prompt";
import { sampleSeries } from "../server/sample";
import { interviewArc, interviewContinuity, interviewEpisode, interviewSeries } from "../server/sampleInterview";

const lastCup = (): Project => {
  const series = interviewSeries(sampleSeries());
  series.characters = series.characters.map((c) => ({ ...c, reference_image: `char-${c.id}.jpg` }));
  series.locations = series.locations.map((l) => ({ ...l, backplate: `bg-${l.id}.jpg` }));
  const arc = interviewArc();
  return {
    schema: "lahlah-drama-phone/1", series, arc, continuity: { ...emptyContinuity(), ...interviewContinuity() },
    episodes: arc.map(({ n }) => {
      const e = interviewEpisode(n);
      return { n, ...e, prompts: e.shots.filter((s) => s.coverage === "generate").map((s) => buildPrompt(series, s)) };
    }),
  };
};
const rows = (p: Project, route: string) => screen(p, route).sections.flatMap((s) => s.rows);

describe("phone app", () => {
  it("shows The Last Cup ready, with nothing to fix", () => {
    const p = lastCup();
    expect(summary(p)).toMatchObject({ id: "the-last-cup", episodes: 6, done: 6, image: "char-rachel.jpg" });
    const home = screen(p, "series");
    expect(home.sections[0].cards).toHaveLength(6);
    expect(home.sections[0].cards!.every((c) => c.badge === "Ready")).toBe(true);
    expect(rows(p, "checks").some((r) => r.badge === "Fix")).toBe(false);
    for (let n = 1; n <= 6; n++) expect(rows(p, `ep:${n}:checks`)[0].title, `episode ${n}`).toBe("Nothing to fix");
    expect(rows(p, "ep:1:gate").every((r) => r.badge === "Ready to film")).toBe(true);
  });

  it("gives every filmed shot a prompt to copy, with the fixed look words in it", () => {
    const p = lastCup();
    const copies = rows(p, "ep:1:prompts").filter((r) => r.copy);
    expect(copies.length).toBeGreaterThan(p.episodes[0].prompts.length - 1);
    const rachel = p.series.characters.find((c) => c.id === "rachel")!;
    const hers = p.episodes[0].prompts.find((x) => x.character === "rachel")!;
    for (const word of rachel.identity) expect(hers.parts.subject).toContain(word);
    expect(rows(p, "ep:1:prompts")[0].share!.text).toContain("SAVE AS: ep01-shot-");
  });

  it("starts a series from a genre and drafts every step of an episode", () => {
    const base = lastCup().series;
    const g = phoneGenres()[0];
    let p = newProject(base, "  The Inspector ", g.name, g.scenarios[2], 8, 60, ["the-inspector"], "2027-01-01");
    expect(p.series).toMatchObject({ id: "the-inspector-2", title: "The Inspector", genre: g.name, brief: g.scenarios[2] });
    expect(p.arc).toHaveLength(8);
    expect(p.series.characters.every((c) => c.reference_image === "")).toBe(true);
    const r = act(p, "write:1");
    p = r.project;
    expect(r.message).toBe("Episode 1: practice draft of the outline, script, shot list, prompts.");
    expect(p.episodes[0].beats).toHaveLength(5);
    expect(p.episodes[0].prompts.length).toBeGreaterThan(0);
    expect(rows(p, "ep:1:checks")[0].title).toBe("Nothing to fix");
    expect(act(p, "write:1").message).toBe("Nothing was missing.");
    expect(act(p, "clear:1").project.episodes).toHaveLength(0);
  });

  it("keeps prompts in step with edits, and sends readable text to the editor", () => {
    let p = lastCup();
    const shot = p.episodes[0].shots.find((s) => s.coverage === "generate")!;
    const before = filmSeconds(p, 1);
    const r = setField(p, `shot:1:${shot.shot}.action`, "She holds up a notice that reads CLOSED");
    p = r.project;
    expect(r.message).toMatch(/made in the editor/);
    expect(p.episodes[0].shots.find((s) => s.shot === shot.shot)!.coverage).toBe("editor");
    expect(p.episodes[0].prompts.some((x) => x.shot === shot.shot)).toBe(false);
    expect(filmSeconds(p, 1)).toBeLessThan(before);

    p = setField(p, "person:rachel.identity", "red scarf, round glasses").project;
    const hers = p.episodes[1].prompts.find((x) => x.character === "rachel")!;
    expect(hers.parts.subject).toContain("red scarf");
    expect(setField(p, "arc:1.stakes", "9").message).toBe("Give a number from 1 to 5.");
    expect(setField(p, "series.title", " ").message).toBe("The series needs a title.");
  });

  it("adds and removes episodes, people and places without breaking the series", () => {
    let p = lastCup();
    const payoff = p.arc[5].payoff;
    let r = act(p, "addEpisode");
    p = r.project;
    expect(r.go).toBe("ep:7");
    expect(p.arc).toHaveLength(7);
    expect(p.arc[5].payoff).toBe("");
    expect(p.arc[6].payoff).toBe(payoff);
    expect(p.series.format.episode_count).toBe(7);
    p = act(p, "removeEpisode").project;
    expect(p.arc).toHaveLength(6);
    expect(p.arc[5].payoff).toBe(payoff);

    expect(act(p, "removePerson:rachel").message).toMatch(/in a shot list/);
    r = act(p, "addPerson");
    expect(r.go).toBe("person:person");
    expect(act(r.project, "removePerson:person").project.series.characters).toHaveLength(p.series.characters.length);
    const used = p.episodes[0].prompts[0].location_id;
    expect(act(p, `removePlace:${used}`).message).toMatch(/used in a prompt/);
  });
});
