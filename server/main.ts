// LahLah Drama: one local process. It serves the browser app and the API on 127.0.0.1.
//   npm start            -> app with live reload (Vite middleware)
//   npm run build && npm run serve -> serves the built app from dist/
import fs from "node:fs";
import http from "node:http";
import path from "node:path";
import { ROOT, loadDotEnv, log } from "./env";
import { handle } from "./api";
import { loadKeys } from "./keys";
import { seedInterview, seedSample } from "./sample";
import { home } from "./workspace";

const loaded = [...loadDotEnv(), ...loadKeys()];
const prod = process.argv.includes("--prod");
const HOST = "127.0.0.1";
const wanted = Number(process.env.PORT) || 4747;

const STATIC: Record<string, string> = { ".html": "text/html; charset=utf-8", ".js": "text/javascript", ".css": "text/css", ".svg": "image/svg+xml", ".png": "image/png", ".ico": "image/x-icon", ".json": "application/json", ".woff2": "font/woff2" };

/** Only this machine may talk to the server: blocks other sites and DNS-rebinding tricks. */
function local(req: http.IncomingMessage): boolean {
  const host = String(req.headers.host ?? "").replace(/:\d+$/, "");
  if (!["localhost", "127.0.0.1", "[::1]"].includes(host)) return false;
  const origin = req.headers.origin;
  if (origin && req.method !== "GET") {
    try {
      if (!["localhost", "127.0.0.1", "[::1]"].includes(new URL(origin).hostname)) return false;
    } catch {
      return false;
    }
  }
  return true;
}

async function main() {
  fs.mkdirSync(home(), { recursive: true });
  if (seedSample()) log("Sample series added: The Kueh Heiress.");
  if (seedInterview()) log("Sample series added: The Last Cup.");

  type Mw = (req: http.IncomingMessage, res: http.ServerResponse, next: () => void) => void;
  let vite: { middlewares: Mw } | null = null;
  const dist = path.join(ROOT, "dist");
  if (prod && !fs.existsSync(path.join(dist, "index.html"))) {
    console.error("There is no built app yet. Run: npm run build");
    process.exit(1);
  }

  const server = http.createServer(async (req, res) => {
    if (!local(req)) {
      res.writeHead(403, { "content-type": "text/plain" });
      res.end("LahLah Drama only answers this computer.");
      return;
    }
    const url = new URL(req.url ?? "/", `http://${HOST}`);
    try {
      if (await handle(req, res, url)) return;
    } catch (e) {
      log("[error]", e instanceof Error ? e.message : String(e));
      if (!res.headersSent) res.writeHead(500, { "content-type": "application/json" });
      res.end(JSON.stringify({ error: "Something went wrong on the server." }));
      return;
    }
    if (vite) return vite.middlewares(req, res, () => res.end());
    let file = path.join(dist, path.normalize(url.pathname).replace(/^(\.\.[/\\])+/, ""));
    if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) file = path.join(dist, "index.html");
    res.writeHead(200, { "content-type": STATIC[path.extname(file)] ?? "application/octet-stream" });
    fs.createReadStream(file).pipe(res);
  });
  if (!prod) {
    const { createServer } = await import("vite");
    // Live reload shares this server's port, so there is still only one port to remember.
    vite = (await createServer({ root: ROOT, server: { middlewareMode: true, hmr: { server } }, appType: "spa", logLevel: "warn" })) as unknown as { middlewares: Mw };
  }

  const listen = (port: number, triesLeft: number) => {
    server.once("error", (e: NodeJS.ErrnoException) => {
      if (e.code === "EADDRINUSE" && triesLeft > 0 && !process.env.PORT) listen(port + 10, triesLeft - 1);
      else {
        console.error(e.code === "EADDRINUSE" ? `Port ${port} is busy. Set another one: PORT=5050 npm start` : e.message);
        process.exit(1);
      }
    });
    server.listen(port, HOST, () => {
      log(`\nLahLah Drama is running: http://localhost:${port}`);
      log(`Series folder: ${home()}`);
      if (loaded.length) log(`Read from .env and your saved connections: ${loaded.join(", ")} (names only; values stay in memory)`);
      log("Press Ctrl+C to stop.\n");
    });
  };
  // Started by the desktop app: stop when the app goes away, however it went.
  if (process.env.LAHLAH_WATCH_STDIN) {
    process.stdin.on("end", () => process.exit(0));
    process.stdin.resume();
  }
  listen(wanted, 5);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
