// OpenAI Codex CLI, headless: `codex exec`. Uses the learner's own Codex sign-in; LahLah Drama holds no key.
//
// Flags checked against `codex exec --help` (codex-cli 0.169.0, 20 Nov 2026):
//   --skip-git-repo-check, --ephemeral, -s/--sandbox read-only, --color never,
//   -o/--output-last-message <FILE>, -m/--model, and "-" to read the prompt from stdin.
// Verified 24 Dec 2026 on one live step: a beat sheet written through the app that passed its checks.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { run, toolVersion } from "../../run";
import type { WritingProvider } from "../types";

export const codexCli: WritingProvider = {
  id: "codex",
  label: "OpenAI Codex CLI (codex exec)",
  paid: true,
  status: "verified",
  note: "Runs your installed Codex CLI headless in a read-only sandbox. Uses your own ChatGPT sign-in and plan.",
  available: async () => (await toolVersion("codex")) !== null,
  async write({ system, prompt }) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lahlah-drama-"));
    const out = path.join(dir, "last-message.txt");
    try {
      const args = ["exec", "--skip-git-repo-check", "--ephemeral", "--sandbox", "read-only", "--color", "never", "-o", out];
      if (process.env.LAHLAH_CODEX_MODEL) args.push("-m", process.env.LAHLAH_CODEX_MODEL);
      args.push("-");
      const r = await run("codex", args, { input: `${system}\n\n${prompt}`, cwd: dir, timeoutMs: 600_000 });
      if (r.missing) throw new Error("Codex CLI is not installed. Install it, or pick another writer in Settings.");
      if (r.code !== 0) throw new Error(`Codex stopped with an error: ${(r.stderr || r.stdout).trim().slice(-400)}`);
      const text = fs.existsSync(out) ? fs.readFileSync(out, "utf8") : "";
      if (!text.trim()) throw new Error("Codex finished without a reply.");
      return text;
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  },
};
