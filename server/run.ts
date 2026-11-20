// Start a command without a shell, so nothing in a prompt can be read as shell syntax.
import { spawn } from "node:child_process";
import { childEnv, redact } from "./env";

export interface RunResult {
  code: number | null;
  stdout: string;
  stderr: string;
  missing: boolean; // the program is not installed
}

export function run(cmd: string, args: string[], opts: { input?: string; cwd?: string; timeoutMs?: number; env?: Record<string, string> } = {}): Promise<RunResult> {
  return new Promise((resolve) => {
    let stdout = "";
    let stderr = "";
    let done = false;
    const finish = (r: RunResult) => {
      if (!done) {
        done = true;
        resolve(r);
      }
    };
    // Windows installs CLIs as .cmd shims, which need the shell; arguments there are passed as-is, so
    // prompts always go in on stdin (never as an argument) for the writing agents.
    const win = process.platform === "win32";
    // cmd.exe: wrap each argument in double quotes and neutralise quotes and percent signs inside it.
    const q = (v: string) => `"${v.replace(/"/g, "'").replace(/%/g, "%%").replace(/[\r\n]+/g, " ")}"`;
    const child = spawn(cmd, win ? args.map(q) : args, { cwd: opts.cwd, env: childEnv(opts.env), shell: win, windowsHide: true });
    const timer = setTimeout(() => {
      child.kill();
      finish({ code: null, stdout, stderr: stderr + "\nTimed out.", missing: false });
    }, opts.timeoutMs ?? 120_000);
    child.stdout.on("data", (d) => (stdout += d));
    child.stderr.on("data", (d) => (stderr += d));
    child.on("error", (e: NodeJS.ErrnoException) => {
      clearTimeout(timer);
      finish({ code: null, stdout, stderr: redact(String(e.message)), missing: e.code === "ENOENT" });
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      finish({ code, stdout, stderr: redact(stderr), missing: win && code === 1 && /not recognized/i.test(stderr) });
    });
    if (opts.input !== undefined) child.stdin.end(opts.input);
    else child.stdin.end();
  });
}

const versions = new Map<string, Promise<string | null>>();
/** "claude --version" and friends, asked once per run. null = not installed. */
export function toolVersion(cmd: string, args = ["--version"]): Promise<string | null> {
  if (!versions.has(cmd))
    versions.set(
      cmd,
      run(cmd, args, { timeoutMs: 15_000 }).then((r) => (r.missing || r.code !== 0 ? null : (r.stdout || r.stderr).trim().split("\n")[0] || "installed")),
    );
  return versions.get(cmd)!;
}
