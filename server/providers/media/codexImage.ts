// Real images through the Codex CLI's built-in image tool, on the user's own Codex sign-in.
// Verified on 24 Dec 2026 (codex-cli 0.174.0): a 9:16 PNG in about a minute.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { shapeOf } from "../../../shared/frame";
import { run, toolVersion } from "../../run";
import type { MediaJob, MediaProvider, MediaResult } from "../types";

export const codexImage: MediaProvider = {
  id: "codex-image",
  label: "Codex image (your Codex sign-in)",
  kinds: ["image"],
  paid: false, // no credits: it counts against the ChatGPT plan, like the Codex writer
  status: "verified",
  note: "Asks your installed Codex CLI to draw each picture. About a minute per image; it uses your plan's limits.",
  available: async () => (await toolVersion("codex")) !== null,
  estimate: async () => 0,
  async generate(job: MediaJob): Promise<MediaResult> {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "lahlah-image-"));
    try {
      const refs = job.references
        .filter((r) => /\.(png|jpe?g|webp)$/i.test(r) && fs.existsSync(r))
        .map((r, i) => {
          const copy = path.join(dir, `reference-${i + 1}${path.extname(r)}`);
          fs.copyFileSync(r, copy);
          return copy;
        });
      // -i takes several values, so each one is followed by another flag before the "-" for stdin.
      const args = ["exec", ...refs.flatMap((r) => ["-i", r]), "--skip-git-repo-check", "--ephemeral", "--sandbox", "workspace-write", "--color", "never", "-"];
      const prompt = `Use your image generation tool to create exactly ONE ${shapeOf(job.aspect).words} image. Then copy the generated PNG into the current directory as out.png. Reply with only: done.\n\nThe image: ${job.prompt}`;
      const r = await run("codex", args, { input: prompt, cwd: dir, timeoutMs: 600_000 });
      if (r.missing) throw new Error("Codex CLI is not installed.");
      const made = path.join(dir, "out.png");
      if (!fs.existsSync(made)) throw new Error(`Codex did not return a picture. ${(r.stderr || r.stdout).trim().slice(-300)}`);
      const file = `${job.outBase}.png`;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.copyFileSync(made, file);
      return { file, tool: "Codex image", note: "" };
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  },
};
