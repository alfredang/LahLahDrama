// The storyboard: one 9:16 panel per shot, written by the chosen writer and drawn by the image tool.
import { useEffect, useState } from "react";
import type { Series } from "../../shared/types";
import { epDir } from "../../shared/types";
import { api, type EpisodeView } from "../api";
import { useBatch } from "../generate";
import { Status, useAction } from "../ui";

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
          <h2>Storyboard: episode {n}{ep.arc?.title ? `, ${ep.arc.title}` : ""}</h2>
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
      {!ep.shots.length && <p className="empty card">This episode has no shot list yet. Write it under Shots, or use “Draft the whole episode”.</p>}
      <ol className="board">
        {ep.shots.map((s) => {
          const panel = ep.storyboard.find((p) => p.shot === s.shot);
          const src = image(s.shot);
          return (
            <li key={s.shot} className="panel-card">
              <div className="frame">
                {src ? <img src={src} alt={`Shot ${s.shot} frame`} /> : <span className="no-frame"><b>{s.framing}</b>{s.subject}</span>}
                <span className="badge">{s.shot}</span>
                <span className="dur">{s.start_sec}–{s.end_sec}s</span>
              </div>
              <p><b>{s.framing}</b> {panel?.composition ?? `${s.subject}: ${s.action}`}</p>
              {panel && <p className="muted">{panel.camera} · {panel.mood}</p>}
              <p className="muted">{s.coverage} · {s.sound}</p>
              {panel && <button className="linkish" disabled={busy} onClick={() => batch.ask("board", [`board-${s.shot}`])}>{panel.image ? "Draw again" : "Draw this frame"}</button>}
            </li>
          );
        })}
      </ol>
      {batch.dialog}
    </div>
  );
}
