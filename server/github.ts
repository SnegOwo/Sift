import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type {
  ActivityDay,
  ActivityResponse,
  Comment,
  GitHubProfile,
  InboxItem,
  InboxResponse,
  InboxUser,
  InboxWarning,
  ItemDetail,
  ItemFlags,
  Label,
  SourceId,
} from "../shared/types";
import { mergeItems } from "../shared/inbox";
import { IS_PACKAGED } from "./env";
import { getStoredGithubToken } from "./vault";

const execFileAsync = promisify(execFile);
const API = "https://api.github.com";
const GRAPHQL = `${API}/graphql`;

let tokenCache: { token: string; source: string } | null = null;
let userCache: InboxUser | null = null;
const detailCache = new Map<string, { detail: ItemDetail; at: number }>();

export class GitHubError extends Error {
  code: string;
  hint?: string;

  constructor(code: string, message: string, hint?: string) {
    super(message);
    this.code = code;
    this.hint = hint;
  }
}

export function resetGitHubCache() {
  tokenCache = null;
  userCache = null;
  detailCache.clear();
  activityCache = null;
  lookerCache.clear();
  repoOpenCache.clear();
  userProfileCache.clear();
}

export async function getTokenInfo(): Promise<{ token: string; source: string }> {
  if (tokenCache) return tokenCache;

  const fromEnv = process.env.GITHUB_TOKEN?.trim() || process.env.GH_TOKEN?.trim();
  if (fromEnv) {
    tokenCache = { token: fromEnv, source: "environment" };
    return tokenCache;
  }

  const fromVault = await getStoredGithubToken();
  if (fromVault) {
    tokenCache = { token: fromVault, source: "Windows vault" };
    return tokenCache;
  }

  try {
    const { stdout } = await execFileAsync("gh", ["auth", "token"], {
      windowsHide: true,
      timeout: 10_000,
    });
    const token = stdout.trim();
    if (!token) throw new Error("empty token");
    tokenCache = { token, source: "gh CLI" };
    return tokenCache;
  } catch {
    throw new GitHubError(
      "token_missing",
      "No GitHub token is available.",
      IS_PACKAGED
        ? "Open Setup and add a GitHub token."
        : "Set GITHUB_TOKEN in .env, or run `gh auth login` so the app can read `gh auth token`.",
    );
  }
}

function classifyHttpError(status: number, body: string): GitHubError {
  if (status === 401) {
    return new GitHubError(
      "token_invalid",
      "GitHub rejected the token.",
      IS_PACKAGED
        ? "The token may have expired. Open Setup and replace it."
        : "The token may have expired. Run `gh auth login` or update GITHUB_TOKEN in .env.",
    );
  }
  if (status === 403 || status === 429) {
    if (/rate limit/i.test(body)) {
      return new GitHubError(
        "rate_limited",
        "GitHub's API rate limit has been reached.",
        "Wait a few minutes, then refresh. Search has its own limit of 30 requests per minute.",
      );
    }
    return new GitHubError(
      "forbidden",
      "GitHub denied this request.",
      "Check that the token has repo and notifications access.",
    );
  }
  if (status === 404) {
    return new GitHubError("not_found", "GitHub could not find that item.");
  }
  return new GitHubError(
    "github_error",
    `GitHub returned HTTP ${status}.`,
    body.slice(0, 240) || undefined,
  );
}

