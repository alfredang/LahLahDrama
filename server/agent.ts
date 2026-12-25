// The AI assistant: runs the user's own Claude Code or Codex inside one series folder and streams
// what it says back as JSON lines: {type: "session" | "text" | "tool" | "error" | "done", ...}.
// Claude gets file tools only (no shell, no MCP, no user settings). Codex is held by its
// workspace-write sandbox. The text files are copied first, so the last request can be undone.
import { spawn } from "node:child_process";
import fs from "node:fs";
import type { ServerResponse } from "node:http";
import path from "node:path";
import { childEnv, redact } from "./env";
import * as W from "./workspace";

const SYSTEM = [
  "You are the writing room assistant inside LahLah Drama, a desktop app for vertical micro drama series. The user sees the series beside this chat and it reloads after you finish.",
  "Your working folder is the series. series.json is the bible (logline, characters with identity words, reference_set, locations with their own reference_set, style). season.json is one row per episode. continuity.json is the story so far.",
  "Each episodes/epNN/ holds beat-sheet.csv, script.txt, shot-list.csv, storyboard.json (shot, composition, camera, mood, image) and prompts.json (five-part prompts).",
  "Edit those files directly and keep their exact format: same CSV headers, same JSON keys, same script line format. Never touch prompt-log.csv, assets, export or refs.",
  "Rules: identity words are never reworded; one character and one action per shot, 10 seconds at most; readable text is coverage=editor; stakes never fall. Every person, shop and brand is fictional.",
  "Reply in two or three short plain sentences saying what changed.",
].join(" ");

const HISTORY = ".history";
const TEXT = /\.(json|csv|txt)$/i;

function textFiles(dir: string, base = dir): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    if (e.name.startsWith(".") || e.name === "autopilot.json" || ["refs", "assets", "export"].includes(e.name)) return [];
    const full = path.join(dir, e.name);
    return e.isDirectory() ? textFiles(full, base) : TEXT.test(e.name) ? [path.relative(base, full)] : [];
  });
}
function snapshot(dir: string) {
  const to = path.join(dir, HISTORY);
  fs.rmSync(to, { recursive: true, force: true });
  for (const f of textFiles(dir)) {
    fs.mkdirSync(path.dirname(path.join(to, f)), { recursive: true });
    fs.copyFileSync(path.join(dir, f), path.join(to, f));
  }
}
/** Put the series back the way it was before the last request. Returns the number of files restored. */
export function agentUndo(id: string): number {
  const dir = W.seriesDir(id);
  const from = path.join(dir, HISTORY);
  if (!fs.existsSync(from)) throw new Error("There is nothing to undo.");
  const saved = textFiles(from);
  for (const f of textFiles(dir)) if (!saved.includes(f)) fs.rmSync(path.join(dir, f));
  for (const f of saved) fs.copyFileSync(path.join(from, f), path.join(dir, f));
  fs.rmSync(from, { recursive: true, force: true });
  return saved.length;
}

type Out = { type: "session"; id: string } | { type: "text" | "tool" | "error"; text: string };

interface Json {
  type?: string;
  subtype?: string;
  session_id?: string;
  thread_id?: string;
  is_error?: boolean;
  result?: string;
  message?: { content?: { type: string; text?: string; name?: string; input?: { file_path?: string; pattern?: string } }[] } | string;
  item?: { type?: string; text?: string; command?: string; changes?: { path?: string }[] };
  error?: { message?: string };
}

