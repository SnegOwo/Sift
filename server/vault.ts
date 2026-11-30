import { spawn } from "node:child_process";
import { mkdir, rm, stat } from "node:fs/promises";
import path from "node:path";
import { DATA_DIR } from "./env";

export type StoredCredentials = {
  githubToken: string;
  linearKey?: string;
};

const VAULT_FILE = path.join(DATA_DIR, "credentials.dat");
let cache: StoredCredentials | null | undefined;

const ENCRYPT_SCRIPT = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
$text = [Console]::In.ReadToEnd()
if ([string]::IsNullOrWhiteSpace($text)) { throw 'Empty credential payload.' }
$bytes = [Text.Encoding]::UTF8.GetBytes($text)
$protected = [Security.Cryptography.ProtectedData]::Protect(
  $bytes,
  $null,
  [Security.Cryptography.DataProtectionScope]::CurrentUser
)
[IO.File]::WriteAllBytes($env:SIFT_VAULT_FILE, $protected)
`;

const DECRYPT_SCRIPT = `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
$protected = [IO.File]::ReadAllBytes($env:SIFT_VAULT_FILE)
$bytes = [Security.Cryptography.ProtectedData]::Unprotect(
  $protected,
  $null,
  [Security.Cryptography.DataProtectionScope]::CurrentUser
)
[Console]::Out.Write([Text.Encoding]::UTF8.GetString($bytes))
`;

function powershell(
  script: string,
  input: string | null,
): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    if (process.platform !== "win32") {
      reject(new Error("The secure credential vault is available on Windows only."));
      return;
    }

    const child = spawn(
      "powershell.exe",
      [
        "-NoLogo",
        "-NoProfile",
        "-NonInteractive",
        "-ExecutionPolicy",
        "Bypass",
        "-Command",
        script,
      ],
      {
        windowsHide: true,
        env: { ...process.env, SIFT_VAULT_FILE: VAULT_FILE },
      },
    );

    let stdout = "";
    let stderr = "";
    const timer = setTimeout(() => {
      child.kill();
      reject(new Error("The Windows credential vault timed out."));
    }, 15_000);

    child.stdout.setEncoding("utf8");
    child.stderr.setEncoding("utf8");
    child.stdout.on("data", (chunk: string) => {
      stdout += chunk;
    });
    child.stderr.on("data", (chunk: string) => {
      stderr += chunk;
    });
    child.on("error", (error) => {
      clearTimeout(timer);
      reject(error);
    });
    child.on("close", (code) => {
      clearTimeout(timer);
      if (code === 0) resolve({ stdout, stderr });
      else reject(new Error(stderr.trim() || "The Windows credential vault failed."));
    });

    if (input === null) child.stdin.end();
    else child.stdin.end(input);
  });
}

async function fileExists(file: string): Promise<boolean> {
  try {
    await stat(file);
    return true;
  } catch {
    return false;
  }
}

export async function readStoredCredentials(): Promise<StoredCredentials | null> {
  if (cache !== undefined) return cache;
  if (!(await fileExists(VAULT_FILE))) {
    cache = null;
    return null;
  }

  try {
    const { stdout } = await powershell(DECRYPT_SCRIPT, null);
    const parsed = JSON.parse(stdout) as Partial<StoredCredentials>;
    const githubToken =
      typeof parsed.githubToken === "string" ? parsed.githubToken.trim() : "";
    if (!githubToken) {
      cache = null;
      return null;
    }
    cache = {
      githubToken,
      linearKey:
        typeof parsed.linearKey === "string" && parsed.linearKey.trim()
          ? parsed.linearKey.trim()
          : undefined,
    };
    return cache;
  } catch {
    cache = null;
    return null;
  }
}

export async function writeStoredCredentials(
  credentials: StoredCredentials,
): Promise<void> {
  const githubToken = credentials.githubToken.trim();
  if (!githubToken) throw new Error("A GitHub token is required.");
  if (githubToken.length > 500) throw new Error("That GitHub token is too long.");

  const linearKey = credentials.linearKey?.trim();
  if (linearKey && linearKey.length > 500) {
    throw new Error("That Linear key is too long.");
  }

  await mkdir(DATA_DIR, { recursive: true });
  await powershell(
    ENCRYPT_SCRIPT,
    JSON.stringify({
      githubToken,
      ...(linearKey ? { linearKey } : {}),
    }),
  );

  cache = {
    githubToken,
    ...(linearKey ? { linearKey } : {}),
  };
}

export async function clearStoredCredentials(): Promise<void> {
  await rm(VAULT_FILE, { force: true });
  cache = null;
}

export async function getStoredGithubToken(): Promise<string | null> {
  return (await readStoredCredentials())?.githubToken ?? null;
}

export async function getStoredLinearKey(): Promise<string | null> {
  return (await readStoredCredentials())?.linearKey ?? null;
}

export async function hasStoredCredentials(): Promise<boolean> {
  return (await readStoredCredentials()) !== null;
}