async function githubFetch(path: string, init?: RequestInit): Promise<Response> {
  const { token } = await getTokenInfo();
  const response = await fetch(path.startsWith("http") ? path : `${API}${path}`, {
    ...init,
    headers: {
      authorization: `bearer ${token}`,
      accept: "application/vnd.github+json",
      "x-github-api-version": "2022-11-28",
      "user-agent": "sift-local-inbox",
      ...(init?.headers ?? {}),
    },
    signal: AbortSignal.timeout(20_000),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw classifyHttpError(response.status, text);
  }
  return response;
}

const PR_FIELDS = `
  id
  number
  title
  url
  isDraft
  merged
  mergedAt
  updatedAt
  body
  author { login avatarUrl }
  repository { nameWithOwner }
  labels(first: 6) { nodes { name color } }
  comments { totalCount }
  reviewDecision
  reviewRequests(first: 1) { totalCount }
  reviews(last: 1) { nodes { state author { login } } }
  commits(last: 1) {
    nodes { commit { statusCheckRollup { state } } }
  }
`;

const ISSUE_FIELDS = `
  id
  number
  title
  url
  updatedAt
  body
  author { login avatarUrl }
  repository { nameWithOwner }
  labels(first: 6) { nodes { name color } }
  comments { totalCount }
`;

const BULK_PR_FIELDS = `
  __typename
  id
  number
  title
  url
  isDraft
  merged
  mergedAt
  updatedAt
  author { login avatarUrl }
  repository { nameWithOwner }
  labels(first: 6) { nodes { name color } }
  comments { totalCount }
  reviewDecision
  reviews(last: 1) { nodes { state author { login } } }
  commits(last: 1) {
    nodes { commit { statusCheckRollup { state } } }
  }
`;

const BULK_ISSUE_FIELDS = `
  __typename
  id
  number
  title
  url
  updatedAt
  author { login avatarUrl }
  repository { nameWithOwner }
  labels(first: 6) { nodes { name color } }
  comments { totalCount }
`;

const REPO_PRS_QUERY = `
  query RepoOpenPrs(
    $owner: String!
    $name: String!
    $first: Int!
    $after: String
  ) {
    repository(owner: $owner, name: $name) {
      pullRequests(
        states: [OPEN]
        first: $first
        after: $after
        orderBy: { field: UPDATED_AT, direction: DESC }
      ) {
        totalCount
        pageInfo { hasNextPage endCursor }
        nodes { ${BULK_PR_FIELDS} }
      }
    }
  }
`;

const REPO_ISSUES_QUERY = `
  query RepoOpenIssues(
    $owner: String!
    $name: String!
    $first: Int!
    $after: String
  ) {
    repository(owner: $owner, name: $name) {
      issues(
        states: [OPEN]
        first: $first
        after: $after
        orderBy: { field: UPDATED_AT, direction: DESC }
      ) {
        totalCount
        pageInfo { hasNextPage endCursor }
        nodes { ${BULK_ISSUE_FIELDS} }
      }
    }
  }
`;

const SEARCH_QUERY = `
  query Inbox(
    $review: String!
    $reviewed: String!
    $authored: String!
    $assigned: String!
    $mentions: String!
    $commented: String!
    $merged: String!
  ) {
    review: search(query: $review, type: ISSUE, first: 40) {
      nodes { __typename ... on PullRequest { ${PR_FIELDS} } }
    }
    reviewed: search(query: $reviewed, type: ISSUE, first: 20) {
      nodes { __typename ... on PullRequest { ${PR_FIELDS} } }
    }
    authored: search(query: $authored, type: ISSUE, first: 40) {
      nodes { __typename ... on PullRequest { ${PR_FIELDS} } }
    }
    assigned: search(query: $assigned, type: ISSUE, first: 40) {
      nodes { __typename ... on Issue { ${ISSUE_FIELDS} } }
    }
    mentions: search(query: $mentions, type: ISSUE, first: 40) {
      nodes {
        __typename
        ... on PullRequest { ${PR_FIELDS} }
        ... on Issue { ${ISSUE_FIELDS} }
      }
    }
    commented: search(query: $commented, type: ISSUE, first: 40) {
      nodes {
        __typename
        ... on PullRequest { ${PR_FIELDS} }
        ... on Issue { ${ISSUE_FIELDS} }
      }
    }
    merged: search(query: $merged, type: ISSUE, first: 100) {
      nodes { __typename ... on PullRequest { ${PR_FIELDS} } }
    }
  }
`;

interface GraphQLNode {
  __typename: "PullRequest" | "Issue";
  id: string;
  number: number;
  title: string;
  url: string;
  isDraft?: boolean;
  merged?: boolean;
  mergedAt?: string | null;
  updatedAt: string;
  body?: string | null;
  author?: { login: string; avatarUrl: string } | null;
  repository?: { nameWithOwner: string } | null;
  labels?: { nodes: Array<{ name: string; color: string }> };
  comments?: { totalCount: number };
  reviewDecision?: InboxItem["reviewDecision"];
  reviews?: { nodes: Array<{ state: string; author?: { login: string } | null }> };
  commits?: {
    nodes: Array<{
      commit: { statusCheckRollup: { state: InboxItem["checkState"] } | null };
    }>;
  };
}

interface SearchResult {
  nodes: Array<GraphQLNode | null>;
}

interface GraphQLPayload {
  data?: Record<string, SearchResult>;
  errors?: Array<{ message: string; type?: string }>;
}

const EMPTY_FLAGS = (): ItemFlags => ({
  authored: false,
  assigned: false,
  reviewRequested: false,
  reviewedByMe: false,
  mentioned: false,
  commented: false,
});

function nodeToItem(
  node: GraphQLNode,
  source: SourceId,
  overrides: Partial<ItemFlags> = {},
): InboxItem | null {
  const repo = node.repository?.nameWithOwner;
  if (!repo) return null;

  const labels: Label[] = (node.labels?.nodes ?? []).map((label) => ({
    name: label.name,
    color: label.color,
  }));

  return {
    id: `${repo}#${node.number}`,
    repo,
    number: node.number,
    kind: node.__typename === "PullRequest" ? "pr" : "issue",
    title: node.title,
    url: node.url,
    author: node.author?.login ?? "ghost",
    authorAvatar: node.author?.avatarUrl ?? null,
    body: node.body ?? "",
    labels,
    updatedAt: node.updatedAt,
    comments: node.comments?.totalCount ?? 0,
    isDraft: node.isDraft ?? false,
    merged: node.merged ?? false,
    mergedAt: node.mergedAt ?? null,
    reviewDecision: node.reviewDecision ?? null,
    checkState:
      node.commits?.nodes?.[0]?.commit?.statusCheckRollup?.state ?? null,
    sources: [source],
    unread: false,
    notificationReason: null,
    flags: { ...EMPTY_FLAGS(), ...overrides },
  };
}

async function searchGitHub(): Promise<{
  items: InboxItem[];
  warnings: InboxWarning[];
}> {
  const variables = {
    review: "is:open is:pr review-requested:@me archived:false",
    reviewed:
      "is:open is:pr reviewed-by:@me -author:@me -review:approved archived:false",
    authored: "is:open is:pr author:@me archived:false",
    assigned: "is:open is:issue assignee:@me archived:false",
    mentions: "is:open mentions:@me -author:@me archived:false",
    commented: "is:open commenter:@me -author:@me archived:false",
    merged:
      "is:merged is:pr author:@me archived:false sort:updated-desc",
  };

  const { token } = await getTokenInfo();
  const response = await fetch(GRAPHQL, {
    method: "POST",
    headers: {
      authorization: `bearer ${token}`,
      "content-type": "application/json",
      "user-agent": "sift-local-inbox",
    },
    body: JSON.stringify({ query: SEARCH_QUERY, variables }),
    signal: AbortSignal.timeout(25_000),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw classifyHttpError(response.status, text);
  }

  const payload = (await response.json()) as GraphQLPayload;
  const warnings: InboxWarning[] = [];

  if (!payload.data) {
    const message =
      payload.errors?.map((error) => error.message).join(" · ") ??
      "GitHub returned no data.";
    throw new GitHubError("graphql_error", "The GitHub search failed.", message);
  }

  for (const error of payload.errors ?? []) {
    warnings.push({ source: "search", message: error.message });
  }

  const items: InboxItem[] = [];
  const collect = (
    alias: string,
    source: SourceId,
    overrides: Partial<ItemFlags>,
  ) => {
    for (const node of payload.data?.[alias]?.nodes ?? []) {
      if (!node) continue;
      const item = nodeToItem(node, source, overrides);
      if (item) items.push(item);
    }
  };

  collect("review", "review", { reviewRequested: true });
  collect("reviewed", "review", { reviewedByMe: true });
  collect("authored", "work", { authored: true });
  collect("assigned", "work", { assigned: true });
  collect("mentions", "mentions", { mentioned: true });
  collect("commented", "mentions", { commented: true });
  collect("merged", "merged", { authored: true });

  return { items, warnings };
}

function flagsForNotificationReason(reason: string): Partial<ItemFlags> {
  switch (reason) {
    case "review_requested":
      return { reviewRequested: true };
    case "assign":
      return { assigned: true };
    case "author":
      return { authored: true };
    case "mention":
    case "team_mention":
      return { mentioned: true };
    case "comment":
      return { commented: true };
    default:
      return {};
  }
}

export interface NotificationThread {
  id: string;
  unread: boolean;
  reason: string;
  subject: {
    title: string;
    type: string;
    url: string | null;
  };
}

interface RestIssue {
  number: number;
  title: string;
  html_url: string;
  body: string | null;
  user: { login: string; avatar_url: string } | null;
  labels: Array<{ name: string; color: string }>;
  comments: number;
  updated_at: string;
  pull_request?: unknown;
}

export function notificationTarget(thread: NotificationThread) {
  const match = thread.subject.url?.match(
    /^https:\/\/api\.github\.com\/repos\/([^/]+\/[^/]+)\/(issues|pulls)\/(\d+)$/,
  );
  if (!match) return null;
  const type = thread.subject.type;
  if (type !== "PullRequest" && type !== "Issue") return null;
  return {
    repo: match[1],
    number: Number(match[3]),
    kind:
      match[2] === "pulls" || type === "PullRequest"
        ? ("pr" as const)
        : ("issue" as const),
  };
}

async function loadNotifications(
  existing: InboxItem[],
): Promise<{ items: InboxItem[]; warnings: InboxWarning[] }> {
  const warnings: InboxWarning[] = [];

  let threads: NotificationThread[];
  try {
    const response = await githubFetch("/notifications?all=false&per_page=30");
    threads = (await response.json()) as NotificationThread[];
  } catch (error) {
    if (error instanceof GitHubError) {
      warnings.push({
        source: "notifications",
        message:
          error.code === "forbidden"
            ? "Unread notifications need the `notifications` token scope. Everything else is still live."
            : `Unread notifications are unavailable: ${error.message}`,
      });
      return { items: [], warnings };
    }
    throw error;
  }

  const byId = new Map(existing.map((item) => [item.id, item]));
  const added: InboxItem[] = [];

  for (const thread of threads) {
    const target = notificationTarget(thread);
    if (!target) continue;
    const id = `${target.repo}#${target.number}`;
    const flags = flagsForNotificationReason(thread.reason);
    const existingItem = byId.get(id);

    if (existingItem) {
      existingItem.unread = true;
      existingItem.notificationReason = thread.reason;
      existingItem.sources = [
        ...new Set<SourceId>([...existingItem.sources, "notifications"]),
      ];
      existingItem.flags = {
        ...existingItem.flags,
        authored: existingItem.flags.authored || Boolean(flags.authored),
        assigned: existingItem.flags.assigned || Boolean(flags.assigned),
        reviewRequested:
          existingItem.flags.reviewRequested || Boolean(flags.reviewRequested),
        mentioned: existingItem.flags.mentioned || Boolean(flags.mentioned),
        commented: existingItem.flags.commented || Boolean(flags.commented),
      };
      continue;
    }

    try {
      const response = await githubFetch(
        `/repos/${target.repo}/issues/${target.number}`,
      );
      const issue = (await response.json()) as RestIssue;
      const kind = issue.pull_request ? "pr" : target.kind;
      const mergedAt =
        (issue.pull_request as { merged_at?: string | null } | undefined)
          ?.merged_at ?? null;
      const item: InboxItem = {
        id,
        repo: target.repo,
        number: issue.number,
        kind,
        title: issue.title,
        url: issue.html_url,
        author: issue.user?.login ?? "ghost",
        authorAvatar: issue.user?.avatar_url ?? null,
        body: issue.body ?? "",
        labels: issue.labels.map((label) => ({
          name: label.name,
          color: label.color,
        })),
        updatedAt: issue.updated_at,
        comments: issue.comments,
        isDraft: false,
        merged: Boolean(mergedAt),
        mergedAt,
        reviewDecision: null,
        checkState: null,
        sources: ["notifications"],
        unread: true,
        notificationReason: thread.reason,
        flags: { ...EMPTY_FLAGS(), ...flags },
      };
      added.push(item);
      byId.set(id, item);
    } catch (error) {
      if (error instanceof GitHubError && error.code === "not_found") continue;
      warnings.push({
        source: "notifications",
        message: `Could not load ${id}: ${
          error instanceof Error ? error.message : "unknown error"
        }`,
      });
    }
  }

  return { items: added, warnings };
}

export async function fetchUser(): Promise<InboxUser | null> {
  if (userCache) return userCache;
  try {
    const response = await githubFetch("/user");
    const user = (await response.json()) as {
      login: string;
      name: string | null;
      avatar_url: string;
      html_url: string;
    };
    userCache = {
      login: user.login,
      name: user.name,
      avatarUrl: user.avatar_url,
      htmlUrl: user.html_url,
    };
    return userCache;
  } catch {
    return null;
  }
}

let activityCache: { response: ActivityResponse; at: number } | null = null;

const ACTIVITY_QUERY = `
  query Activity($from: DateTime!, $to: DateTime!) {
    viewer {
      login
      contributionsCollection(from: $from, to: $to) {
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
              weekday
            }
          }
        }
      }
    }
  }
`;

interface ActivityPayload {
  data?: {
    viewer: {
      login: string;
      contributionsCollection: {
        contributionCalendar: {
          totalContributions: number;
          weeks: Array<{
            contributionDays: Array<{
              date: string;
              contributionCount: number;
              weekday: number;
            }>;
          }>;
        };
      };
    };
  };
  errors?: Array<{ message: string }>;
}

function activityLevel(
  count: number,
  thresholds: { one: number; two: number; three: number },
): ActivityDay["level"] {
  if (count <= 0) return 0;
  if (count <= thresholds.one) return 1;
  if (count <= thresholds.two) return 2;
  if (count <= thresholds.three) return 3;
  return 4;
}

export async function fetchActivity(): Promise<ActivityResponse> {
  if (activityCache && Date.now() - activityCache.at < 5 * 60_000) {
    return activityCache.response;
  }

  const to = new Date();
  const from = new Date(to);
  from.setUTCFullYear(to.getUTCFullYear() - 1);
  from.setUTCDate(from.getUTCDate() + 1);

  const { token } = await getTokenInfo();
  const response = await fetch(GRAPHQL, {
    method: "POST",
    headers: {
      authorization: `bearer ${token}`,
      "content-type": "application/json",
      "user-agent": "sift-local-inbox",
    },
    body: JSON.stringify({
      query: ACTIVITY_QUERY,
      variables: { from: from.toISOString(), to: to.toISOString() },
    }),
    signal: AbortSignal.timeout(20_000),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw classifyHttpError(response.status, text);
  }

  const payload = (await response.json()) as ActivityPayload;
  const calendar = payload.data?.viewer.contributionsCollection.contributionCalendar;
  if (!calendar) {
    throw new GitHubError(
      "graphql_error",
      "GitHub did not return contribution activity.",
      payload.errors?.map((error) => error.message).join(" · "),
    );
  }

  const days = calendar.weeks.flatMap((week) => week.contributionDays);
  const nonzero = days
    .map((day) => day.contributionCount)
    .filter((count) => count > 0)
    .sort((left, right) => left - right);
  const quantile = (value: number) =>
    nonzero[Math.min(nonzero.length - 1, Math.floor(nonzero.length * value))] ?? 0;
  const thresholds = {
    one: quantile(0.25),
    two: quantile(0.5),
    three: quantile(0.75),
  };

  const weeks = calendar.weeks.map((week) =>
    week.contributionDays.map((day) => ({
      date: day.date,
      count: day.contributionCount,
      weekday: day.weekday,
      level: activityLevel(day.contributionCount, thresholds),
    })),
  );

  const result: ActivityResponse = {
    login: payload.data?.viewer.login ?? null,
    total: calendar.totalContributions,
    weeks,
    from: from.toISOString(),
    to: to.toISOString(),
  };
  activityCache = { response: result, at: Date.now() };
  return result;
}

const lookerCache = new Map<string, { item: InboxItem; at: number }>();

export interface RepoOpenResult {
  items: InboxItem[];
  total: number;
  truncated: boolean;
}

const repoOpenCache = new Map<
  string,
  { result: RepoOpenResult; at: number }
>();

const LOOKER_QUERY = `
  query Looker($owner: String!, $name: String!, $number: Int!) {
    repository(owner: $owner, name: $name) {
      issueOrPullRequest(number: $number) {
        __typename
        ... on PullRequest { ${PR_FIELDS} }
        ... on Issue { ${ISSUE_FIELDS} }
      }
    }
  }
`;

interface LookerPayload {
  data?: {
    repository: {
      issueOrPullRequest: GraphQLNode | null;
    } | null;
  };
  errors?: Array<{ message: string }>;
}

export async function fetchLookerItem(
  repo: string,
  number: number,
): Promise<InboxItem> {
  const key = `${repo}#${number}`;
  const cached = lookerCache.get(key);
  if (cached && Date.now() - cached.at < 60_000) return cached.item;

  const [owner, name] = repo.split("/");
  const { token } = await getTokenInfo();
  const response = await fetch(GRAPHQL, {
    method: "POST",
    headers: {
      authorization: `bearer ${token}`,
      "content-type": "application/json",
      "user-agent": "sift-local-inbox",
    },
    body: JSON.stringify({
      query: LOOKER_QUERY,
      variables: { owner, name, number },
    }),
    signal: AbortSignal.timeout(25_000),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw classifyHttpError(response.status, text);
  }

  const payload = (await response.json()) as LookerPayload;
  const node = payload.data?.repository?.issueOrPullRequest;
  if (!node) {
    throw new GitHubError(
      "not_found",
      `GitHub could not find ${repo}#${number}.`,
      payload.errors?.map((error) => error.message).join(" · "),
    );
  }

  const item = nodeToItem(node, "looker");
  if (!item) {
    throw new GitHubError("not_found", `GitHub could not read ${repo}#${number}.`);
  }
  lookerCache.set(key, { item, at: Date.now() });
  return item;
}

interface RepoConnection {
  totalCount: number;
  pageInfo: { hasNextPage: boolean; endCursor: string | null };
  nodes: Array<GraphQLNode | null>;
}

interface RepoOpenPayload {
  data?: {
    repository: {
      pullRequests?: RepoConnection | null;
      issues?: RepoConnection | null;
    } | null;
  };
  errors?: Array<{ message: string }>;
}

async function fetchRepoOpenConnection(
  repo: string,
  kind: "pr" | "issue",
  limit: number,
): Promise<{ items: InboxItem[]; total: number }> {
  const [owner, name] = repo.split("/");
  const query = kind === "pr" ? REPO_PRS_QUERY : REPO_ISSUES_QUERY;
  const items: InboxItem[] = [];
  let total = 0;
  let after: string | null = null;
  let hasNext = true;

  while (hasNext && items.length < limit) {
    const first = Math.min(50, limit - items.length);
    const { token } = await getTokenInfo();
    const response = await fetch(GRAPHQL, {
      method: "POST",
      headers: {
        authorization: `bearer ${token}`,
        "content-type": "application/json",
        "user-agent": "sift-local-inbox",
      },
      body: JSON.stringify({
        query,
        variables: { owner, name, first, after },
      }),
      signal: AbortSignal.timeout(30_000),
    });

    if (!response.ok) {
      const text = await response.text().catch(() => "");
      throw classifyHttpError(response.status, text);
    }

    const payload = (await response.json()) as RepoOpenPayload;
    if (!payload.data?.repository) {
      throw new GitHubError(
        "not_found",
        `GitHub could not read ${repo}.`,
        payload.errors?.map((error) => error.message).join(" · "),
      );
    }

    const connection =
      kind === "pr"
        ? payload.data.repository.pullRequests
        : payload.data.repository.issues;
    if (!connection) break;

    total = connection.totalCount ?? total;
    for (const node of connection.nodes ?? []) {
      if (!node) continue;
      const item = nodeToItem(node, "looker");
      if (item) items.push(item);
    }

    const nextCursor = connection.pageInfo?.endCursor ?? null;
    hasNext = Boolean(connection.pageInfo?.hasNextPage && nextCursor);
    if (nextCursor === after) break;
    after = nextCursor;
  }

  return { items: items.slice(0, limit), total };
}

export async function fetchRepoOpenItems(
  repo: string,
  limit = 800,
): Promise<RepoOpenResult> {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) {
    throw new GitHubError("bad_repo", "That repository name is not valid.");
  }

  const cached = repoOpenCache.get(repo);
  if (cached && Date.now() - cached.at < 60_000) return cached.result;

  const [prs, issues] = await Promise.all([
    fetchRepoOpenConnection(repo, "pr", limit),
    fetchRepoOpenConnection(repo, "issue", limit),
  ]);

  const items = mergeItems([...prs.items, ...issues.items])
    .sort(
      (left, right) =>
        (Date.parse(right.updatedAt) || 0) - (Date.parse(left.updatedAt) || 0),
    )
    .slice(0, limit);
  const total = prs.total + issues.total;
  const result: RepoOpenResult = {
    items,
    total,
    truncated: total > items.length,
  };
  repoOpenCache.set(repo, { result, at: Date.now() });
  return result;
}

const userProfileCache = new Map<
  string,
  { profile: GitHubProfile; at: number }
>();

export async function fetchUserProfile(login: string): Promise<GitHubProfile> {
  const key = login.toLowerCase();
  if (!/^[a-z\d](?:[a-z\d-]{0,38})$/i.test(login)) {
    throw new GitHubError("bad_login", "That GitHub username is not valid.");
  }
  const cached = userProfileCache.get(key);
  if (cached && Date.now() - cached.at < 10 * 60_000) return cached.profile;

  const response = await githubFetch(`/users/${encodeURIComponent(login)}`);
  const user = (await response.json()) as {
    login: string;
    name: string | null;
    avatar_url: string;
    html_url: string;
    bio: string | null;
    company: string | null;
    location: string | null;
    blog: string | null;
    followers: number;
    following: number;
    public_repos: number;
    created_at: string;
  };
  const profile: GitHubProfile = {
    login: user.login,
    name: user.name,
    avatarUrl: user.avatar_url,
    htmlUrl: user.html_url,
    bio: user.bio,
    company: user.company,
    location: user.location,
    blog: user.blog,
    followers: user.followers,
    following: user.following,
    publicRepos: user.public_repos,
    createdAt: user.created_at,
  };
  userProfileCache.set(key, { profile, at: Date.now() });
  return profile;
}

let inboxCache: { response: InboxResponse; at: number } | null = null;

export async function fetchInbox(force = false): Promise<InboxResponse> {
  if (!force && inboxCache && Date.now() - inboxCache.at < 8_000) {
    return inboxCache.response;
  }

  const warnings: InboxWarning[] = [];
  const user = await fetchUser();
  let items: InboxItem[] = [];

  try {
    const search = await searchGitHub();
    items = search.items;
    warnings.push(...search.warnings);
  } catch (error) {
    if (error instanceof GitHubError) {
      return {
        items: [],
        user,
        fetchedAt: new Date().toISOString(),
        warnings,
        error: { code: error.code, message: error.message, hint: error.hint },
      };
    }
    throw error;
  }

  const notifications = await loadNotifications(items);
  warnings.push(...notifications.warnings);
  items = mergeItems([...items, ...notifications.items]);

  const response: InboxResponse = {
    items,
    user,
    fetchedAt: new Date().toISOString(),
    warnings,
  };
  inboxCache = { response, at: Date.now() };
  return response;
}

function bodyOf(value: unknown): string {
  return typeof value === "string" ? value : "";
}

export async function fetchItemDetail(
  repo: string,
  number: number,
  kind: "pr" | "issue",
): Promise<ItemDetail> {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) {
    throw new GitHubError("bad_repo", "That repository name is not valid.");
  }
  if (!Number.isInteger(number) || number <= 0) {
    throw new GitHubError("bad_number", "That issue number is not valid.");
  }

  const key = `${repo}#${number}`;
  const cached = detailCache.get(key);
  if (cached && Date.now() - cached.at < 60_000) return cached.detail;

  const issueResponse = await githubFetch(`/repos/${repo}/issues/${number}`);
  const issue = (await issueResponse.json()) as RestIssue & {
    state: string;
    created_at: string;
  };

  const commentsResponse = await githubFetch(
    `/repos/${repo}/issues/${number}/comments?per_page=30&sort=created&direction=desc`,
  );
  const comments = (await commentsResponse.json()) as Array<{
    id: number;
    body: string;
    created_at: string;
    user: { login: string; avatar_url: string } | null;
    author_association?: string;
  }>;

  const allComments: Comment[] = comments.map((comment) => ({
    id: `c-${comment.id}`,
    author: comment.user?.login ?? "ghost",
    authorAvatar: comment.user?.avatar_url ?? null,
    body: bodyOf(comment.body),
    createdAt: comment.created_at,
    association: comment.author_association ?? null,
    kind: "comment",
    state: null,
  }));

  if (kind === "pr" || issue.pull_request) {
    try {
      const reviewsResponse = await githubFetch(
        `/repos/${repo}/pulls/${number}/reviews?per_page=20`,
      );
      const reviews = (await reviewsResponse.json()) as Array<{
        id: number;
        body: string;
        state: string;
        submitted_at: string | null;
        user: { login: string; avatar_url: string } | null;
      }>;
      for (const review of reviews) {
        if (!bodyOf(review.body).trim()) continue;
        allComments.push({
          id: `r-${review.id}`,
          author: review.user?.login ?? "ghost",
          authorAvatar: review.user?.avatar_url ?? null,
          body: review.body,
          createdAt: review.submitted_at ?? new Date().toISOString(),
          association: null,
          kind: "review",
          state: review.state,
        });
      }
    } catch {
      // Reviews are a bonus; never fail the whole detail view for them.
    }

    try {
      const reviewCommentsResponse = await githubFetch(
        `/repos/${repo}/pulls/${number}/comments?per_page=30&sort=created&direction=desc`,
      );
      const reviewComments = (await reviewCommentsResponse.json()) as Array<{
        id: number;
        body: string;
        created_at: string;
        user: { login: string; avatar_url: string } | null;
        path?: string;
        line?: number | null;
      }>;
      for (const comment of reviewComments) {
        const location = comment.path
          ? `${comment.path}${comment.line ? `:${comment.line}` : ""}`
          : null;
        allComments.push({
          id: `rc-${comment.id}`,
          author: comment.user?.login ?? "ghost",
          authorAvatar: comment.user?.avatar_url ?? null,
          body: location
            ? `**${location}**\n\n${bodyOf(comment.body)}`
            : bodyOf(comment.body),
          createdAt: comment.created_at,
          association: null,
          kind: "comment",
          state: null,
        });
      }
    } catch {
      // Inline review comments are optional context.
    }
  }

  allComments.sort(
    (left, right) => Date.parse(left.createdAt) - Date.parse(right.createdAt),
  );

  const item: InboxItem = {
    id: key,
    repo,
    number,
    kind: issue.pull_request ? "pr" : kind,
    title: issue.title,
    url: issue.html_url,
    author: issue.user?.login ?? "ghost",
    authorAvatar: issue.user?.avatar_url ?? null,
    body: bodyOf(issue.body),
    labels: issue.labels.map((label) => ({
      name: label.name,
      color: label.color,
    })),
    updatedAt: issue.updated_at,
    comments: issue.comments,
    isDraft: false,
    merged: Boolean(
      (issue.pull_request as { merged_at?: string | null } | undefined)
        ?.merged_at,
    ),
    mergedAt:
      (issue.pull_request as { merged_at?: string | null } | undefined)
        ?.merged_at ?? null,
    reviewDecision: null,
    checkState: null,
    sources: [],
    unread: false,
    notificationReason: null,
    flags: { ...EMPTY_FLAGS() },
  };

  const detail: ItemDetail = {
    item,
    comments: allComments.slice(-16),
    fetchedAt: new Date().toISOString(),
  };
  detailCache.set(key, { detail, at: Date.now() });
  return detail;
}
