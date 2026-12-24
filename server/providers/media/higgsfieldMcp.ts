// Video through the Higgsfield MCP connector: Claude Code calls the connector's tools with the user's
// own Higgsfield sign-in. Quotes and reference uploads go through the Higgsfield CLI (same account),
// so the cost gate works exactly as it does for the CLI provider.
// VERIFIED on 24 Dec 2026 with four paid jobs at 480p, 9:16: shots of 4, 7, 8 and 10 seconds, 80 to 93 seconds each,
// 87 credits, as quoted. Two had script lines, and both were spoken word for word.
// Not tried: 720p and above, several shots in one run.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { run } from "../../run";
import type { MediaProvider, MediaResult } from "../types";
import { HF, SEEDANCE_MIN_SEC, higgsfieldArgs, mediaUrls } from "./higgsfield";

const URL_ = "https://mcp.higgsfield.ai/mcp";
const CONFIG = JSON.stringify({ mcpServers: { higgsfield: { type: "http", url: URL_ } } });

let seen: { at: number; ok: Promise<boolean> } | null = null;
/** Is the connector set up and signed in? Asked at most once a minute: the check goes over the network. */
export function mcpReady(fresh = false): Promise<boolean> {
  if (fresh || !seen || Date.now() - seen.at > 60_000)
    seen = { at: Date.now(), ok: run("claude", ["mcp", "get", "higgsfield"], { cwd: os.tmpdir(), timeoutMs: 20_000 }).then((r) => r.code === 0 && r.stdout.includes(URL_) && /status:.*connected/i.test(r.stdout)) };
  return seen.ok;
}

/** Opens the Higgsfield sign-in page in the browser and waits for the user to finish. */
export async function mcpLogin(): Promise<boolean> {
  const cwd = os.tmpdir();
  const known = await run("claude", ["mcp", "get", "higgsfield"], { cwd, timeoutMs: 20_000 });
  if (known.missing) throw new Error("Claude Code is not installed.");
  if (!known.stdout.includes(URL_)) await run("claude", ["mcp", "add", "--scope", "user", "--transport", "http", "higgsfield", URL_], { cwd });
  const r = await run("claude", ["mcp", "login", "higgsfield"], { cwd, timeoutMs: 300_000 });
  if (!(await mcpReady(true))) throw new Error(`Higgsfield is not signed in yet. ${(r.stderr || r.stdout).trim().slice(-200)} You can also run: claude mcp login higgsfield`);
  return true;
}

async function upload(file: string): Promise<string | null> {
  const r = await run("higgsfield", ["upload", "create", file, "--json"], { timeoutMs: 120_000 });
  if (r.code !== 0) return null;
  return /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i.exec(r.stdout)?.[0] ?? null;
}

export const higgsfieldMcp: MediaProvider = {
  id: "higgsfield-mcp",
  label: "Higgsfield MCP through Claude Code (Seedance 2.5)",
  kinds: ["video"],
  paid: true,
  status: "verified",
  note: "Claude Code calls the Higgsfield connector with your Higgsfield sign-in. Quoted with the Higgsfield CLI first. Tested with four shots of 4 to 10 seconds at 480p.",
  available: () => mcpReady(),
  async estimate(job) {
    const r = await run("higgsfield", [...higgsfieldArgs(job, "cost"), "--json"], { timeoutMs: 60_000 });
    try {
      const c = (JSON.parse(r.stdout) as { credits?: number }).credits;
      return r.code === 0 && typeof c === "number" ? c : null;
    } catch {
      return null;
    }
  },
  async generate(job): Promise<MediaResult> {
    const files = job.references.filter((r) => /\.(png|jpe?g|webp)$/i.test(r) && fs.existsSync(r));
    const ids = (await Promise.all(files.map(upload))).filter((x): x is string => !!x);
    const seconds = Math.max(SEEDANCE_MIN_SEC, Math.round(job.seconds));
    const prompt = [
      "Create exactly ONE video with the higgsfield tools, then wait until it is finished.",
      `Model: ${HF.video()}. Aspect ratio: ${job.aspect || "9:16"}. Duration: ${seconds} seconds. Resolution: ${HF.resolution()}. Count: 1.`,
      ids.length ? `Mode: omni_reference. Image references (uploaded media ids): ${ids.join(", ")}.` : "Mode: t2v, no references.",
      "Use the prompt below word for word. Do not change the settings. Never submit a second job, even if the first one fails: report the failure instead.",
      'Reply with JSON only: {"url":"<direct link to the finished video file>"} or {"error":"<what went wrong>"}.',
      "",
      `PROMPT: ${job.prompt}`,
    ].join("\n");
    const args = ["-p", "--output-format", "json", "--tools", "", "--mcp-config", CONFIG, "--strict-mcp-config", "--setting-sources", "", "--allowedTools", "mcp__higgsfield", "--no-session-persistence"];
    const r = await run("claude", args, { input: prompt, cwd: os.tmpdir(), timeoutMs: 25 * 60_000 });
    let text = r.stdout;
    try {
      text = String((JSON.parse(r.stdout) as { result?: string }).result ?? r.stdout);
    } catch {
      /* plain text */
    }
    const url = mediaUrls(text.split(/["'\s<>()]+/))[0];
    if (!url) throw new Error(`Higgsfield returned no video. ${(text || r.stderr).trim().slice(0, 300)} Check higgsfield.ai before you try again: the job may have been charged.`);
    const res = await fetch(url);
    if (!res.ok) throw new Error(`The video is ready but could not be downloaded (${res.status}): ${url}`);
    const file = `${job.outBase}.${/\.(mp4|mov|webm)(\?|$)/i.exec(url)?.[1]?.toLowerCase() ?? "mp4"}`;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, Buffer.from(await res.arrayBuffer()));
    return { file, tool: `Higgsfield MCP video (${HF.video()})`, note: ids.length < job.references.length ? "some references were skipped" : "" };
  },
};
