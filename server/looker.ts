import type { InboxItem, LookedItem } from "../shared/types";
import { mergeItems } from "../shared/inbox";
import { fetchLookerItem, fetchRepoOpenItems } from "./github";
import {
  addLookedItem,
  clearLooked,
  listLookedItems,
  listLookedRepos,
  readSettings,
  removeLookedItem,
  setLookedRepos,
} from "./settings";

export interface LookerListResponse {
  items: InboxItem[];
  warnings: string[];
  repos: string[];
  manualIds: string[];
}

export function parseLookerReference(
  input: string,
): { repo: string; number: number } | null {
  const value = input.trim();
  if (!value) return null;

  const url = value.match(
    /^https?:\/\/github\.com\/([^/\s]+)\/([^/\s]+)\/(?:pull|issues)\/(\d+)/i,
  );
  if (url) {
    return { repo: `${url[1]}/${url[2]}`, number: Number(url[3]) };
  }

  const hash = value.match(/^([\w.-]+)\/([\w.-]+)#(\d+)$/);
  if (hash) {
    return { repo: `${hash[1]}/${hash[2]}`, number: Number(hash[3]) };
  }

  const path = value.match(
    /^([\w.-]+)\/([\w.-]+)\/(?:pull|issues)\/(\d+)$/i,
  );
  if (path) {
    return { repo: `${path[1]}/${path[2]}`, number: Number(path[3]) };
  }

  const spaced = value.match(/^([\w.-]+)\/([\w.-]+)\s+(\d+)$/);
  if (spaced) {
    return { repo: `${spaced[1]}/${spaced[2]}`, number: Number(spaced[3]) };
  }

  return null;
}

export async function addLooker(reference: string): Promise<InboxItem> {
  const target = parseLookerReference(reference);
  if (!target) {
    throw new Error(
      "Paste a GitHub PR/issue URL or use owner/repo#number.",
    );
  }

  const item = await fetchLookerItem(target.repo, target.number);
  await addLookedItem({
    repo: item.repo,
    number: item.number,
    kind: item.kind,
    addedAt: new Date().toISOString(),
  });
  return item;
}

export async function removeLooker(
  repo: string,
  number: number,
): Promise<void> {
  await removeLookedItem(repo, number);
}

const REPO_PATTERN = /^[\w.-]+\/[\w.-]+$/;

export async function loadAllLooker(input: string[]): Promise<string[]> {
  const settings = await readSettings();
  const candidates = [
    ...input,
    ...settings.lookedRepos,
    ...settings.lookedItems.map((entry) => entry.repo),
    ...Object.keys(settings.repoMappings),
  ];
  const repos = [
    ...new Set(
      candidates
        .map((repo) => repo.trim())
        .filter((repo) => REPO_PATTERN.test(repo)),
    ),
  ];

  if (repos.length === 0) {
    throw new Error(
      "Add a PR or issue first, or map a repository in Settings.",
    );
  }

  await setLookedRepos(repos);
  return repos;
}

export async function unloadAllLooker(): Promise<void> {
  await clearLooked();
}

export async function listLooker(): Promise<LookerListResponse> {
  const saved = await listLookedItems();
  const repos = await listLookedRepos();
  const warnings: string[] = [];
  const items: InboxItem[] = [];

  const results = await Promise.allSettled(
    saved.map((entry: LookedItem) => fetchLookerItem(entry.repo, entry.number)),
  );

  results.forEach((result, index) => {
    if (result.status === "fulfilled") {
      items.push(result.value);
    } else {
      const entry = saved[index];
      warnings.push(
        `${entry.repo}#${entry.number}: ${
          result.reason instanceof Error
            ? result.reason.message
            : "could not be loaded"
        }`,
      );
    }
  });

  const repoResults = await Promise.allSettled(
    repos.map((repo) => fetchRepoOpenItems(repo)),
  );

  repoResults.forEach((result, index) => {
    const repo = repos[index];
    if (result.status === "fulfilled") {
      items.push(...result.value.items);
      if (result.value.truncated) {
        warnings.push(
          `${repo}: showing the ${result.value.items.length} most recent of ${result.value.total} open items.`,
        );
      }
    } else {
      warnings.push(
        `${repo}: ${
          result.reason instanceof Error
            ? result.reason.message
            : "open items could not be loaded"
        }`,
      );
    }
  });

  return {
    items: mergeItems(items),
    warnings,
    repos,
    manualIds: saved.map((entry) => `${entry.repo}#${entry.number}`),
  };
}
