// Pictures behind a confirmation: ask what a batch would do, show it, then run it.
import { useState } from "react";
import type { BatchEstimate } from "../shared/types";
import { api, type EpisodeView } from "./api";
import { useAction } from "./ui";
import { CostDialog } from "./views/EpisodeView";

export function useBatch(id: string, n: number, after: () => Promise<void> | void) {
  const [est, setEst] = useState<{ e: BatchEstimate; scope: string; only?: string[] } | null>(null);
  const a = useAction();
  const ask = (scope: string, only?: string[], note = "") => a.run("Checking the batch", async () => (setEst({ e: await api.estimate(id, n, scope, only), scope, only }), note));
  const confirm = async () => {
    const cur = est!;
    setEst(null);
    let next = "";
    await a.run(`Drawing ${cur.e.jobs.length} picture${cur.e.jobs.length === 1 ? "" : "s"}, about a minute each with Codex`, async () => {
      const x: EpisodeView = await api.post(id, n, "generate", { scope: cur.scope, only: cur.only, token: cur.e.token });
      await after();
      const bad = (x.results ?? []).filter((r) => !r.ok);
      if (cur.scope === "sets" && cur.e.later && !bad.length) next = `${(x.results ?? []).length} made.`;
      return bad.length ? `${(x.results ?? []).length - bad.length} made, ${bad.length} failed: ${bad[0].error}` : `${(x.results ?? []).length} made.`;
    });
    // More to draw: show the next batch and its cost, and wait for a yes again. A failure stops here.
    if (next) await ask(cur.scope, cur.only, next);
  };
  const dialog = est && <CostDialog est={est.e} onCancel={() => setEst(null)} onConfirm={confirm} />;
  return { a, ask, dialog };
}
