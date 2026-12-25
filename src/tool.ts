// The place the learner films in: chosen once, remembered on the Prompts and Film the shots pages.
import { useState } from "react";
import { type FilmTool, toolInfo } from "../shared/tools";

export function useTool() {
  const [tool, set] = useState<FilmTool>(() => toolInfo(localStorage.getItem("filmTool")).id);
  const choose = (t: FilmTool) => {
    localStorage.setItem("filmTool", t);
    set(t);
  };
  return [tool, choose] as const;
}
