// `npm run demo`: run the whole mock pipeline for one episode of the sample series, in the terminal.
// No key, no credits. Useful as a smoke test and as a worked example of the API.
import { loadDotEnv } from "./env";
import { exportPack } from "./exportPack";
import * as P from "./pipeline";
import { SAMPLE_ID, seedSample } from "./sample";
import * as W from "./workspace";

async function demo(n: number) {
  seedSample();
  const id = SAMPLE_ID;
  const series = W.loadSeries(id);
  if (Object.values(series.providers).some((p) => p !== "mock")) W.saveSeries({ ...series, providers: { writing: "mock", image: "mock", video: "mock", voice: "mock" } });
  const say = (step: string, detail: string) => console.log(`${step.padEnd(14)} ${detail}`);
  const ep0 = W.loadEpisode(id, n);
  if (!ep0.beats.length) say("beat sheet", (await P.generateBeats(id, n)).check.summary);
  if (!ep0.script) say("script", (await P.generateScript(id, n)).check.summary);
  if (!ep0.shots.length) say("shot list", (await P.generateShots(id, n)).check.summary);
  say("prompts", `${P.buildPrompts(id, n).prompts.length} five-part prompts`);
  for (const scope of ["refs", "shots", "voices"] as const) {
    const est = await P.estimate(id, n, scope);
    if (!est.jobs.length) continue;
    if (!est.allowed) throw new Error(est.blocked_reason);
    const r = await P.generate(id, n, scope, est.token);
    say(scope, `${r.results.filter((x) => x.ok).length} of ${r.results.length} made, ${est.total_credits} credits`);
  }
  for (const row of W.loadEpisode(id, n).log) if (row.shot !== "DISCLOSURE" && !row.accepted) P.judge(id, n, row.shot, row.version, "placeholder: matches the shot list row", true);
  P.buildEdl(id, n);
  const pack = await exportPack(id, n);
  say("export pack", `${pack.files.length} files in ${pack.dir}`);
  for (const c of P.episodeChecks(id, n)) say(c.name, c.summary + (c.ok ? "" : ": " + c.checks.filter((k) => !k.ok && k.level !== "advice").map((k) => k.rule).join("; ")));
}

loadDotEnv();
const [cmd, arg] = process.argv.slice(2);
if (cmd === "demo") demo(Number(arg) || 1).catch((e) => (console.error(e instanceof Error ? e.message : e), process.exit(1)));
else console.log("Usage: npm run demo [episode number]");
