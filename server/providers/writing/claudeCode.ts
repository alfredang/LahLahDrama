// Claude Code, headless: `claude -p`. Uses the learner's own Claude sign-in or key; Lahlah Drama holds no key.
//
// Flags checked against `claude --help` (Claude Code 2.1.329, 20 Nov 2026):
//   -p/--print, --output-format json, --system-prompt, --tools "" (no built-in tools),
//   --strict-mcp-config (no MCP servers), --no-session-persistence, --model.
// UNVERIFIED: no live call was made while building this adapter (it would spend usage). The JSON
// result shape read below ({ result, is_error }) is the documented `--output-format json` shape.
import { run, toolVersion } from "../../run";
import type { WritingProvider } from "../types";

export const claudeCode: WritingProvider = {
  id: "claude-code",
  label: "Claude Code (claude -p)",
  paid: true,
  status: "unverified",
  note: "Runs your installed Claude Code headless with no tools. Flags checked against claude --help; no live call was made during the build.",
  available: async () => (await toolVersion("claude")) !== null,
  async write({ system, prompt }) {
    const args = ["-p", "--output-format", "json", "--tools", "", "--strict-mcp-config", "--no-session-persistence", "--system-prompt", system];
    if (process.env.LAHLAH_CLAUDE_MODEL) args.push("--model", process.env.LAHLAH_CLAUDE_MODEL);
    const r = await run("claude", args, { input: prompt, timeoutMs: 300_000 }); // the prompt goes in on stdin
    if (r.missing) throw new Error("Claude Code is not installed. Install it, or pick another writer in Settings.");
    if (r.code !== 0) throw new Error(`Claude Code stopped with an error: ${(r.stderr || r.stdout).trim().slice(0, 400)}`);
    try {
      const j = JSON.parse(r.stdout) as { result?: string; is_error?: boolean };
      if (j.is_error) throw new Error(`Claude Code reported an error: ${String(j.result).slice(0, 400)}`);
      if (typeof j.result === "string") return j.result;
    } catch (e) {
      if (e instanceof Error && e.message.startsWith("Claude Code reported")) throw e;
    }
    return r.stdout; // plain text fallback
  },
};
