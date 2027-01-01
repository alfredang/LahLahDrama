// The check before filming. Every shot that will be filmed is looked at BEFORE a credit is spent:
// is the person's picture there, are their fixed words in the prompt, does the shot ask for too much,
// was the last try rejected. The idea follows DramaFlow (arXiv 2612.00084): keep the state of the
// production written down, and stop a risky shot before it is generated, not after.
// Everything here is worked out from the files by fixed rules. No model judges anything.
import { stateBefore } from "./continuity";
import { MIN_CLIP_SEC, isPicture, missingIdentity, resolveCharacter, resolveLocation } from "./prompt";
import { MAX_SHOT_SEC, TEXT_RE } from "./rules";
import { spokenIn } from "./scenes";
import type { Continuity, Episode, Series } from "./types";

export type GateVerdict = "go" | "fix" | "route";
export interface GateRisk {
  id: "identity" | "look" | "place" | "crowd" | "action" | "length" | "words" | "jump" | "text" | "memory";
  text: string; // what could go wrong, in plain words
  fix: string; // what to do about it
  route?: boolean; // true = make this shot another way, do not just fix the prompt
}
export interface GateShot {
  shot: number;
  verdict: GateVerdict;
  risks: GateRisk[];
}
export const GATE_WORDS: Record<GateVerdict, string> = { go: "Ready to film", fix: "Fix first", route: "Make another way" };

const words = (s: string) => s.trim().split(/\s+/).filter(Boolean).length;
const first = (name: string) => name.trim().split(/\s+/)[0]?.toLowerCase() ?? "";

/** `has` says whether a picture path is a real picture on disk. */
export function riskGate(series: Series, ep: Pick<Episode, "n" | "shots" | "prompts" | "script" | "log">, continuity: Continuity, has: (rel: string) => boolean = () => true): GateShot[] {
  const filmed = ep.shots.filter((s) => s.coverage === "generate");
  return filmed.map((s, i) => {
    const risks: GateRisk[] = [];
    const c = resolveCharacter(s, series.characters);
    const l = resolveLocation(s, series.locations);
    const p = ep.prompts.find((x) => x.shot === s.shot);
    const sec = s.end_sec - s.start_sec;
    const told = `${s.subject} ${s.action}`.toLowerCase();

    if (c && !(isPicture(c.reference_image) && has(c.reference_image))) risks.push({ id: "identity", text: `${c.name} has no picture yet, so the face will change from shot to shot.`, fix: "Add the picture in Character Set." });
    if (c && p) {
      const gone = missingIdentity(p.parts, c);
      if (gone.length) risks.push({ id: "identity", text: `The prompt lost ${c.name}'s fixed words: ${gone.join(", ")}.`, fix: "Build the prompts again." });
    }
    if (!p) risks.push({ id: "identity", text: "This shot has no prompt yet.", fix: "Build the prompts." });
    const look = c ? stateBefore(continuity, c.id, ep.n)?.look_change.trim() : "";
    if (c && look && p && !`${p.parts.subject} ${p.parts.action}`.toLowerCase().includes(look.toLowerCase().split(/[,.;]/)[0].trim())) risks.push({ id: "look", text: `${c.name}'s look changed earlier ("${look}"), and this prompt does not say so.`, fix: "Add the change to the prompt, or the clothes will jump back." });
    if (!l) risks.push({ id: "place", text: `"${s.location || "No place"}" is not in the Location Set, so the room will look different each time.`, fix: "Choose a place from the Location Set." });
    else if (!(isPicture(l.backplate) && has(l.backplate))) risks.push({ id: "place", text: `${l.name} has no picture yet.`, fix: "Add the picture in Location Set." });

    const others = series.characters.filter((x) => x.name && x.id !== c?.id && first(x.name).length > 2 && told.includes(first(x.name)));
    if (c && others.length) risks.push({ id: "crowd", text: `Two people share this shot (${c.name} and ${others.map((x) => x.name).join(", ")}). Video tools often swap their faces or clothes.`, fix: "Split it into one shot per person, or film it on a site that takes a picture for each person.", route: true });
    if (/\b(then|and then|before|after which|while)\b/.test(s.action.toLowerCase()) || s.action.split(/[;.]/).filter((x) => x.trim()).length > 1) risks.push({ id: "action", text: "This shot asks for more than one action. The tool usually does only the first, or rushes both.", fix: "Split it into two shots.", route: true });
    if (sec > MAX_SHOT_SEC) risks.push({ id: "length", text: `${sec} seconds is longer than one clip can hold (${MAX_SHOT_SEC}).`, fix: "Shorten it, or split it into two shots." });
    const spoken = spokenIn(ep.script, s).reduce((t, line) => t + words(line.text), 0);
    if (spoken > Math.max(MIN_CLIP_SEC, sec) * 3) risks.push({ id: "words", text: `${spoken} spoken words will not fit in ${sec} seconds.`, fix: "Cut the line, or give the shot more seconds." });
    const before = filmed[i - 1];
    if (before && c && resolveCharacter(before, series.characters)?.id === c.id && before.framing === s.framing && before.end_sec === s.start_sec) risks.push({ id: "jump", text: `The shot before shows ${c.name} at the same size, so the cut will look like a jump.`, fix: "Change how close this shot is, or put another shot between them." });
    if (TEXT_RE.test(told)) risks.push({ id: "text", text: "Video tools cannot spell. Words on screen come out wrong.", fix: "Make this shot in the editor.", route: true });

    const tries = ep.log.filter((r) => r.shot === String(s.shot));
    const lastTry = tries[tries.length - 1];
    if (lastTry && lastTry.accepted === "no") risks.push({ id: "memory", text: `The last clip was turned down${lastTry.result_vs_script ? `: ${lastTry.result_vs_script}` : "."}`, fix: lastTry.change_made ? `You planned this change: ${lastTry.change_made}` : "Change one thing in the prompt before you film it again." });

    return { shot: s.shot, verdict: risks.some((r) => r.route) ? "route" : risks.length ? "fix" : "go", risks };
  });
}

export const gateCount = (g: GateShot[]) => ({ go: g.filter((x) => x.verdict === "go").length, fix: g.filter((x) => x.verdict === "fix").length, route: g.filter((x) => x.verdict === "route").length });

/** What was learned from clips that were turned down, newest first: the production's memory of failures. */
export function failureMemory(eps: Pick<Episode, "n" | "log">[]): { episode: number; shot: string; what: string; change: string }[] {
  return eps.flatMap((e) => e.log.filter((r) => /^\d+$/.test(r.shot) && r.accepted === "no" && r.result_vs_script.trim()).map((r) => ({ episode: e.n, shot: r.shot, what: r.result_vs_script.trim(), change: r.change_made.trim() }))).reverse();
}
