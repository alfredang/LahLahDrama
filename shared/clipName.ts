// The file name of a finished clip says which shot it is, so clips made elsewhere find their way back.
import { pad2 } from "./types";

export const clipName = (n: number, shot: number) => `ep${pad2(n)}-shot-${pad2(shot)}`;
/** "ep01-shot-02 (1).mp4" -> episode 1, shot 2. The reverse of clipName, forgiving about what a browser adds. */
export function readClipName(file: string): { episode: number; shot: number } | null {
  const m = /ep\s*0*(\d{1,3})[^a-z0-9]*(?:shot|sh)[^a-z0-9]*0*(\d{1,3})(?!\d)/i.exec(file);
  return m ? { episode: Number(m[1]), shot: Number(m[2]) } : null;
}
