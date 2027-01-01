// Story and characters (the course's series bible): logline in four parts, format sheet, characters, locations and the look.
import { GENRES } from "../../shared/genres";
import { useEffect, useState } from "react";
import { Unit, kindOf } from "../../shared/kinds";
import type { Character, FormatSheet, Location, Series } from "../../shared/types";
import { slug } from "../../shared/types";
import { api, type SeriesView } from "../api";
import { resolutionOf, shapeOf } from "../../shared/frame";
import { editing } from "../clipboard";
import { Checks, Field, FilePick, ShapeSelect, Status, Text, useAction } from "../ui";

const FORMAT_LABELS: [keyof FormatSheet, string, "n" | "t"][] = [
  ["episode_length_sec", "Seconds each", "n"],
  ["episode_count", "How many", "n"],
  ["hook_deadline_sec", "First striking image (hook) by second", "n"],
  ["release_cadence", "Which days and time you post", "t"],
  ["platforms", "Platforms", "t"],
  ["caption_style", "Caption style", "t"],
  ["safe_zone", "Area to keep clear of captions and faces", "t"],
  ["ai_label", "AI label", "t"],
  ["convention_i_keep", "Something typical of this genre that you keep", "t"],
  ["convention_i_break", "Something typical that you change", "t"],
];

