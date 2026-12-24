// Pictures behind a confirmation: ask what a batch would do, show it, then run it.
import { useState } from "react";
import type { BatchEstimate } from "../shared/types";
import { api, type EpisodeView } from "./api";
import { useAction } from "./ui";
import { CostDialog } from "./views/EpisodeView";

export function useBatch(id: string, n: number, after: () => Promise<void> | void) {
  const [est, setEst] = useState<{ e: BatchEstimate; scope: string; only?: string[] } | null>(null);
  const a = useAction();
  const ask = (scope: string, only?: string[]) => a.run("Checking the batch", async () => setEst({ e: await api.estimate(id, n, scope, only), scope, only }));
  const confirm = () => {
    const cur = est!;
    setEst(null);
    a.run(`Drawing ${cur.e.jobs.length} picture${cur.e.jobs.length === 1 ? "" : "s"}, about a minute each with Codex`, async () => {
      const x: EpisodeView = await api.post(id, n, "generate", { scope: cur.scope, only: cur.only, token: cur.e.token });
      await after();
      const bad = (x.results ?? []).filter((r) => !r.ok);
      return bad.length ? `${(x.results ?? []).length - bad.length} made, ${bad.length} failed: ${bad[0].error}` : `${(x.results ?? []).length} made.`;
    });
  };
  const dialog = est && <CostDialog est={est.e} onCancel={() => setEst(null)} onConfirm={confirm} />;
  return { a, ask, dialog };
}
