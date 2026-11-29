import type {
  GroupId,
  InboxItem,
  ItemFlags,
  ReviewDecision,
  SourceId,
} from "./types";

export const GROUP_ORDER: GroupId[] = [
  "review",
  "work",
  "mentions",
  "merged",
  "looker",
];

export const GROUP_LABELS: Record<GroupId, string> = {
  review: "Needs your review",
  work: "Your work",
  mentions: "Mentions & comments",
  merged: "Merged pull requests",
  looker: "Looker",
};

const SOURCE_ORDER: SourceId[] = [
  "review",
  "work",
  "mentions",
  "notifications",
  "merged",
  "looker",
];

export type InboxScope = "all" | GroupId | "unread";
export type InboxRecent = "all" | "7" | "30" | "90";

export interface InboxFilters {
  scope: InboxScope;
  unreadOnly: boolean;
  kinds: "all" | "pr" | "issue";
  repo: string | null;
  query: string;
  recent: InboxRecent;
}

export const emptyFilters: InboxFilters = {
  scope: "all",
  unreadOnly: false,
  kinds: "all",
  repo: null,
  query: "",
  recent: "all",
};

function uniqueSources(sources: SourceId[]): SourceId[] {
  return SOURCE_ORDER.filter((source) => sources.includes(source));
}

function newer(left: string, right: string): string {
  const leftTime = Date.parse(left) || 0;
  const rightTime = Date.parse(right) || 0;
  return rightTime > leftTime ? right : left;
}

function mergeFlags(left: ItemFlags, right: ItemFlags): ItemFlags {
  return {
    authored: left.authored || right.authored,
    assigned: left.assigned || right.assigned,
    reviewRequested: left.reviewRequested || right.reviewRequested,
    reviewedByMe: left.reviewedByMe || right.reviewedByMe,
    mentioned: left.mentioned || right.mentioned,
    commented: left.commented || right.commented,
  };
}

const CHECK_PRIORITY: Record<string, number> = {
  FAILURE: 5,
  ERROR: 5,
  PENDING: 3,
  EXPECTED: 2,
  SUCCESS: 1,
};

function mergeCheck(left: InboxItem["checkState"], right: InboxItem["checkState"]) {
  if (!left) return right;
  if (!right) return left;
  return (CHECK_PRIORITY[right] ?? 0) > (CHECK_PRIORITY[left] ?? 0) ? right : left;
}

const REVIEW_PRIORITY: Record<string, number> = {
  CHANGES_REQUESTED: 4,
  REVIEW_REQUIRED: 3,
  APPROVED: 2,
};

function mergeReview(left: ReviewDecision, right: ReviewDecision) {
  if (!left) return right;
  if (!right) return left;
  return (REVIEW_PRIORITY[right] ?? 0) > (REVIEW_PRIORITY[left] ?? 0) ? right : left;
}

/**
 * One item can arrive from several searches and notification threads.
 * Merge by repo + number so a PR never appears twice, keeping the freshest
 * metadata and every provenance marker it earned.
 */
export function mergeItems(rawItems: InboxItem[]): InboxItem[] {
  const byId = new Map<string, InboxItem>();

  for (const item of rawItems) {
    const existing = byId.get(item.id);
    if (!existing) {
      byId.set(item.id, {
        ...item,
        labels: [...item.labels],
        sources: uniqueSources(item.sources),
        flags: { ...item.flags },
      });
      continue;
    }

    const labels = [...existing.labels];
    for (const label of item.labels) {
      if (!labels.some((entry) => entry.name === label.name)) labels.push(label);
    }

    byId.set(item.id, {
      ...existing,
      title: item.title || existing.title,
      url: item.url || existing.url,
      author: item.author || existing.author,
      authorAvatar: item.authorAvatar || existing.authorAvatar,
      body: item.body.length > existing.body.length ? item.body : existing.body,
      labels: labels.slice(0, 8),
      updatedAt: newer(existing.updatedAt, item.updatedAt),
      comments: Math.max(existing.comments, item.comments),
      isDraft: existing.isDraft || item.isDraft,
      merged: existing.merged || item.merged,
      mergedAt:
        existing.mergedAt && item.mergedAt
          ? newer(existing.mergedAt, item.mergedAt)
          : existing.mergedAt ?? item.mergedAt,
      reviewDecision: mergeReview(existing.reviewDecision, item.reviewDecision),
      checkState: mergeCheck(existing.checkState, item.checkState),
      sources: uniqueSources([...existing.sources, ...item.sources]),
      unread: existing.unread || item.unread,
      notificationReason: existing.notificationReason ?? item.notificationReason,
      flags: mergeFlags(existing.flags, item.flags),
    });
  }

  return [...byId.values()];
}

