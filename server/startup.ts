import { spawn } from "node:child_process";
import { mkdir, rm, stat, writeFile } from "node:fs/promises";
import path from "node:path";

export interface StartupStatus {
  supported: boolean;
  enabled: boolean;
  path: string | null;
  error?: string;
}

const FILE_NAME = "Sift.vbs";
const STOP_FILE = path.join(process.cwd(), ".data", "startup.stop");

function startupDirectory(): string | null {
  if (process.platform !== "win32" || !process.env.APPDATA) return null;
  return path.join(
    process.env.APPDATA,
    "Microsoft",
    "Windows",
    "Start Menu",
    "Programs",
    "Startup",
  );
}

function startupPath(): string | null {
  const dir = startupDirectory();
  return dir ? path.join(dir, FILE_NAME) : null;
}

async function exists(candidate: string): Promise<boolean> {
  try {
    await stat(candidate);
    return true;
  } catch {
    return false;
  }
}

export async function getStartupStatus(): Promise<StartupStatus> {
  const file = startupPath();
  if (!file) {
    return {
      supported: false,
      enabled: false,
      path: null,
      error: "Automatic startup is available on Windows only.",
    };
  }
  return { supported: true, enabled: await exists(file), path: file };
}

function vbsLiteral(value: string): string {
  return `"${value.replace(/"/g, '""')}"`;
}

export async function setStartupEnabled(
  enabled: boolean,
): Promise<StartupStatus> {
  const file = startupPath();
  if (!file) {
    return {
      supported: false,
      enabled: false,
      path: null,
      error: "Automatic startup is available on Windows only.",
    };
  }

  if (!enabled) {
    await mkdir(path.dirname(STOP_FILE), { recursive: true });
    await writeFile(STOP_FILE, `${new Date().toISOString()}\n`, "utf8");
    await rm(file, { force: true });
    return { supported: true, enabled: false, path: file };
  }

  await rm(STOP_FILE, { force: true });

  const script = path.join(process.cwd(), "scripts", "startup.mjs");
  if (!(await exists(script))) {
    return {
      supported: true,
      enabled: false,
      path: file,
      error: "The startup launcher is missing from scripts/startup.mjs.",
    };
  }
  if (!(await exists(process.execPath))) {
    return {
      supported: true,
      enabled: false,
      path: file,
      error: "The Node executable could not be found.",
    };
  }

  const command = `"${process.execPath}" "${script}"`;
  const content = [
    'Set sh = CreateObject("WScript.Shell")',
    `sh.Run ${vbsLiteral(command)}, 0, False`,
    "",
  ].join("\r\n");

  await mkdir(path.dirname(file), { recursive: true });
  await writeFile(file, content, "utf8");

  try {
    spawn(process.execPath, [script], {
      cwd: process.cwd(),
      detached: true,
      stdio: "ignore",
      windowsHide: true,
      env: { ...process.env, SIFT_STARTUP_NO_OPEN: "1" },
    }).unref();
  } catch {
    // The shortcut still works at the next sign-in.
  }

  return { supported: true, enabled: true, path: file };
}
