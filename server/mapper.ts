import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { readdir, stat } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { fetchInbox } from "./github";
import {
  createAgentSession,
  sendPrompt,
  subscribeAgentEvents,
} from "./opencode";
import { readSettings, updateSettings } from "./settings";

const execFileAsync = promisify(execFile);

export interface LocalCheckout {
  path: string;
  name: string;
  parent: string;
  remote: string | null;
  repo: string | null;
}

export interface MappingResult {
  repo: string;
  path: string;
  via: "git remote" | "name" | "openCode";
}

export interface AutoMapResponse {
  mapped: MappingResult[];
  unresolved: string[];
  scanned: number;
  root: string;
  session?: {
    id: string;
    webUrl: string;
  } | null;
  agentError?: string | null;
}

const SKIP = new Set([
  "node_modules",
  "dist",
  "build",
  "out",
  ".next",
  ".cache",
  ".turbo",
  ".git",
  ".venv",
  "venv",
  "target",
  "vendor",
]);

function projectsRoot(): string {
  if (process.env.PROJECTS_ROOT?.trim()) {
    return path.resolve(process.env.PROJECTS_ROOT.trim());
  }
  return process.platform === "win32"
    ? "C:\\Projects"
    : path.join(os.homedir(), "Projects");
}

function parseGitHubRepo(remote: string | null): string | null {
  if (!remote) return null;
  const match = remote
    .trim()
    .match(/github\.com[/:]([^/]+)\/([^/]+?)(?:\.git)?$/i);
  return match ? `${match[1]}/${match[2]}` : null;
}

async function gitRemote(folder: string): Promise<string | null> {
  try {
    const { stdout } = await execFileAsync(
      "git",
      ["-C", folder, "remote", "get-url", "origin"],
      { timeout: 3_000, windowsHide: true },
    );
    return stdout.trim() || null;
  } catch {
    return null;
  }
}

export async function scanCheckouts(
  root = projectsRoot(),
  maxDepth = 3,
): Promise<LocalCheckout[]> {
  const found: LocalCheckout[] = [];
  let rootInfo;
  try {
    rootInfo = await stat(root);
  } catch {
    return found;
  }
  if (!rootInfo.isDirectory()) return found;

  const walk = async (folder: string, depth: number) => {
    let entries;
    try {
      entries = await readdir(folder, { withFileTypes: true });
    } catch {
      return;
    }

    const isCheckout = entries.some((entry) => entry.name === ".git");
    if (isCheckout) {
      const remote = await gitRemote(folder);
      found.push({
        path: folder,
        name: path.basename(folder),
        parent: path.basename(path.dirname(folder)),
        remote,
        repo: parseGitHubRepo(remote),
      });
      return;
    }

    if (depth >= maxDepth) return;
    for (const entry of entries) {
      if (!entry.isDirectory() || entry.isSymbolicLink()) continue;
      if (SKIP.has(entry.name) || entry.name.startsWith(".")) continue;
      await walk(path.join(folder, entry.name), depth + 1);
    }
  };

  await walk(root, 0);
  return found;
}

function normalize(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]/g, "");
}

function qualityPenalty(candidate: LocalCheckout): number {
  const value = candidate.path.toLowerCase();
  let penalty = 0;
  if (/(?:^|[\\/_-])(old|copy|copie|backup|temp|tmp|test)(?:$|[\\/_-])/i.test(value)) {
    penalty += 0.2;
  }
  if (/-\d{3,}(?:$|[\\/_-])/.test(value)) penalty += 0.12;
  penalty += Math.min(0.08, candidate.path.split(path.sep).length * 0.01);
  return penalty;
}

function score(repo: string, candidate: LocalCheckout): number {
  const [owner, name] = repo.split("/");
  if (candidate.repo?.toLowerCase() === repo.toLowerCase()) {
    return 1 - qualityPenalty(candidate);
  }

  const repoName = normalize(name ?? "");
  const folderName = normalize(candidate.name);
  const ownerName = normalize(owner ?? "");
  const parent = normalize(candidate.parent);

  let base = 0;
  if (repoName && folderName === repoName) base = 0.86;
  else if (
    repoName &&
    folderName &&
    (folderName.includes(repoName) || repoName.includes(folderName))
  ) {
    base = 0.72;
  } else if (ownerName && parent === ownerName) {
    base = 0.58;
  }
  return base > 0 ? base - qualityPenalty(candidate) : 0;
}

function ranked(repo: string, candidates: LocalCheckout[]) {
  return candidates
    .map((candidate) => ({ candidate, score: score(repo, candidate) }))
    .filter((entry) => entry.score >= 0.55)
    .sort(
      (left, right) =>
        right.score - left.score ||
        left.candidate.path.length - right.candidate.path.length,
    );
}

function deterministicMappings(
  repos: string[],
  candidates: LocalCheckout[],
): { mapped: MappingResult[]; ambiguous: string[] } {
  const mapped: MappingResult[] = [];
  const ambiguous: string[] = [];

  for (const repo of repos) {
    const matches = ranked(repo, candidates);
    if (matches.length === 0) continue;
    const best = matches[0];
    const close = matches.filter(
      (entry) => entry.score >= best.score - 0.02,
    );
    const sameRemote = matches.filter((entry) => entry.score >= 0.9);
    if (close.length > 1 || sameRemote.length > 1 || best.score < 0.8) {
      ambiguous.push(repo);
    } else {
      mapped.push({
        repo,
        path: best.candidate.path,
        via:
          best.candidate.repo?.toLowerCase() === repo.toLowerCase()
            ? "git remote"
            : "name",
      });
    }
  }

  return { mapped, ambiguous };
}

