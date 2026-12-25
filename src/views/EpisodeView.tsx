// One episode, six steps: beats -> script -> shots -> prompts -> generate and log -> edit list and export.
import { useEffect, useRef, useState } from "react";
import { changedParts, renderPrompt, videoMessage } from "../../shared/prompt";
import { spokenWords, wordLimit } from "../../shared/rules";
import type { BatchEstimate, Beat, EdlRow, PromptLogRow, PromptParts, Script, ScriptLine, Series, Shot, ShotPrompt } from "../../shared/types";
import { PROMPT_PART_LABELS, epDir } from "../../shared/types";
import { api, type EpisodeView as EpView } from "../api";
import { copyText, editing } from "../clipboard";
import { FRAMING_WORDS, HOW_WORDS, PART_WORDS, plain } from "../../shared/plain";
import { Checks, FilePick, Grid, Media, Status, useAction, writerName, type Col } from "../ui";

type Kind = "beats" | "script" | "shots" | "edl";
const STEPS = ["Outline", "Script", "Shots", "Prompts", "Make and check", "Edit list"] as const;
const BEAT_COLS: Col<Beat>[] = [
  { key: "beat", label: "Part", width: "13rem", type: "select", options: ["hook", "setup", "turn", "escalation", "cliffhanger"], words: PART_WORDS },
  { key: "start_sec", label: "Start (s)", width: "5.5rem", type: "number" },
  { key: "end_sec", label: "End (s)", width: "5.5rem", type: "number" },
  { key: "what_happens", label: "What we see" },
  { key: "purpose", label: "Why it is there", width: "26%" },
];
const LINE_COLS: Col<ScriptLine>[] = [
  { key: "time_sec", label: "At (s)", width: "5rem", type: "number" },
  { key: "kind", label: "Kind", width: "8rem", type: "select", options: ["VO", "DIALOGUE", "SFX", "END CARD"], words: { VO: "Voice-over", DIALOGUE: "Dialogue", SFX: "Sound effect", "END CARD": "End card" } },
  { key: "speaker", label: "Speaker", width: "16%" },
  { key: "text", label: "Line (12 words or fewer)" },
];
const EDL_COLS: Col<EdlRow>[] = [
  { key: "shot", label: "Shot", width: "13rem", readOnly: true },
  { key: "in_sec", label: "In", width: "4.5rem" },
  { key: "out_sec", label: "Out", width: "4.5rem" },
  { key: "reason_for_the_cut", label: "Why the cut is there (or the setting)" },
  { key: "continuity_fix", label: "Matching fix (hair, clothes, props)", width: "28%" },
];

