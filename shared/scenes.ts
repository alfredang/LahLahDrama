// Scenes are read from the shot list: a run of shots in the same place is one scene.
import { resolveLocation } from "./prompt";
import type { Location, Script, Shot } from "./types";

export interface Scene {
  scene: number;
  location: Location | undefined;
  start_sec: number;
  end_sec: number;
  shots: Shot[];
}
export function scenesOf(shots: Shot[], locations: Location[]): Scene[] {
  const out: Scene[] = [];
  for (const s of shots) {
    const last = out[out.length - 1];
    // A card on black has no place of its own: it belongs to the scene it closes.
    const location = last && !s.location.trim() ? last.location : resolveLocation(s, locations);
    if (last && last.location?.id === location?.id) {
      last.shots.push(s);
      last.end_sec = s.end_sec;
    } else out.push({ scene: out.length + 1, location, start_sec: s.start_sec, end_sec: s.end_sec, shots: [s] });
  }
  return out;
}

const within = (script: Script | null, s: Shot) => (script?.lines ?? []).filter((l) => l.time_sec >= s.start_sec && l.time_sec < s.end_sec);
export const spokenIn = (script: Script | null, s: Shot) => within(script, s).filter((l) => l.kind === "VO" || l.kind === "DIALOGUE");

/** The closing card: nothing to film or draw, only words on black. */
export const isCard = (s: Shot) => s.coverage === "editor" && /end card|title card/i.test(s.subject);
/** An end card that cuts in before a shot is over ("her eyes lift from the phone", then black). */
export function cardWithin(script: Script | null, s: Shot): { at: number; text: string } | undefined {
  const l = isCard(s) ? undefined : within(script, s).find((x) => x.kind === "END CARD");
  return l && { at: l.time_sec, text: l.text };
}
/** The words that stay up for the whole shot: the closing card, or the capitals after a colon ("the sale notice: SOLD IN 30 DAYS"). */
export function typedOver(script: Script | null, s: Shot): string {
  if (isCard(s)) return within(script, s).find((l) => l.kind === "END CARD")?.text ?? "";
  if (s.coverage !== "editor") return "";
  return /:\s*([A-Z0-9][A-Z0-9 .,'&·-]+)$/.exec(s.subject.trim())?.[1].trim() ?? "";
}
/** Everything the viewer reads during the shot, for the storyboard. */
export const onScreenText = (script: Script | null, s: Shot) => [typedOver(script, s), cardWithin(script, s)?.text].filter(Boolean).join(" / ");
