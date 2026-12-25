// The storyboard: one panel per shot, grouped by scene, written by the chosen writer and drawn by the image tool.
import { useEffect, useState } from "react";
import { FRAMING_WORDS, HOW_WORDS } from "../../shared/plain";
import { Unit } from "../../shared/kinds";
import { isCard, onScreenText, scenesOf, spokenIn } from "../../shared/scenes";
import type { Series } from "../../shared/types";
import { epDir } from "../../shared/types";
import { api, type EpisodeView } from "../api";
import { useBatch } from "../generate";
import { AddPicture, Status, useAction } from "../ui";

export function StoryboardView({ series, n, writerLabel, onChanged }: { series: Series; n: number; writerLabel: string; onChanged: () => void }) {
  const id = series.id;
  const [v, setV] = useState<EpisodeView | null>(null);
  const a = useAction();
  const load = async () => setV(await api.episode(id, n));
  const batch = useBatch(id, n, async () => (await load(), onChanged()));
  useEffect(() => {
    a.run("Opening the storyboard", load);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, n]);
  if (!v) return <div className="view"><Status a={a} /></div>;
  const ep = v.episode;
  const busy = !!a.busy || !!batch.a.busy;
  const image = (shot: number) => {
    const panel = ep.storyboard.find((p) => p.shot === shot);
    if (panel?.image) return api.file(id, panel.image);
    // No drawing yet: show the accepted (or latest) generated version of the shot, if it is a still.
    const made = ep.log.filter((r) => r.shot === String(shot) && /\.(png|jpe?g|webp)$/i.test(r.asset));
    const best = made.find((r) => r.accepted.toLowerCase() === "yes") ?? made[made.length - 1];
    return best ? api.file(id, `episodes/${epDir(n)}/${best.asset}`) : "";
  };
  return (
    <div className="view">
      <div className="view-head">
        <div>
          <h2>Storyboard: {Unit(series).toLowerCase()} {n}{ep.arc?.title ? `, ${ep.arc.title}` : ""}</h2>
          <p className="muted">One panel per shot. Write the panels first, then draw the frames.</p>
        </div>
        <div className="actions">
          <button className="ghost" disabled={busy || !ep.shots.length} onClick={() => a.run(`Storyboarding with ${writerLabel}`, async () => { const x = await api.post(id, n, "storyboard/generate"); setV(x); return `Storyboard written by ${x.by}.`; })}>
            {ep.storyboard.length ? "Rewrite" : "Generate"} storyboard with {writerLabel}
          </button>
          <button className="primary" disabled={busy || !ep.storyboard.length} onClick={() => batch.ask("board")}>Draw the frames</button>
        </div>
      </div>
      <Status a={a} />
      <Status a={batch.a} />
      {!ep.shots.length && <p className="empty card">No shot list yet. Write it under Shots, or use “Draft the whole {Unit(series).toLowerCase()}”.</p>}
      {scenesOf(ep.shots, series.locations).map((sc) => (
        <section key={sc.scene}>
          <div className="scene-head">
            <h3>Scene {sc.scene}: {sc.location?.name}</h3>
            <span className="muted">{sc.start_sec} to {sc.end_sec} s · {sc.location?.lighting}</span>
          </div>
          <ol className="board">
            {sc.shots.map((s) => {
              const panel = ep.storyboard.find((p) => p.shot === s.shot);
              const src = image(s.shot);
              const words = onScreenText(ep.script, s);
              return (
                <li key={s.shot} className="panel-card">
                  <div className="frame">
                    {src ? <img src={src} alt={`Shot ${s.shot} frame`} /> : <span className="no-frame"><b>{words || FRAMING_WORDS[s.framing] || s.framing}</b>{words ? "Typed in the editor" : s.subject}</span>}
                    <span className="badge">{s.shot}</span>
                    <span className="dur">{s.start_sec}–{s.end_sec}s</span>
                  </div>
                  <p><b>{FRAMING_WORDS[s.framing] ?? s.framing}</b> {panel?.composition ?? `${s.subject}: ${s.action}`}</p>
                  {spokenIn(ep.script, s).map((l) => <p key={l.time_sec} className="said"><b>{l.speaker}</b> {l.text}</p>)}
                  {src && words && <p className="muted">On screen: {words}</p>}
                  {panel && <p className="muted">{panel.camera} · {panel.mood}</p>}
                  <p className="muted">{HOW_WORDS[s.coverage] ?? s.coverage} · {s.sound}</p>
                  {panel && !isCard(s) && (
                    <div className="own">
                      <button className="linkish" disabled={busy} onClick={() => batch.ask("board", [`board-${s.shot}`])}>{panel.image ? "Draw again" : "Draw this frame"}</button>
                      <AddPicture small busy={busy} onPick={(f) => a.run(`Adding the picture to shot ${s.shot}`, async () => { setV(await api.addFrame(id, n, s.shot, f)); onChanged(); return `Picture added to shot ${s.shot}.`; })} />
                    </div>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      ))}
      {batch.dialog}
    </div>
  );
}