function buildPrompt(repos: string[], candidates: LocalCheckout[]): string {
  return [
    "You are Sift's local folder mapper.",
    "",
    "Match each GitHub repository to exactly one local Git checkout. Prefer a matching git remote.",
    "Then use the folder name, the parent folder and the owner name. Prefer the canonical checkout over folders containing old, copy, backup, temp, test or a task number.",
    "Return ONLY a JSON object mapping repository to absolute path. Omit any repo you are not confident about.",
    "",
    "## Repositories",
    ...repos.map((repo) => `- ${repo}`),
    "",
    "## Local checkouts",
    ...candidates.map(
      (candidate) =>
        `- ${candidate.path} | folder: ${candidate.name} | parent: ${candidate.parent} | remote: ${candidate.remote ?? "none"}`,
    ),
    "",
    "Return JSON now.",
  ].join("\n");
}

function extractJson(text: string): Record<string, unknown> | null {
  const start = text.indexOf("{");
  const end = text.lastIndexOf("}");
  if (start < 0 || end <= start) return null;
  try {
    const parsed = JSON.parse(text.slice(start, end + 1)) as unknown;
    return parsed && typeof parsed === "object"
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

async function askAgent(
  repos: string[],
  candidates: LocalCheckout[],
  root: string,
): Promise<{
  mappings: MappingResult[];
  session: { id: string; webUrl: string } | null;
}> {
  const session = await createAgentSession(root, "Sift folder mapper");
  let text = "";
  let settled = false;

  const result = await new Promise<MappingResult[]>((resolve, reject) => {
    let timer: NodeJS.Timeout | undefined;
    let unsubscribe: (() => void) | undefined;

    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      unsubscribe?.();
      if (error) reject(error);
      else {
        const json = extractJson(text);
        if (!json) {
          reject(new Error("The mapper did not return readable JSON."));
          return;
        }
        const allowed = new Map(
          candidates.map((candidate) => [
            candidate.path.toLowerCase(),
            candidate,
          ]),
        );
        const mappings: MappingResult[] = [];
        for (const [repo, folder] of Object.entries(json)) {
          if (!repos.includes(repo) || typeof folder !== "string") continue;
          const candidate = allowed.get(path.resolve(folder).toLowerCase());
          if (!candidate) continue;
          mappings.push({
            repo,
            path: candidate.path,
            via: "openCode",
          });
        }
        resolve(mappings);
      }
    };

    unsubscribe = subscribeAgentEvents(session.sessionID, (event) => {
      if (event.type === "text.delta") text += event.delta;
      if (event.type === "idle") finish();
      if (event.type === "error") finish(new Error(event.message));
      if (event.type === "permission") {
        finish(
          new Error(
            "The mapper session asked for a permission; using local name matching instead.",
          ),
        );
      }
    });

    timer = setTimeout(
      () => finish(new Error("The mapper took too long.")),
      60_000,
    );

    void sendPrompt(
      session.sessionID,
      buildPrompt(repos, candidates),
    ).catch((error: unknown) =>
      finish(
        new Error(
          error instanceof Error
            ? error.message
            : "The mapper could not start.",
        ),
      ),
    );
  });

  return {
    mappings: result,
    session: {
      id: session.sessionID,
      webUrl: session.webUrl,
    },
  };
}

export async function autoMapFolders(): Promise<AutoMapResponse> {
  const root = projectsRoot();
  const settings = await readSettings();
  const inbox = await fetchInbox();
  const repos = [
    ...new Set([
      ...inbox.items.map((item) => item.repo),
      ...Object.keys(settings.repoMappings),
    ]),
  ].sort();

  const missing = repos.filter((repo) => !settings.repoMappings[repo]);
  if (missing.length === 0) {
    return {
      mapped: [],
      unresolved: [],
      scanned: 0,
      root,
      session: null,
    };
  }

  const candidates = await scanCheckouts(root);
  if (candidates.length === 0) {
    return {
      mapped: [],
      unresolved: missing,
      scanned: 0,
      root,
      session: null,
      agentError: `No Git checkouts found under ${root}.`,
    };
  }

  const local = deterministicMappings(missing, candidates);
  const mapped = new Map(local.mapped.map((entry) => [entry.repo, entry]));
  const needsAgent = local.ambiguous.filter((repo) => !mapped.has(repo));
  let agentError: string | null = null;
  let session: { id: string; webUrl: string } | null = null;

  if (needsAgent.length > 0) {
    try {
      const agent = await askAgent(needsAgent, candidates, root);
      session = agent.session;
      for (const entry of agent.mappings) mapped.set(entry.repo, entry);
    } catch (error) {
      agentError =
        error instanceof Error ? error.message : "The mapper did not finish.";
    }
  }

  // If the agent could not decide, fall back to the best local name match.
  for (const repo of needsAgent) {
    if (mapped.has(repo)) continue;
    const best = ranked(repo, candidates)[0];
    if (best) {
      mapped.set(repo, {
        repo,
        path: best.candidate.path,
        via: "name",
      });
    }
  }

  const finalMappings = [...mapped.values()];
  if (finalMappings.length > 0) {
    const next: Record<string, string> = { ...settings.repoMappings };
    for (const entry of finalMappings) next[entry.repo] = entry.path;
    await updateSettings({
      repoMappings: next,
      refreshSeconds: settings.refreshSeconds,
    });
  }

  const unresolved = missing.filter((repo) => !mapped.has(repo));
  return {
    mapped: finalMappings,
    unresolved,
    scanned: candidates.length,
    root,
    session,
    agentError,
  };
}
