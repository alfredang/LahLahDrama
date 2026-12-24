// The series bible: logline in four parts, format sheet, characters, locations and the look.
import { useEffect, useState } from "react";
import type { Character, FormatSheet, Location, Series } from "../../shared/types";
import { slug } from "../../shared/types";
import { api, type SeriesView } from "../api";
import { resolutionOf, shapeOf } from "../../shared/frame";
import { Checks, Field, FilePick, ShapeSelect, Status, Text, useAction } from "../ui";

const FORMAT_LABELS: [keyof FormatSheet, string, "n" | "t"][] = [
  ["episode_length_sec", "Episode length (seconds, 45 to 180)", "n"],
  ["episode_count", "Number of episodes (5 to 100)", "n"],
  ["hook_deadline_sec", "Hook on screen by second", "n"],
  ["release_cadence", "Release pattern and time", "t"],
  ["platforms", "Platforms", "t"],
  ["caption_style", "Caption style", "t"],
  ["safe_zone", "Safe zone", "t"],
  ["ai_label", "AI label", "t"],
  ["convention_i_keep", "A convention you keep", "t"],
  ["convention_i_break", "A convention you break", "t"],
];

export function BibleView({ view, onSaved }: { view: SeriesView; onSaved: (v: SeriesView) => void }) {
  const [s, setS] = useState<Series>(view.series);
  const [dirty, setDirty] = useState(false);
  const a = useAction();
  useEffect(() => {
    setS(view.series);
    setDirty(false);
  }, [view.series]);
  const up = (patch: Partial<Series>) => {
    setS({ ...s, ...patch });
    setDirty(true);
  };
  const upChar = (i: number, patch: Partial<Character>) => up({ characters: s.characters.map((c, j) => (j === i ? { ...c, ...patch } : c)) });
  const upLoc = (i: number, patch: Partial<Location>) => up({ locations: s.locations.map((l, j) => (j === i ? { ...l, ...patch } : l)) });
  const save = () =>
    a.run("Saving", async () => {
      // A new character gets a file-safe id from the name, once.
      const characters = s.characters.map((c, i) => ({ ...c, id: c.id && !["lead", "opponent", "ally", ""].includes(c.id) ? c.id : slug(c.name.split(" ").slice(0, 2).join(" ")) || `character-${i + 1}` }));
      onSaved(await api.saveSeries({ ...s, characters, format: { ...s.format, series_title: s.title } }));
      return "Saved. series.json, series-bible.csv and format-sheet.csv are up to date.";
    });
  const words = s.logline.text.trim().split(/\s+/).filter(Boolean).length;

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h2>Series bible</h2>
          <p className="muted">One page the whole series obeys. Every prompt and every script step reads from it.</p>
        </div>
        <div className="actions">
          <FilePick label="Import series-bible.csv" accept=".csv,text/csv" onText={(t) => a.run("Importing", async () => (await api.importCsv(s.id, "bible", t), onSaved(await api.series(s.id)), "Bible imported."))} />
          <a className="ghost small button" href={api.csvUrl(s.id, "bible")}>Export series-bible.csv</a>
          <a className="ghost small button" href={api.csvUrl(s.id, "format")}>Export format-sheet.csv</a>
          <button className="primary" disabled={!dirty || !!a.busy} onClick={save}>
            Save bible
          </button>
        </div>
      </header>
      <Status a={a} />
      <Checks results={view.checks.filter((c) => c.name === "Series bible" || c.name === "Format sheet")} />

      <section className="card">
        <h3>The premise</h3>
        <div className="form two">
          <Field label="Series title">
            <Text value={s.title} onChange={(v) => up({ title: v })} />
          </Field>
          <Field label="Client or channel">
            <Text value={s.client} onChange={(v) => up({ client: v })} />
          </Field>
          <Field label="Genre" hint="e.g. workplace drama, family secret, revenge, romance">
            <Text value={s.genre ?? ""} onChange={(v) => up({ genre: v })} />
          </Field>
          <Field label="Shape" hint="Prompts and pictures you make from now on use this shape. Clips you already have keep theirs.">
            <ShapeSelect value={s.format.aspect_ratio} onChange={(v) => up({ format: { ...s.format, aspect_ratio: v, resolution: resolutionOf(shapeOf(v)) } })} />
          </Field>
          <Field label={`Logline (${words} of 35 words)`} hint="When [event], a [flawed lead] must [goal] before [deadline], or [what is lost]." wide>
            <Text rows={2} value={s.logline.text} onChange={(v) => up({ logline: { ...s.logline, text: v } })} />
          </Field>
          <Field label="1. When… (an event that cannot be undone)">
            <Text value={s.logline.event} onChange={(v) => up({ logline: { ...s.logline, event: v } })} />
          </Field>
          <Field label="2. A flawed lead">
            <Text value={s.logline.lead} onChange={(v) => up({ logline: { ...s.logline, lead: v } })} />
          </Field>
          <Field label="3. Must… before… (a goal with a clock)">
            <Text value={s.logline.goal} onChange={(v) => up({ logline: { ...s.logline, goal: v } })} />
          </Field>
          <Field label="4. Or lose…">
            <Text value={s.logline.loss} onChange={(v) => up({ logline: { ...s.logline, loss: v } })} />
          </Field>
          <Field label="Series question" hint="The one question the last episode must answer. End it with a question mark." wide>
            <Text value={s.series_question} onChange={(v) => up({ series_question: v })} />
          </Field>
          <Field label="Brief and brand rules" wide>
            <Text rows={5} value={s.brief} onChange={(v) => up({ brief: v })} />
          </Field>
        </div>
      </section>

      <section className="card">
        <h3>Characters</h3>
        <p className="callout">
          <b>Fictional people and brands only.</b> No celebrity, politician, colleague or relative by name or by photo. No real brand, logo or shop sign. No voice cloned from a real person.
        </p>
        <div className="cards">
          {s.characters.map((c, i) => (
            <div className="char" key={i}>
              <div className="char-top">
                {c.reference_image ? <img className="face" src={api.file(s.id, c.reference_image)} alt={`Character sheet for ${c.name}`} /> : <div className="no-ref">No character sheet yet. Make one in an episode's Generate step.</div>}
                <div className="form">
                  <Field label="Name">
                    <Text value={c.name} onChange={(v) => upChar(i, { name: v })} />
                  </Field>
                  <Field label="Role">
                    <select value={c.role} onChange={(e) => upChar(i, { role: e.target.value as Character["role"] })}>
                      {["lead", "opponent", "ally", "other"].map((r) => (
                        <option key={r}>{r}</option>
                      ))}
                    </select>
                  </Field>
                </div>
              </div>
              <div className="form">
                <Field label="Want">
                  <Text value={c.want} onChange={(v) => upChar(i, { want: v })} />
                </Field>
                <Field label="Obstacle">
                  <Text value={c.obstacle} onChange={(v) => upChar(i, { obstacle: v })} />
                </Field>
                <Field label="Flaw">
                  <Text value={c.flaw} onChange={(v) => upChar(i, { flaw: v })} />
                </Field>
                <Field label="Look (for the character sheet)">
                  <Text value={c.look} onChange={(v) => upChar(i, { look: v })} />
                </Field>
                <Field label="Identity words" hint="Comma-separated. These exact words go into every prompt that shows this character. Never reword them.">
                  <Text value={c.identity.join(", ")} onChange={(v) => upChar(i, { identity: v.split(",").map((x) => x.trimStart()) })} />
                </Field>
                <div className="form two tight">
                  <Field label="Noun" hint="woman, man, girl…">
                    <Text value={c.noun} onChange={(v) => upChar(i, { noun: v })} />
                  </Field>
                  <Field label="Also means this character" hint="Words in a shot row, e.g. silver watch">
                    <Text value={c.aliases.join(", ")} onChange={(v) => upChar(i, { aliases: v.split(",").map((x) => x.trimStart()) })} />
                  </Field>
                </div>
                <Field label="First line">
                  <Text value={c.first_line} onChange={(v) => upChar(i, { first_line: v })} />
                </Field>
                <Field label="Voice direction" hint="Age, mood, pace, accent. For Higgsfield voice, add the voice id below.">
                  <Text value={c.voice.direction} onChange={(v) => upChar(i, { voice: { ...c.voice, direction: v } })} />
                </Field>
                <div className="form two tight">
                  <Field label="Higgsfield voice id">
                    <Text value={c.voice.higgsfield_voice_id ?? ""} onChange={(v) => upChar(i, { voice: { ...c.voice, higgsfield_voice_id: v } })} />
                  </Field>
                  <Field label="Voice type">
                    <select value={c.voice.higgsfield_voice_type ?? "preset"} onChange={(e) => upChar(i, { voice: { ...c.voice, higgsfield_voice_type: e.target.value } })}>
                      <option>preset</option>
                      <option>element</option>
                    </select>
                  </Field>
                </div>
              </div>
              <button className="ghost small danger" onClick={() => up({ characters: s.characters.filter((_, j) => j !== i) })}>
                Remove {c.name || "this character"}
              </button>
            </div>
          ))}
        </div>
        <button className="ghost small" onClick={() => up({ characters: [...s.characters, { id: "", role: "other", name: "", want: "", obstacle: "", flaw: "", look: "", noun: "person", identity: [], first_line: "", aliases: [], reference_image: "", voice: { direction: "" } }] })}>
          + Add a character
        </button>
      </section>

      <section className="card">
        <h3>Locations and the look</h3>
        <p className="muted">One backplate per place, reused in every episode, so the room does not change. Name a place the same way in every shot row.</p>
        <div className="cards">
          {s.locations.map((l, i) => (
            <div className="char" key={i}>
              <div className="char-top">
                {l.backplate ? <img src={api.file(s.id, l.backplate)} alt={`Backplate for ${l.name}`} /> : <div className="no-ref">No backplate yet.</div>}
                <div className="form">
                  <Field label="Name">
                    <Text value={l.name} onChange={(v) => upLoc(i, { name: v, id: l.backplate ? l.id : slug(v) || l.id })} />
                  </Field>
                  <Field label="Words that mean this place" hint="Comma-separated: shop, counter, doorway">
                    <Text value={l.keywords.join(", ")} onChange={(v) => upLoc(i, { keywords: v.split(",").map((x) => x.trimStart()) })} />
                  </Field>
                </div>
              </div>
              <div className="form">
                <Field label="Backplate description" hint="The empty place at the right time of day. No people, no readable signs.">
                  <Text rows={2} value={l.description} onChange={(v) => upLoc(i, { description: v })} />
                </Field>
                <Field label="Lighting" hint="Becomes the LIGHTING line of every shot here.">
                  <Text value={l.lighting} onChange={(v) => upLoc(i, { lighting: v })} />
                </Field>
              </div>
              <button className="ghost small danger" onClick={() => up({ locations: s.locations.filter((_, j) => j !== i) })}>
                Remove {l.name || "this location"}
              </button>
            </div>
          ))}
        </div>
        <button className="ghost small" onClick={() => up({ locations: [...s.locations, { id: `place-${s.locations.length + 1}`, name: "", description: "", lighting: "", keywords: [], backplate: "" }] })}>
          + Add a location
        </button>
        <div className="form two" style={{ marginTop: "1rem" }}>
          <Field label="STYLE line (every shot)">
            <Text value={s.style.look} onChange={(v) => up({ style: { ...s.style, look: v } })} />
          </Field>
          <Field label="AVOID line (every shot)">
            <Text value={s.style.avoid} onChange={(v) => up({ style: { ...s.style, avoid: v } })} />
          </Field>
        </div>
      </section>

      <section className="card">
        <h3>Format sheet</h3>
        <div className="form two">
          {FORMAT_LABELS.map(([k, label, t]) => (
            <Field key={k} label={label}>
              {t === "n" ? (
                <input type="number" value={s.format[k] as number} onChange={(e) => up({ format: { ...s.format, [k]: Number(e.target.value) } })} />
              ) : (
                <Text value={String(s.format[k])} onChange={(v) => up({ format: { ...s.format, [k]: v } })} />
              )}
            </Field>
          ))}
        </div>
      </section>
    </div>
  );
}
