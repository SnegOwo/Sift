import { spawn } from "node:child_process";
import {
  appendFileSync,
  existsSync,
  mkdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = path.join(root, ".data");
const logFile = path.join(dataDir, "startup.log");
const lockFile = path.join(dataDir, "startup.pid");
const stopFile = path.join(dataDir, "startup.stop");
const once = process.argv.includes("--once");
const noOpen = process.env.SIFT_STARTUP_NO_OPEN === "1";

function log(message) {
  try {
    mkdirSync(dataDir, { recursive: true });
    appendFileSync(
      logFile,
      `${new Date().toISOString()} ${message}\n`,
      "utf8",
    );
  } catch {
    // Startup logging is best-effort.
  }
}

function readPort() {
  try {
    const text = readFileSync(path.join(root, ".env"), "utf8");
    const match = text.match(/^\s*PORT\s*=\s*(\d+)\s*$/m);
    if (match) return Number(match[1]);
  } catch {
    // Fall through to the default.
  }
  return 8787;
}

const port = readPort();
const base = `http://127.0.0.1:${port}`;
const health = `${base}/api/health`;

async function healthy() {
  try {
    const response = await fetch(health, {
      signal: AbortSignal.timeout(1_500),
    });
    if (!response.ok) return false;
    const payload = await response.json();
    return payload?.ok === true;
  } catch {
    return false;
  }
}

function openBrowser() {
  spawn("cmd.exe", ["/d", "/s", "/c", "start", "", base], {
    detached: true,
    stdio: "ignore",
    windowsHide: true,
  }).unref();
}

function pidAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function acquireLock() {
  try {
    const existing = Number(readFileSync(lockFile, "utf8").trim());
    if (existing !== process.pid && pidAlive(existing)) {
      log(`Another Sift supervisor is already running (pid ${existing}).`);
      return false;
    }
  } catch {
    // No lock file yet.
  }
  mkdirSync(dataDir, { recursive: true });
  writeFileSync(lockFile, String(process.pid), "utf8");
  return true;
}

function releaseLock() {
  try {
    const current = Number(readFileSync(lockFile, "utf8").trim());
    if (current === process.pid) rmSync(lockFile, { force: true });
  } catch {
    // Already gone.
  }
}

let serverProcess = null;
let ownsServer = false;

function startServer() {
  const tsx = path.join(root, "node_modules", "tsx", "dist", "cli.mjs");
  const hasTsx = existsSync(tsx);
  const child = hasTsx
    ? spawn(process.execPath, [tsx, "server/index.ts"], {
        cwd: root,
        detached: true,
        stdio: "ignore",
        windowsHide: true,
        env: { ...process.env, NODE_ENV: "production" },
      })
    : spawn("cmd.exe", ["/d", "/s", "/c", "npm start"], {
        cwd: root,
        detached: true,
        stdio: "ignore",
        windowsHide: true,
        env: { ...process.env, NODE_ENV: "production" },
      });
  serverProcess = child;
  ownsServer = true;
  log(`Starting Sift (pid ${child.pid ?? "unknown"}) on port ${port}.`);
  return child;
}

async function ensureServer() {
  if (await healthy()) return true;
  if (!serverProcess || serverProcess.exitCode !== null) startServer();

  for (let attempt = 0; attempt < 45; attempt += 1) {
    if (existsSync(stopFile)) return false;
    await new Promise((resolve) => setTimeout(resolve, 1_000));
    if (await healthy()) return true;
  }
  return false;
}

function shutdown() {
  if (ownsServer && serverProcess && serverProcess.exitCode === null) {
    try {
      serverProcess.kill();
    } catch {
      // The process may already be gone.
    }
  }
  releaseLock();
}

for (const signal of ["SIGINT", "SIGTERM"]) {
  process.on(signal, () => {
    shutdown();
    process.exit(0);
  });
}

if (!acquireLock()) process.exit(0);
rmSync(stopFile, { force: true });

const wasRunning = await healthy();
const ready = await ensureServer();

if (ready) {
  log(
    wasRunning
      ? "Sift is already running; opening the inbox."
      : "Sift is ready; opening the inbox.",
  );
  if (!noOpen) openBrowser();
} else {
  log("Sift did not become healthy within 45 seconds.");
}

if (once) {
  shutdown();
  process.exit(ready ? 0 : 1);
}

log("Watching Sift; it will be restarted if it goes down.");

for (;;) {
  await new Promise((resolve) => setTimeout(resolve, 15_000));

  if (existsSync(stopFile)) {
    log("Stop requested; shutting down the supervisor. Sift keeps running.");
    releaseLock();
    process.exit(0);
  }

  if (await healthy()) continue;

  await new Promise((resolve) => setTimeout(resolve, 3_000));
  if (await healthy()) continue;

  log("Sift is not responding; restarting it.");
  const restarted = await ensureServer();
  log(restarted ? "Sift is back up." : "Sift restart failed; will retry.");
}