export function EpisodeView({ series, n, steps, onSeriesChanged }: { series: Series; n: number; steps: number[]; onSeriesChanged: () => void }) {
  const id = series.id;
  const [v, setV] = useState<EpView | null>(null);
  const [picked, setStep] = useState(0);
  const step = steps.includes(picked) ? picked : steps[0]; // each left-panel tab shows its own steps
  const [beats, setBeats] = useState<Beat[]>([]);
  const [lines, setLines] = useState<ScriptLine[]>([]);
  const [shots, setShots] = useState<Shot[]>([]);
  const [edl, setEdl] = useState<EdlRow[]>([]);
  const [dirty, setDirtyList] = useState<Kind[]>([]); // the tables with unsaved edits
  const unsaved = useRef<Kind[]>([]); // the same list, current inside a running action
  const mark = (list: Kind[]) => setDirtyList((unsaved.current = list));
  const setDirty = (k: Kind) => mark([...new Set([...unsaved.current, k])]);
  const [est, setEst] = useState<{ e: BatchEstimate; scope: string; only?: string[] } | null>(null);
  const a = useAction();
  useEffect(() => {
    editing.dirty = dirty.length > 0;
    return () => void (editing.dirty = false);
  }, [dirty]);

  /** Show what the server has. `fresh` is the table that was just saved or written: the others keep unsaved edits. */
  const take = (x: EpView, fresh?: Kind) => {
    const keep = unsaved.current.filter((k) => k !== fresh);
    setV(x);
    if (!keep.includes("beats")) setBeats(x.episode.beats);
    if (!keep.includes("script")) setLines(x.episode.script?.lines ?? []);
    if (!keep.includes("shots")) setShots(x.episode.shots);
    if (!keep.includes("edl")) setEdl(x.episode.edl);
    mark(keep);
  };
  useEffect(() => {
    setV(null);
    a.run("Opening the episode", async () => take(await api.episode(id, n)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, n]);
  if (!v) return <div className="view"><Status a={a} /></div>;

  const ep = v.episode;
  const L = series.format.episode_length_sec;
  const check = (name: string) => v.checks.filter((c) => c.name === name);
  const act = (label: string, fn: () => Promise<EpView>, done?: (x: EpView) => string, fresh?: Kind) => a.run(label, async () => { const x = await fn(); take(x, fresh); onSeriesChanged(); return done?.(x); });
  const title = `${series.title.toUpperCase()} · EPISODE ${n} · ${(ep.arc?.title ?? "").toUpperCase()}`;
  const words = spokenWords({ title, lines });
  const done = [ep.beats.length > 0, !!ep.script, ep.shots.length > 0, ep.prompts.length > 0, ep.log.some((r) => r.accepted.toLowerCase() === "yes"), ep.exported.length > 0];
  const writerLabel = series.providers.writing === "mock" ? "the practice writer" : writerName(series.providers.writing);

  const ask = (scope: string, only?: string[]) => a.run("Checking the cost", async () => setEst({ e: await api.estimate(id, n, scope, only), scope, only }));
  const confirm = () => {
    const cur = est!;
    setEst(null);
    act("Generating", () => api.post(id, n, "generate", { scope: cur.scope, only: cur.only, token: cur.e.token }), (x) => {
      const bad = (x.results ?? []).filter((r) => !r.ok);
      return bad.length ? `${(x.results ?? []).length - bad.length} made, ${bad.length} failed: ${bad[0].error}` : `${(x.results ?? []).length} made. Check each one against the script.`;
    });
  };

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h2>
            Episode {n}
            {ep.arc?.title ? `: ${ep.arc.title}` : ""}
          </h2>
          {ep.arc ? (
            <p className="muted">
              <b>First image</b> {ep.arc.hook} · <b>Surprise</b> {ep.arc.turn} · <b>Ending</b> {ep.arc.cliffhanger} · <b>Tension</b> {ep.arc.stakes} · <b>Question left open</b> {ep.arc.open_question}
            </p>
          ) : (
            <p className="muted">This episode is not planned yet. Open Episodes, then Episode plan.</p>
          )}
        </div>
      </header>
      <nav className="steps" aria-label="Episode steps">
        {steps.map((i) => (
          <button key={i} className={`${i === step ? "on" : ""}${done[i] ? " done" : ""}`} onClick={() => setStep(i)} aria-current={i === step ? "step" : undefined}>
            <span className="n">{i + 1}</span>
            {STEPS[i]}
          </button>
        ))}
      </nav>
      <Status a={a} />
      <details className="sofar">
        <summary>The story so far (the writer reads this first)</summary>
        <pre>{plain(v.story_so_far)}</pre>
      </details>

      {step === 0 && (
        <section className="card">
          <div className="card-head">
            <p className="muted">The episode in five parts. Show the first striking image (hook) by second {series.format.hook_deadline_sec}, put the surprise (turn) in the first half, and end on an open question (cliffhanger).</p>
            <div className="actions">
              <FilePick label="Import CSV" accept=".csv" onText={(t) => a.run("Importing", async () => (await api.importCsv(id, "beats", t, n), take(await api.episode(id, n), "beats"), "Outline imported."))} />
              <a className="ghost small button" href={api.csvUrl(id, "beats", n)}>Export CSV</a>
              <button className="ghost" disabled={!!a.busy || !ep.arc} onClick={() => act("Writing the outline", () => api.post(id, n, "beats/generate"), (x) => `Outline drafted by ${x.by}.`, "beats")}>
                Draft with {writerLabel}
              </button>
              <button className="primary" disabled={!dirty.includes("beats")} onClick={() => act("Saving", () => api.put(id, n, "beats", beats), () => "Saved to beat-sheet.csv.", "beats")}>
                Save
              </button>
            </div>
          </div>
          <Checks results={check("Beat sheet")} />
          <Grid cols={BEAT_COLS} rows={beats} blank={() => ({ beat: "setup", start_sec: beats[beats.length - 1]?.end_sec ?? 0, end_sec: L, what_happens: "", purpose: "" })} onChange={(r) => (setBeats(r), setDirty("beats"))} />
        </section>
      )}

      {step === 1 && (
        <section className="card">
          <div className="card-head">
            <p className="muted">
              <b className={words > wordLimit(L) ? "over" : ""}>{words}</b> of {wordLimit(L)} spoken words for {L} seconds. Say less than the picture: cut every line that describes what we can already see.
            </p>
            <div className="actions">
              <FilePick label="Import script.txt" accept=".txt" onText={(t) => a.run("Importing", async () => (await api.importCsv(id, "script", t, n), take(await api.episode(id, n), "script"), "Script imported."))} />
              <a className="ghost small button" href={api.csvUrl(id, "script", n)}>Export script.txt</a>
              <button className="ghost" disabled={!!a.busy || !ep.beats.length} onClick={() => act("Writing the script", () => api.post(id, n, "script/generate"), (x) => `Script drafted by ${x.by}.`, "script")}>
                Draft with {writerLabel}
              </button>
              <button className="primary" disabled={!dirty.includes("script")} onClick={() => act("Saving", () => api.put(id, n, "script", { title, lines }), () => "Saved to script.txt.", "script")}>
                Save
              </button>
            </div>
          </div>
          <Checks results={check("Script")} />
          <Grid cols={LINE_COLS} rows={lines} blank={() => ({ time_sec: (lines[lines.length - 1]?.time_sec ?? 0) + 4, kind: "DIALOGUE" as const, speaker: "", text: "" })} onChange={(r) => (setLines(r), setDirty("script"))} />
        </section>
      )}

      {step === 2 && (
        <section className="card">
          <div className="card-head">
            <p className="muted">One character and one action per shot, 10 seconds at most. Choose how each one is made: <b>Film with AI</b>, <b>Suggest it</b> (a sound or a reaction tells it), or <b>Make in the editor</b> (words on screen, phone screens, the end card). Shots with readable words go to the editor for you.</p>
            <div className="actions">
              <FilePick label="Import CSV" accept=".csv" onText={(t) => a.run("Importing", async () => (await api.importCsv(id, "shots", t, n), take(await api.episode(id, n), "shots"), "Shot list imported."))} />
              <a className="ghost small button" href={api.csvUrl(id, "shots", n)}>Export CSV</a>
              <button className="ghost" disabled={!!a.busy || !ep.beats.length} onClick={() => act("Writing the shot list", () => api.post(id, n, "shots/generate"), (x) => `Shot list drafted by ${x.by}.`, "shots")}>
                Draft with {writerLabel}
              </button>
              <button className="primary" disabled={!dirty.includes("shots")} onClick={() => act("Saving", () => api.put(id, n, "shots", shots), (x) => (x.forced_to_editor?.length ? `Saved. Shot ${x.forced_to_editor.join(", ")} shows readable words, so it will be made in the editor.` : "Saved to shot-list.csv."), "shots")}>
                Save
              </button>
            </div>
          </div>
          <Checks results={check("Shot list")} />
          <Grid<Shot>
            numbered
            wide
            cols={[
              { key: "start_sec", label: "Start", width: "4.4rem", type: "number" },
              { key: "end_sec", label: "End", width: "4.4rem", type: "number" },
              { key: "framing", label: "How close", width: "11rem", type: "select", options: ["ECU", "CU", "MCU", "MS", "WS", "insert"], words: FRAMING_WORDS },
              { key: "subject", label: "Who or what we see" },
              { key: "action", label: "ONE action" },
              { key: "location", label: "Place", width: "11%" },
              { key: "sound", label: "Sound", width: "12%" },
              { key: "coverage", label: "How it is made", width: "8.5rem", type: "select", options: ["generate", "imply", "editor"], words: HOW_WORDS },
              { key: "character", label: "Character", width: "7rem", type: "select", options: ["", ...series.characters.map((c) => c.id)] },
            ]}
            rows={shots}
            blank={() => ({ shot: shots.length + 1, start_sec: shots[shots.length - 1]?.end_sec ?? 0, end_sec: (shots[shots.length - 1]?.end_sec ?? 0) + 6, framing: "MCU", subject: "", action: "", location: series.locations[0]?.name ?? "", sound: "", coverage: "generate", character: "" })}
            onChange={(r) => (setShots(r), setDirty("shots"))}
          />
        </section>
      )}

      {step === 3 && (
        <section className="card">
          <div className="card-head">
            <p className="muted">One prompt for each shot you film with AI. The app adds the character's fixed look words and pictures for you. After the first version, change one part at a time.</p>
            <div className="actions">
              <button className="ghost" disabled={!!a.busy || !ep.shots.length || series.providers.writing === "mock"} onClick={() => act(`Sharpening the prompts with ${writerLabel}`, () => api.post(id, n, "prompts/polish"), (x) => `Prompts sharpened by ${x.by}.`)}>
                Sharpen with {writerLabel}
              </button>
              <button className="primary" disabled={!!a.busy || !ep.shots.length} onClick={() => act("Building prompts", () => api.post(id, n, "prompts/build"), (x) => (x.kept?.length ? `Prompts built. Shot ${x.kept.join(", ")} already has versions, so its prompt was kept.` : "Prompts built from the shot list."))}>
                {ep.prompts.length ? "Rebuild from the shot list" : "Build prompts"}
              </button>
            </div>
          </div>
          {!ep.prompts.length && <p className="empty">No prompts yet. Build them from the shot list.</p>}
          {ep.prompts.map((p) => (
            <PromptCard key={p.shot} p={p} series={series} shot={ep.shots.find((s) => s.shot === p.shot)} script={ep.script} versions={ep.log.filter((r) => r.shot === String(p.shot)).length} busy={!!a.busy} onClip={(tool, f) => act(`Adding the clip to shot ${p.shot}`, () => api.addClip(id, n, p.shot, tool, f), () => `Clip added to shot ${p.shot}. Check it under Prompts, step 5.`)} onError={a.setError} onRefine={(part, value) => act("Saving the change", () => api.post(id, n, "prompts/refine", { shot: p.shot, part, value }), () => `Shot ${p.shot}: one change saved. Generate the next version in step 5.`)} />
          ))}
        </section>
      )}

      {step === 4 && (
        <section className="card">
          <div className="card-head">
            <p className="muted">
              Make the pictures first, then the video, then the voices. You see the cost and confirm first. Video tool: <b>{writerName(series.providers.video)}</b>. Then check each result against the script. No credits? Press Export to use Meta Muse or ChatGPT.
            </p>
            <div className="actions">
              <button className="ghost" disabled={!!a.busy} onClick={() => ask("refs")}>Characters and places</button>
              <button className="primary" disabled={!!a.busy || !ep.prompts.length} onClick={() => ask("shots")}>Film the shots</button>
              <button className="ghost" disabled={!!a.busy || !ep.script} onClick={() => ask("voices")}>Voice lines</button>
              <a className="ghost small button" href={api.csvUrl(id, "log", n)}>Export prompt-log.csv</a>
            </div>
          </div>
          <Checks results={check("Prompt log")} />
          <LogList id={id} n={n} rows={ep.log} prompts={ep.prompts} busy={!!a.busy} onJudge={(r, result, accepted) => act("Saving your verdict", () => api.post(id, n, "judge", { shot: r.shot, version: r.version, result, accepted }))} onAgain={(shot) => ask("shots", [shot])} />
        </section>
      )}

      {step === 5 && (
        <section className="card">
          <div className="card-head">
            <p className="muted">The order of the shots and why each cut is there. Note at least one thing you fixed so the shots match, such as hair, clothes or props. Build a folder for CapCut or another editor here too.</p>
            <div className="actions">
              <button className="ghost" disabled={!!a.busy || !ep.shots.length || dirty.includes("edl")} onClick={() => act("Building the edit list", () => api.post(id, n, "edl/build"), () => "Edit list built from the shot list. Your reasons and fixes were kept.", "edl")}>
                {ep.edl.length ? "Refresh from the shot list" : "Build the edit list"}
              </button>
              <a className="ghost small button" href={api.csvUrl(id, "edl", n)}>Export CSV</a>
              <button className="ghost" disabled={!dirty.includes("edl")} onClick={() => act("Saving", () => api.put(id, n, "edl", edl), () => "Saved to edit-decision-list.csv.", "edl")}>
                Save
              </button>
              <button className="ghost" disabled={!!a.busy || !ep.shots.length || dirty.includes("edl")} onClick={() => act("Building the editor folder", () => api.post(id, n, "export"), (x) => `Editor folder ready: ${x.files?.length} files in ${x.dir}${x.notes?.length ? `. Note: ${x.notes.join(" ")}` : ""}`)}>
                Build editor folder
              </button>
            </div>
          </div>
          <Checks results={check("Edit decision list")} />
          <Grid cols={EDL_COLS} rows={edl} onChange={(r) => (setEdl(r), setDirty("edl"))} />
          {ep.exported.length > 0 && (
            <div className="pack">
              <h4>Editor folder</h4>
              {ep.exported.includes("rough-cut.mp4") && <Media src={`${api.file(id, `episodes/${epDir(n)}/export/rough-cut.mp4`)}?t=${ep.exported.length}`} label="Rough cut" />}
              <ul>
                {ep.exported.map((f) => (
                  <li key={f}>{f === "AI-DISCLOSURE.txt" ? <b>{f}: read it before you publish</b> : f}</li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      {est && <CostDialog est={est.e} onCancel={() => setEst(null)} onConfirm={confirm} />}
    </div>
  );
}

function PromptCard({ p, series, shot, script, versions, busy, onClip, onError, onRefine }: { p: ShotPrompt; series: Series; shot?: Shot; script: Script | null; versions: number; busy: boolean; onClip: (tool: string, f: File) => void; onError: (m: string) => void; onRefine: (part: keyof PromptParts, value: string) => void }) {
  const [part, setPart] = useState<keyof PromptParts>("action");
  const [value, setValue] = useState(p.parts.action);
  useEffect(() => setValue(p.parts[part]), [part, p]);
  const who = series.characters.find((c) => c.id === p.character);
  const draft = { ...p.parts, [part]: value };
  const diff = changedParts(p.generated_parts ?? p.parts, draft);
  return (
    <div className="prompt">
      <div className="prompt-head">
        <b>Shot {p.shot}</b>
        <span className="muted">{p.duration_sec} s · {who ? who.name : "no character"} · {versions} version{versions === 1 ? "" : "s"} made</span>
        <span className="refs">{p.references.map((r) => <img key={r} className={r.includes("char-") ? "face" : undefined} src={api.file(series.id, r)} alt={`Reference image ${r}`} title={r} />)}</span>
      </div>
      <dl>
        {PROMPT_PART_LABELS.map(([k, label]) => (
          <div key={k}>
            <dt>{label}</dt>
            <dd>{p.parts[k]}</dd>
          </div>
        ))}
      </dl>
      {p.pending_change && <p className="callout small">Change waiting for the next version: <b>{p.pending_change}</b></p>}
      {versions > 0 && (
        <div className="refine">
          <label>
            Change ONE part
            <select value={part} onChange={(e) => setPart(e.target.value as keyof PromptParts)}>
              {PROMPT_PART_LABELS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
          </label>
          <textarea aria-label={`New text for shot ${p.shot}`} rows={2} value={value} onChange={(e) => setValue(e.target.value)} />
          <button className="ghost" disabled={busy || diff.length !== 1} onClick={() => onRefine(part, value)} title={diff.length > 1 ? `You would change ${diff.join(" and ")}` : ""}>
            Save this one change
          </button>
        </div>
      )}
      <PasteOut p={p} message={videoMessage(series, p, shot, script, { sheet: real(who?.reference_image), place: real(series.locations.find((l) => l.id === p.location_id)?.backplate) })} seriesId={series.id} busy={busy} onClip={onClip} onError={onError} />
      <details>
        <summary>The prompt as sent</summary>
        <p className="mono">{renderPrompt(p.parts)}</p>
      </details>
    </div>
  );
}

const real = (file: string | undefined) => !!file && /\.(png|jpe?g|webp)$/i.test(file); // a mock card is not a picture to attach

/** Film this shot by hand in Meta Muse or Gemini: copy, paste there, then add the clip here. */
function PasteOut({ p, message, seriesId, busy, onClip, onError }: { p: ShotPrompt; message: string; seriesId: string; busy: boolean; onClip: (tool: string, f: File) => void; onError: (m: string) => void }) {
  const [site, setSite] = useState<"meta" | "gemini" | "">("");
  const send = (to: "meta" | "gemini") => {
    copyText(message);
    setSite(to);
    api.openSite(to).catch((e: Error) => onError(e.message));
  };
  return (
    <div className="paste">
      <button className="ghost small" onClick={() => send("meta")}>Copy and open Muse</button>
      <button className="ghost small" onClick={() => send("gemini")}>Copy and open Gemini</button>
      {p.references.length > 0 && <button className="linkish" onClick={() => api.openRefs(seriesId).catch((e: Error) => onError(e.message))}>Show reference images</button>}
      <label className={`ghost small button${busy ? " off" : ""}`}>
        Add the finished clip
        <input type="file" accept="video/mp4,video/quicktime,video/webm" hidden disabled={busy} onChange={(e) => { const f = e.target.files?.[0]; if (f) onClip(site, f); e.target.value = ""; }} />
      </label>
      {site && <span className="muted">Prompt copied. Paste it in {site === "meta" ? "Muse" : "Gemini"}, download the video, then add it here.</span>}
    </div>
  );
}

function LogList({ id, n, rows, prompts, busy, onJudge, onAgain }: { id: string; n: number; rows: PromptLogRow[]; prompts: ShotPrompt[]; busy: boolean; onJudge: (r: PromptLogRow, result: string, accepted: boolean) => void; onAgain: (shot: string) => void }) {
  // Keep every version of a shot together, in the order the shots first appear in the log.
  const all = rows.filter((r) => r.shot.toUpperCase() !== "DISCLOSURE");
  const first = (shot: string) => all.findIndex((r) => r.shot === shot);
  const work = [...all].sort((x, y) => first(x.shot) - first(y.shot) || Number(x.version) - Number(y.version));
  const disc = rows.find((r) => r.shot.toUpperCase() === "DISCLOSURE");
  if (!work.length) return <p className="empty">Nothing generated yet. Start with the characters and places, then the shots.</p>;
  return (
    <div className="log">
      {work.map((r) => (
        <LogRow key={`${r.shot}-${r.version}`} id={id} n={n} r={r} busy={busy} onJudge={onJudge} canAgain={!!prompts.find((p) => String(p.shot) === r.shot)?.pending_change && r === [...work].filter((x) => x.shot === r.shot).pop()} onAgain={onAgain} />
      ))}
      {disc && (
        <p className="callout">
          <b>AI label note.</b> {disc.prompt}
        </p>
      )}
    </div>
  );
}

function LogRow({ id, n, r, busy, onJudge, canAgain, onAgain }: { id: string; n: number; r: PromptLogRow; busy: boolean; onJudge: (r: PromptLogRow, result: string, accepted: boolean) => void; canAgain: boolean; onAgain: (shot: string) => void }) {
  const [result, setResult] = useState(r.result_vs_script);
  useEffect(() => setResult(r.result_vs_script), [r.result_vs_script]);
  const ok = r.accepted.toLowerCase() === "yes";
  const src = r.asset ? api.file(id, r.asset.startsWith("../../") ? r.asset.slice(6) : `episodes/${epDir(n)}/${r.asset}`) : "";
  return (
    <div className={`logrow${ok ? " accepted" : r.accepted ? " rejected" : ""}`}>
      <div className="thumb">{src && <Media src={src} label={`${r.shot} version ${r.version}`} />}</div>
      <div className="body">
        <div className="line">
          <b>{/^\d+$/.test(r.shot) ? `Shot ${r.shot}` : r.shot}</b>
          <span className="muted">v{r.version} · {r.tool}</span>
          {r.change_made && <span className="pill">Change: {r.change_made}</span>}
          <span className={`pill ${ok ? "ok" : r.accepted ? "bad" : ""}`}>{ok ? "ACCEPTED" : r.accepted ? "REJECTED" : "NOT CHECKED"}</span>
        </div>
        <details>
          <summary>Prompt</summary>
          <p className="mono">{r.prompt}</p>
        </details>
        <div className="judge">
          <input aria-label={`Result against the script, ${r.shot} version ${r.version}`} placeholder="Result against the script: what matches, what does not" value={result} onChange={(e) => setResult(e.target.value)} />
          <button className="ghost small" disabled={busy || !result.trim()} onClick={() => onJudge(r, result, true)}>Accept</button>
          <button className="ghost small" disabled={busy || !result.trim()} onClick={() => onJudge(r, result, false)}>Reject</button>
          {canAgain && <button className="primary small" disabled={busy} onClick={() => onAgain(r.shot)}>Generate next version</button>}
        </div>
      </div>
    </div>
  );
}

export function CostDialog({ est, onCancel, onConfirm }: { est: BatchEstimate; onCancel: () => void; onConfirm: () => void }) {
  return (
    <div className="overlay" role="dialog" aria-modal="true" aria-labelledby="cost-title">
      <div className="dialog">
        <h3 id="cost-title">{est.paid ? "This batch spends credits" : "This batch is free"}</h3>
        <p className="big">
          {est.jobs.length} job{est.jobs.length === 1 ? "" : "s"} · {est.paid ? (est.unknown_cost ? "cost unknown" : `about ${est.total_credits} credits`) : est.jobs.some((j) => j.provider === "codex-image") ? "no credits (uses your Codex plan)" : "0 credits (practice pictures and clips)"}
        </p>
        <p className="muted">Cap per run: {est.cap_jobs} jobs{est.paid ? `, ${est.cap_credits} credits` : ""}. Change it in Settings.</p>
        <ul className="jobs">
          {est.jobs.map((j) => (
            <li key={`${j.kind}-${j.target}`}>
              <span>{j.note}</span>
              <span className="muted">{writerName(j.provider)}{j.credits !== null && est.paid ? ` · ${j.credits} credits` : ""}</span>
            </li>
          ))}
        </ul>
        {!est.allowed && <p className="err" role="alert">{est.blocked_reason}</p>}
        <div className="actions end">
          <button className="ghost" onClick={onCancel}>Cancel</button>
          <button className="primary" disabled={!est.allowed} onClick={onConfirm} autoFocus>
            {est.paid ? `Spend about ${est.total_credits} credits` : "Generate"}
          </button>
        </div>
      </div>
    </div>
  );
}
