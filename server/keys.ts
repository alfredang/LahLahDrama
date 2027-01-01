// Keys for the video sites a learner connects under Video platforms. They live in ONE file outside every
// series folder, readable by this user only, and are read into memory like .env. A key is written here and
// never returned: the page only learns whether one is set. The real environment and .env win over this file.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { PLATFORMS, rateEnv, type Platform } from "../shared/platforms";
import { hasKey, loadDotEnv } from "./env";
import { MEDIA } from "./providers/registry";

export const keysFile = () =>
  process.env.LAHLAH_DRAMA_KEYS || (process.platform === "win32" ? path.join(process.env.APPDATA ?? os.homedir(), "lahlah-drama", "keys.env") : path.join(os.homedir(), ".config", "lahlah-drama", "keys.env"));

/** Read the saved keys into memory at start. Returns the names only. */
export const loadKeys = (): string[] => loadDotEnv(keysFile());

function readFile(): Map<string, string> {
  const out = new Map<string, string>();
  if (!fs.existsSync(keysFile())) return out;
  for (const line of fs.readFileSync(keysFile(), "utf8").split(/\r?\n/)) {
    const m = /^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/.exec(line.trim());
    if (m) out.set(m[1], m[2]);
  }
  return out;
}
function writeFile(map: Map<string, string>) {
  const file = keysFile();
  fs.mkdirSync(path.dirname(file), { recursive: true, mode: 0o700 });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, `# LahLah Drama: keys for the video sites you connected. Keep this file private.\n${[...map].map(([k, v]) => `${k}=${v}`).join("\n")}\n`, { encoding: "utf8", mode: 0o600 });
  fs.renameSync(tmp, file);
  if (process.platform !== "win32") fs.chmodSync(file, 0o600);
}

const find = (id: string): Platform => {
  const p = PLATFORMS.find((x) => x.id === id);
  if (!p) throw new Error("There is no video platform of that name.");
  return p;
};
export const rateOf = (p: Pick<Platform, "id">): number => {
  const v = Number(process.env[rateEnv(p.id)]);
  return Number.isFinite(v) && v > 0 ? v : 0;
};

/** What the page may know: which keys are set, never what they are. */
export function connections() {
  const video = MEDIA.video;
  return PLATFORMS.map((p) => {
    const m = video.find((x) => x.id === p.provider);
    const keys = p.keys.map((k) => ({ env: k.env, label: k.label, has: hasKey(k.env) }));
    return { id: p.id, name: p.name, best: p.best, provider: p.provider, keys, connected: keys.every((k) => k.has), rate: rateOf(p), unit: p.unit, status: m?.status ?? "stub", note: m?.note ?? "" };
  });
}

/** Save (or forget) one platform's keys and the price per second the learner read from their plan. */
export function saveConnection(id: string, q: Record<string, unknown>) {
  const p = find(id);
  const map = readFile();
  const put = (name: string, value: string) => {
    if (value) {
      map.set(name, value);
      process.env[name] = value;
    } else {
      map.delete(name);
      delete process.env[name];
    }
  };
  const typed = (q.keys ?? {}) as Record<string, unknown>;
  for (const k of p.keys) {
    if (q.forget === true) put(k.env, "");
    else if (typeof typed[k.env] === "string" && typed[k.env]) {
      const v = (typed[k.env] as string).trim();
      if (v.length < 8 || v.length > 600 || /\s/.test(v)) throw new Error(`That does not look like a ${k.label}. Copy it again, without spaces.`);
      put(k.env, v);
    }
  }
  if (q.rate !== undefined || q.forget === true) {
    const r = q.forget === true ? 0 : Number(q.rate);
    if (!Number.isFinite(r) || r < 0 || r > 10000) throw new Error("The cost of one second must be a number, 0 or more.");
    put(rateEnv(p.id), r ? String(r) : "");
  }
  writeFile(map);
}
