import { mkdir, readFile, stat, writeFile } from "node:fs/promises";
import path from "node:path";
import type {
  AppSettings,
  LookedItem,
  RepoMapping,
} from "../shared/types";

const DATA_DIR = path.join(process.cwd(), ".data");
const SETTINGS_FILE = path.join(DATA_DIR, "settings.json");

const DEFAULT_SETTINGS: AppSettings = {
  repoMappings: {},
  refreshSeconds: 120,
  lookedItems: [],
  lookedRepos: [],
};

async function pathInfo(
  candidate: string,
): Promise<{ valid: boolean; isGit: boolean }> {
  try {
    if (!(await stat(candidate)).isDirectory()) {
      return { valid: false, isGit: false };
    }
    try {
      await stat(path.join(candidate, ".git"));
      return { valid: true, isGit: true };
    } catch {
      return { valid: true, isGit: false };
    }
  } catch {
    return { valid: false, isGit: false };
  }
}

export async function readSettings(): Promise<AppSettings> {
  try {
    const text = await readFile(SETTINGS_FILE, "utf8");
    const parsed = JSON.parse(text) as Partial<AppSettings>;
    return {
      repoMappings:
        parsed.repoMappings && typeof parsed.repoMappings === "object"
          ? parsed.repoMappings
          : {},
      refreshSeconds:
        typeof parsed.refreshSeconds === "number" &&
        parsed.refreshSeconds >= 30 &&
        parsed.refreshSeconds <= 3600
          ? parsed.refreshSeconds
          : DEFAULT_SETTINGS.refreshSeconds,
      lookedItems: Array.isArray(parsed.lookedItems)
        ? parsed.lookedItems.filter(
            (entry): entry is LookedItem =>
              Boolean(entry) &&
              typeof entry.repo === "string" &&
              /^[\w.-]+\/[\w.-]+$/.test(entry.repo) &&
              Number.isInteger(entry.number) &&
              entry.number > 0 &&
              (entry.kind === "pr" || entry.kind === "issue"),
          )
        : [],
      lookedRepos: Array.isArray(parsed.lookedRepos)
        ? parsed.lookedRepos.filter(
            (repo): repo is string =>
              typeof repo === "string" &&
              /^[\w.-]+\/[\w.-]+$/.test(repo.trim()),
          )
        : [],
    };
  } catch {
    return { ...DEFAULT_SETTINGS, repoMappings: {}, lookedItems: [], lookedRepos: [] };
  }
}

async function writeSettings(settings: AppSettings) {
  await mkdir(DATA_DIR, { recursive: true });
  await writeFile(SETTINGS_FILE, `${JSON.stringify(settings, null, 2)}\n`, "utf8");
}

export async function updateSettings(input: {
  repoMappings?: unknown;
  refreshSeconds?: unknown;
}): Promise<AppSettings> {
  const current = await readSettings();
  const next: AppSettings = {
    repoMappings: { ...current.repoMappings },
    refreshSeconds: current.refreshSeconds,
    lookedItems: [...current.lookedItems],
    lookedRepos: [...current.lookedRepos],
  };

  if (input.repoMappings && typeof input.repoMappings === "object") {
    const mappings: Record<string, string> = {};
    const invalid: string[] = [];
    for (const [repo, folder] of Object.entries(
      input.repoMappings as Record<string, unknown>,
    )) {
      const normalized = repo.trim();
      if (!/^[\w.-]+\/[\w.-]+$/.test(normalized)) {
        invalid.push(`"${repo}" is not an owner/name repository.`);
        continue;
      }
      if (typeof folder !== "string" || !folder.trim()) {
        invalid.push(`${normalized} has no local folder.`);
        continue;
      }
      const value = folder.trim();
      if (!path.isAbsolute(value)) {
        invalid.push(`${normalized} needs an absolute folder path.`);
        continue;
      }
      mappings[normalized] = value;
    }
    if (invalid.length > 0) {
      throw new Error(invalid.join(" "));
    }
    next.repoMappings = mappings;
  }

  if (
    typeof input.refreshSeconds === "number" &&
    input.refreshSeconds >= 30 &&
    input.refreshSeconds <= 3600
  ) {
    next.refreshSeconds = input.refreshSeconds;
  }

  await writeSettings(next);
  return next;
}

export async function mappingsWithStatus(): Promise<RepoMapping[]> {
  const settings = await readSettings();
  return Promise.all(
    Object.entries(settings.repoMappings).map(async ([repo, folder]) => {
      const info = await pathInfo(folder);
      return {
        repo,
        path: folder,
        exists: info.valid,
        isGit: info.isGit,
      };
    }),
  );
}

export async function mappingFor(repo: string): Promise<string | null> {
  const settings = await readSettings();
  const wanted = repo.toLowerCase();
  const key = Object.keys(settings.repoMappings).find(
    (candidate) => candidate.toLowerCase() === wanted,
  );
  return key ? settings.repoMappings[key] : null;
}

export async function inspectDirectory(
  folder: string,
): Promise<{ valid: boolean; isGit: boolean }> {
  if (!path.isAbsolute(folder)) return { valid: false, isGit: false };
  return pathInfo(folder);
}

export async function listLookedItems(): Promise<LookedItem[]> {
  return (await readSettings()).lookedItems;
}

export async function addLookedItem(item: LookedItem): Promise<void> {
  const settings = await readSettings();
  if (
    settings.lookedItems.some(
      (entry) => entry.repo === item.repo && entry.number === item.number,
    )
  ) {
    return;
  }
  settings.lookedItems.push(item);
  await writeSettings(settings);
}

export async function removeLookedItem(
  repo: string,
  number: number,
): Promise<void> {
  const settings = await readSettings();
  settings.lookedItems = settings.lookedItems.filter(
    (entry) => !(entry.repo === repo && entry.number === number),
  );
  await writeSettings(settings);
}

export async function listLookedRepos(): Promise<string[]> {
  return (await readSettings()).lookedRepos;
}

export async function setLookedRepos(repos: string[]): Promise<void> {
  const settings = await readSettings();
  settings.lookedRepos = repos;
  await writeSettings(settings);
}

export async function clearLooked(): Promise<void> {
  const settings = await readSettings();
  settings.lookedItems = [];
  settings.lookedRepos = [];
  await writeSettings(settings);
}