/** One line of either program's JSON output -> chat events. */
export function readAgentLine(agent: "claude" | "codex", line: string, cwd: string): Out[] {
  let j: Json;
  try {
    j = JSON.parse(line) as Json;
  } catch {
    return [];
  }
  const short = (p = "") => (p.startsWith(cwd) ? p.slice(cwd.length + 1) : path.basename(p));
  if (agent === "claude") {
    if (j.type === "system" && j.subtype === "init" && j.session_id) return [{ type: "session", id: j.session_id }];
    if (j.type === "assistant" && typeof j.message === "object")
      return (j.message.content ?? []).flatMap((c): Out[] =>
        c.type === "text" && c.text?.trim() ? [{ type: "text", text: c.text }] : c.type === "tool_use" ? [{ type: "tool", text: `${c.name} ${short(c.input?.file_path ?? c.input?.pattern ?? "")}`.trim() }] : [],
      );
    if (j.type === "result" && j.is_error) return [{ type: "error", text: redact(String(j.result ?? "Claude Code stopped with an error.")) }];
    return [];
  }
  if (j.type === "thread.started" && j.thread_id) return [{ type: "session", id: j.thread_id }];
  if (j.type === "item.completed" && j.item) {
    if (j.item.type === "agent_message" && j.item.text) return [{ type: "text", text: j.item.text }];
    if (j.item.type === "file_change") return [{ type: "tool", text: `Edit ${(j.item.changes ?? []).map((c) => short(c.path)).join(", ")}` }];
    if (j.item.type === "command_execution") return [{ type: "tool", text: "Read and check files" }];
  }
  if (j.type === "turn.failed") return [{ type: "error", text: redact(j.error?.message ?? "Codex stopped with an error.") }];
  return [];
}

const running = new Set<string>();

export async function agentChat(id: string, q: Record<string, unknown>, res: ServerResponse) {
  const agent = q.agent === "codex" ? "codex" : "claude";
  const message = String(q.message ?? "").trim();
  if (!message) throw new Error("Type what you want changed.");
  const session = /^[A-Za-z0-9-]{8,64}$/.test(String(q.session ?? "")) ? String(q.session) : "";
  const episode = Number(q.episode) || 1;
  const cwd = fs.realpathSync(W.seriesDir(id));
  if (running.has(id)) throw new Error("The assistant is still working on this series.");
  running.add(id);
  snapshot(cwd);

  const args =
    agent === "claude"
      ? ["-p", "--output-format", "stream-json", "--verbose", "--permission-mode", "acceptEdits", "--tools", "Read,Edit,Write,Glob,Grep", "--strict-mcp-config", "--setting-sources", "", "--append-system-prompt", SYSTEM, ...(session ? ["--resume", session] : [])]
      : ["exec", ...(session ? ["resume", session] : []), "--json", "--skip-git-repo-check", "-c", 'sandbox_mode="workspace-write"', "-"];
  const input = `${agent === "codex" && !session ? `${SYSTEM}\n\n` : ""}(The user is looking at episode ${episode}.)\n${message}`;

  res.writeHead(200, { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" });
  const send = (o: Out | { type: "done" }) => res.write(JSON.stringify(o) + "\n");

  await new Promise<void>((resolve) => {
    const child = spawn(agent, args, { cwd, env: childEnv(), windowsHide: true, shell: process.platform === "win32" });
    let buffer = "";
    let stderr = "";
    let failed = false;
    const emit = (l: string) =>
      readAgentLine(agent, l, cwd).forEach((o) => {
        if (o.type === "error") failed = true;
        send(o);
      });
    child.stdout.on("data", (d) => {
      buffer += d;
      const lines = buffer.split("\n");
      buffer = lines.pop() ?? "";
      lines.forEach(emit);
    });
    child.stderr.on("data", (d) => (stderr = (stderr + d).slice(-2000)));
    const timer = setTimeout(() => child.kill(), 900_000);
    const beat = setInterval(() => res.write("\n"), 5000); // keeps a quiet connection open
    res.on("close", () => child.kill()); // Stop button, or the window closed
    const end = (note?: string) => {
      clearTimeout(timer);
      clearInterval(beat);
      if (note && !failed) send({ type: "error", text: redact(note) });
      resolve();
    };
    child.on("error", (e) => end(`${agent === "claude" ? "Claude Code" : "Codex"} could not start: ${e.message}`));
    child.on("close", (code) => {
      if (buffer) emit(buffer);
      end(code === 0 ? undefined : stderr.trim().slice(-400) || "The assistant was stopped.");
    });
    child.stdin.end(input);
  }).finally(() => running.delete(id));
  send({ type: "done" });
  res.end();
}