/** Review requests win over work, and work wins over ambient mentions. */
export function groupFor(item: InboxItem): GroupId {
  if (item.merged) return "merged";
  if (
    item.flags.reviewRequested ||
    item.flags.reviewedByMe ||
    item.sources.includes("review")
  ) {
    return "review";
  }
  if (item.flags.authored || item.flags.assigned) return "work";
  if (item.flags.mentioned || item.flags.commented) return "mentions";
  if (item.sources.includes("looker")) return "looker";
  return "mentions";
}

/** True only when Looker is the sole reason an item is in the data set. */
export function isLookerOnly(item: InboxItem): boolean {
  return (
    item.sources.length > 0 &&
    item.sources.every((source) => source === "looker")
  );
}

export function sortItems(items: InboxItem[]): InboxItem[] {
  return [...items].sort((left, right) => {
    if (left.unread !== right.unread) return left.unread ? -1 : 1;
    return (Date.parse(right.updatedAt) || 0) - (Date.parse(left.updatedAt) || 0);
  });
}

export interface Group {
  id: GroupId;
  label: string;
  items: InboxItem[];
}

export function groupItems(items: InboxItem[]): Group[] {
  const groups: Record<GroupId, InboxItem[]> = {
    review: [],
    work: [],
    mentions: [],
    merged: [],
    looker: [],
  };

  for (const item of items) {
    groups[groupFor(item)].push(item);
  }

  return GROUP_ORDER.map((id) => ({
    id,
    label: GROUP_LABELS[id],
    items: sortItems(groups[id]),
  }));
}

function matchesQuery(item: InboxItem, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (!needle) return true;

  const haystack = [
    item.repo,
    item.title,
    item.author,
    String(item.number),
    `#${item.number}`,
    item.kind === "pr" ? "pull request pr" : "issue",
    ...item.labels.map((label) => label.name),
  ]
    .join(" ")
    .toLowerCase();

  return needle.split(/\s+/).every((part) => haystack.includes(part));
}

export function itemMatchesFilters(
  item: InboxItem,
  filters: InboxFilters,
): boolean {
  if (filters.unreadOnly && !item.unread) return false;
  if (filters.kinds !== "all" && item.kind !== filters.kinds) return false;
  if (filters.repo && item.repo !== filters.repo) return false;
  if (filters.query && !matchesQuery(item, filters.query)) return false;
  if (filters.recent !== "all") {
    const cutoff = Date.now() - Number(filters.recent) * 24 * 60 * 60 * 1000;
    if ((Date.parse(item.updatedAt) || 0) < cutoff) return false;
  }

  if (filters.scope === "looker") return item.sources.includes("looker");
  if (filters.scope === "merged") return item.merged;
  if (item.merged) return false;
  if (filters.scope === "all") return !isLookerOnly(item);
  if (filters.scope === "unread") return item.unread;
  return groupFor(item) === filters.scope;
}

export function filterItems(
  items: InboxItem[],
  filters: InboxFilters,
): InboxItem[] {
  return items.filter((item) => itemMatchesFilters(item, filters));
}

export function flattenGroups(groups: Group[]): InboxItem[] {
  return groups.flatMap((group) => group.items);
}

export function countUnread(items: InboxItem[]): number {
  return items.filter((item) => item.unread).length;
}

export function repositoryCounts(
  items: InboxItem[],
): Array<{ repo: string; count: number }> {
  const counts = new Map<string, number>();
  for (const item of items) {
    counts.set(item.repo, (counts.get(item.repo) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([repo, count]) => ({ repo, count }))
    .sort((left, right) => right.count - left.count || left.repo.localeCompare(right.repo));
}
