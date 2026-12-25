// The hand-off from Pre-Production to Production: one card per shot, in shot order.
import { useEffect, useState } from "react";
import { Unit } from "../../shared/kinds";
import { onScreenText } from "../../shared/scenes";
import { toolInfo } from "../../shared/tools";
import type { Series } from "../../shared/types";
import { api, type EpisodeView } from "../api";
import { useTool } from "../tool";
import { CopyButton, Status, ToolPick, savedAs, useAction } from "../ui";
import { PromptCard, StillPart, cardState } from "./PromptCard";

export function PromptsView({ series, n, writerLabel, onChanged, onGo }: { series: Series; n: number; writerLabel: string; onChanged: () => void; onGo: (tab: "characters" | "locations" | "film" | "shots") => void }) {
  const id = series.id;
  const [v, setV] = useState<EpisodeView | null>(null);
  const [toolId, setTool] = useTool();
  const tool = toolInfo(toolId);
  const a = useAction();
  useEffect(() => {
    // Quietly: a refresh must not wipe the last message.
    api.episode(id, n).then(setV).catch((e: Error) => a.setError(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, n, series]);
  if (!v) return <div className="view"><Status a={a} /></div>;
  const ep = v.episode;
  const films = v.films;
  const written = films.filter((f) => f.prompt).length;
  const rowsOf = (shot: number) => ep.log.filter((r) => r.shot === String(shot));
  const count = (text: string) => films.filter((f) => cardState(f, rowsOf(f.shot.shot)).text === text).length;
  const act = (label: string, fn: () => Promise<EpisodeView>, done: (x: EpisodeView) => string) => a.run(label, async () => { const x = await fn(); setV(x); onChanged(); return done(x); });
  const zip = () => a.run("Making the ZIP", async () => { const r = toolId === "chatgpt" ? await api.everythingZip(id) : await api.toolZip(id, [n], toolId); return `${savedAs(r.file)}${r.notes.length ? ` ${r.notes.join(" ")}` : ""}`; });

  return (
    <div className="view">
      <header className="view-head">
        <div>
          <h2>Prompts: {Unit(series).toLowerCase()} {n}{ep.arc?.title ? `, ${ep.arc.title}` : ""}</h2>
          <p className="muted">
            One card per shot. {films.length > 0 && <b>{written} of {films.length} shots have a prompt{count("Picture missing") ? `, ${count("Picture missing")} still need a picture` : ""}{count("Clip added") ? `, ${count("Clip added")} have a clip` : ""}.</b>}
          </p>
        </div>
        <div className="actions">
          <CopyButton text={v.prompts_text} label="Copy all prompts" disabled={!written} />
          <button className="primary" disabled={!!a.busy || !written} onClick={zip}>Download everything for {tool.short}</button>
        </div>
      </header>
      <section className="toolbar">
        <span>Film in</span>
        <ToolPick value={toolId} onChange={setTool} />
        <span className="muted">{tool.how}</span>
        <span className="spacer" />
        <button className="ghost small" onClick={() => a.run("", async () => void (await api.openSite(toolId)))}>Open {tool.short}</button>
      </section>
      <Status a={a} />
      {!ep.shots.length && <div className="empty card"><span>This {Unit(series).toLowerCase()} has no shot list yet. <button className="linkish" onClick={() => onGo("shots")}>Write it under Shots</button></span></div>}
      {ep.shots.length > 0 && !written && <p className="empty card">No prompts yet. Press Build the prompts below: they are written from the shot list, the character set and the location set.</p>}
      {ep.shots.map((s) => {
        const f = films.find((x) => x.shot.shot === s.shot);
        if (!f) {
          const words = onScreenText(ep.script, s);
          const still = v.stills.find((x) => x.shot.shot === s.shot);
          const panel = ep.storyboard.find((p) => p.shot === s.shot);
          return (
            <article key={s.shot} className="shotcard quiet" id={`shot-${s.shot}`}>
              <header>
                <h3>Shot {s.shot}</h3>
                <span className="secs">{s.end_sec - s.start_sec} seconds</span>
                <span><b>No video prompt: make this in LahLah Video.</b> {s.coverage === "imply" ? "Suggest it with a sound or a reaction. " : ""}{s.subject}: {s.action}.{words ? ` Words on screen: ${words}` : ""}</span>
              </header>
              {still && (
                <StillPart
                  still={still} series={series} frame={panel?.image ?? ""} busy={!!a.busy} canAdd={!!panel} onGo={onGo}
                  onFrame={(file) => act(`Adding the picture to shot ${s.shot}`, () => api.addFrame(id, n, s.shot, file), () => `Picture added to shot ${s.shot}. The edit uses it.`)}
                />
              )}
            </article>
          );
        }
        return (
          <PromptCard
            key={s.shot} f={f} series={series} rows={rowsOf(s.shot)} frame={ep.storyboard.find((p) => p.shot === s.shot)?.image ?? ""} busy={!!a.busy} onGo={onGo}
            onClip={(file) => act(`Adding the clip to shot ${s.shot}`, () => api.addClip(id, n, s.shot, toolId, file), () => `Clip added to shot ${s.shot}. Check it under Film the shots.`)}
            onRefine={(part, value) => act("Saving the change", () => api.post(id, n, "prompts/refine", { shot: s.shot, part, value }), () => `Shot ${s.shot}: one change saved. Copy the new prompt and make the next version.`)}
          />
        );
      })}
      {ep.shots.length > 0 && (
        <div className="actions">
          <button className={written ? "ghost" : "primary"} disabled={!!a.busy} onClick={() => act("Building the prompts", () => api.post(id, n, "prompts/build"), (x) => (x.kept?.length ? `Prompts built. Shot ${x.kept.join(", ")} already has a clip, so its prompt was kept.` : "Prompts built from the shot list."))}>
            {written ? "Rebuild from the shot list" : "Build the prompts"}
          </button>
          <button className="ghost" disabled={!!a.busy || series.providers.writing === "mock"} onClick={() => act(`Sharpening the prompts with ${writerLabel}`, () => api.post(id, n, "prompts/polish"), (x) => `Prompts sharpened by ${x.by}.`)}>Sharpen with {writerLabel}</button>
        </div>
      )}
    </div>
  );
}