export function BibleView({ view, onSaved }: { view: SeriesView; onSaved: (v: SeriesView) => void }) {
  const [s, setS] = useState<Series>(view.series);
  const [dirty, setDirty] = useState(false);
  const a = useAction();
  useEffect(() => {
    // Something else saved the series (the Writer menu, for one): keep what is being typed here.
    setS((x) => (dirty ? { ...x, providers: view.series.providers } : view.series));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view.series]);
  useEffect(() => {
    editing.dirty = dirty;
    return () => void (editing.dirty = false);
  }, [dirty]);
  const take = (v: SeriesView) => {
    setDirty(false);
    onSaved(v);
  };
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
      take(await api.saveSeries({ ...s, characters, format: { ...s.format, series_title: s.title } }));
      return "Saved. series.json, series-bible.csv and format-sheet.csv are up to date.";
    });
  const words = s.logline.text.trim().split(/\s+/).filter(Boolean).length;

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h2>Story and characters</h2>
          <p className="muted">The facts every {Unit(s).toLowerCase()} uses: the story, the people, the places and the look.{kindOf(s).id === "drama" && " The course calls this page the series bible."}</p>
        </div>
        <div className="actions">
          <FilePick label="Import series-bible.csv" accept=".csv,text/csv" onText={(t) => a.run("Importing", async () => (await api.importCsv(s.id, "bible", t), take(await api.series(s.id)), "Story and characters imported."))} />
          <a className="ghost small button" href={api.csvUrl(s.id, "bible")}>Export series-bible.csv</a>
          <a className="ghost small button" href={api.csvUrl(s.id, "format")}>Export format-sheet.csv</a>
          <button className="primary" disabled={!dirty || !!a.busy} onClick={save}>
            Save
          </button>
        </div>
      </header>
      <Status a={a} />
      <Checks results={view.checks.filter((c) => c.name === "Series bible" || c.name === "Format sheet")} />

      <section className="card">
        <h3>The story</h3>
        <div className="form two">
          <Field label="Series title">
            <Text value={s.title} onChange={(v) => up({ title: v })} />
          </Field>
          <Field label="Client or channel">
            <Text value={s.client} onChange={(v) => up({ client: v })} />
          </Field>
          <Field label="Genre" hint="e.g. workplace drama, family secret, revenge, romance">
            <input list="genre-list" value={s.genre ?? ""} onChange={(e) => up({ genre: e.target.value })} />
            <datalist id="genre-list">{GENRES.map((g) => <option key={g.id} value={g.name} />)}</datalist>
          </Field>
          <Field label="Shape" hint="Prompts and pictures you make from now on use this shape. Clips you already have keep theirs.">
            <ShapeSelect value={s.format.aspect_ratio} onChange={(v) => up({ format: { ...s.format, aspect_ratio: v, resolution: resolutionOf(shapeOf(v)) } })} />
          </Field>
          <Field label={`The story in one sentence (${words} of 35 words)`} hint="When [something happens], a [person with a weakness] must [do something] before [a deadline], or [lose something]. The course calls this the logline." wide>
            <Text rows={2} value={s.logline.text} onChange={(v) => up({ logline: { ...s.logline, text: v } })} />
          </Field>
          <Field label="1. When… (something happens that cannot be undone)">
            <Text value={s.logline.event} onChange={(v) => up({ logline: { ...s.logline, event: v } })} />
          </Field>
          <Field label="2. Who? (your main character and their weakness)">
            <Text value={s.logline.lead} onChange={(v) => up({ logline: { ...s.logline, lead: v } })} />
          </Field>
          <Field label="3. Must do what, before when?">
            <Text value={s.logline.goal} onChange={(v) => up({ logline: { ...s.logline, goal: v } })} />
          </Field>
          <Field label="4. Or lose what?">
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
                {c.reference_image ? <img className="face" src={api.file(s.id, c.reference_image)} alt={`Character sheet for ${c.name}`} /> : <div className="no-ref">No character sheet yet. Make one under Character Set.</div>}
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
                <Field label="What they want">
                  <Text value={c.want} onChange={(v) => upChar(i, { want: v })} />
                </Field>
                <Field label="What stops them">
                  <Text value={c.obstacle} onChange={(v) => upChar(i, { obstacle: v })} />
                </Field>
                <Field label="Their weakness">
                  <Text value={c.flaw} onChange={(v) => upChar(i, { flaw: v })} />
                </Field>
                <Field label="Look (for the character sheet)">
                  <Text value={c.look} onChange={(v) => upChar(i, { look: v })} />
                </Field>
                <Field label="Fixed look words" hint="Separate with commas. The app puts these exact words in every prompt with this character, so they always look the same.">
                  <Text value={c.identity.join(", ")} onChange={(v) => upChar(i, { identity: v.split(",").map((x) => x.trimStart()) })} />
                </Field>
                <div className="form two tight">
                  <Field label="The prompt calls them" hint="woman, man, girl…">
                    <Text value={c.noun} onChange={(v) => upChar(i, { noun: v })} />
                  </Field>
                  <Field label="Other words for this character" hint="e.g. silver watch">
                    <Text value={c.aliases.join(", ")} onChange={(v) => upChar(i, { aliases: v.split(",").map((x) => x.trimStart()) })} />
                  </Field>
                </div>
                <Field label="First line">
                  <Text value={c.first_line} onChange={(v) => upChar(i, { first_line: v })} />
                </Field>
                <Field label="How they sound" hint="Age, mood, pace, accent. For Higgsfield voice, add the voice id below.">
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
        <h3>Places and the look</h3>
        <p className="muted">One background picture per place, used in every episode, so the room does not change. Use the same name for a place in every shot.</p>
        <div className="cards">
          {s.locations.map((l, i) => (
            <div className="char" key={i}>
              <div className="char-top">
                {l.backplate ? <img src={api.file(s.id, l.backplate)} alt={`Background picture of ${l.name}`} /> : <div className="no-ref">No background picture yet.</div>}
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
                <Field label="What the empty place looks like" hint="Say the time of day. No people, no readable signs.">
                  <Text rows={2} value={l.description} onChange={(v) => upLoc(i, { description: v })} />
                </Field>
                <Field label="Lighting" hint="Used in every shot in this place.">
                  <Text value={l.lighting} onChange={(v) => upLoc(i, { lighting: v })} />
                </Field>
              </div>
              <button className="ghost small danger" onClick={() => up({ locations: s.locations.filter((_, j) => j !== i) })}>
                Remove {l.name || "this place"}
              </button>
            </div>
          ))}
        </div>
        <button className="ghost small" onClick={() => up({ locations: [...s.locations, { id: `place-${s.locations.length + 1}`, name: "", description: "", lighting: "", keywords: [], backplate: "" }] })}>
          + Add a place
        </button>
        <div className="form two" style={{ marginTop: "1rem" }}>
          <Field label="Style of every shot">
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
            <Field key={k} label={k === "episode_length_sec" ? `${Unit(s)} length (seconds, ${kindOf(s).range.join(" to ")})` : k === "episode_count" ? `Number of ${Unit(s).toLowerCase()}s (${kindOf(s).id === "drama" ? 5 : 1} to 100)` : label}>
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
