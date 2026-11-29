import type {
  ActivityResponse,
  AgentIntent,
  AppSettings,
  GitHubProfile,
  Comment,
  InboxItem,
  InboxResponse,
  ItemDetail,
  LinearCreatedIssue,
  LinearOptions,
  OpencodeSessionInfo,
  OpencodeStatus,
  RepoMapping,
} from "../shared/types";

export class ApiError extends Error {
  code?: string;
  hint?: string;

  constructor(message: string, code?: string, hint?: string) {
    super(message);
    this.code = code;
    this.hint = hint;
  }
}

async function json<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: {
      "content-type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
  const payload = (await response.json().catch(() => null)) as
    | (T & { error?: string; code?: string; hint?: string })
    | null;

  if (!response.ok) {
    throw new ApiError(
      payload?.error ?? `Request failed (${response.status})`,
      payload?.code,
      payload?.hint,
    );
  }
  return payload as T;
}

export function getInbox(force = false) {
  return json<InboxResponse>(`/api/inbox${force ? "?force=1" : ""}`);
}

export function getActivity() {
  return json<ActivityResponse>("/api/activity");
}

export function getUserProfile(login: string) {
  return json<GitHubProfile>(`/api/user/${encodeURIComponent(login)}`);
}

export interface LookerListResponse {
  items: InboxItem[];
  warnings: string[];
  repos: string[];
  manualIds: string[];
}

export function getLooker() {
  return json<LookerListResponse>("/api/looker");
}

export function loadAllLooker(repos: string[]) {
  return json<{ repos: string[] }>("/api/looker/load-all", {
    method: "POST",
    body: JSON.stringify({ repos }),
  });
}

export function unloadAllLooker() {
  return json<{ ok: boolean }>("/api/looker/all", { method: "DELETE" });
}

export interface StartupStatus {
  supported: boolean;
  enabled: boolean;
  path: string | null;
  error?: string;
}

export function getStartup() {
  return json<StartupStatus>("/api/startup");
}

export function setStartup(enabled: boolean) {
  return json<StartupStatus>("/api/startup", {
    method: "POST",
    body: JSON.stringify({ enabled }),
  });
}

export function getLinearOptions() {
  return json<LinearOptions>("/api/linear/options");
}

export function createLinearIssue(input: {
  title: string;
  description: string;
  teamId?: string;
  labelIds: string[];
  priority: number;
  stateId?: string;
  projectId?: string;
  assigneeId?: string;
}) {
  return json<{ issue: LinearCreatedIssue }>("/api/linear/issues", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function addLooker(reference: string) {
  return json<{ item: InboxItem }>("/api/looker", {
    method: "POST",
    body: JSON.stringify({ reference }),
  });
}

export function removeLooker(repo: string, number: number) {
  const params = new URLSearchParams({
    repo,
    number: String(number),
  });
  return json<{ ok: boolean }>(`/api/looker?${params}`, {
    method: "DELETE",
  });
}

export function getItem(repo: string, number: number, kind: "pr" | "issue") {
  const params = new URLSearchParams({
    repo,
    number: String(number),
    kind,
  });
  return json<ItemDetail>(`/api/item?${params}`);
}

export interface Health {
  ok: boolean;
  tokenSource: string | null;
  tokenError: string | null;
  opencode: OpencodeStatus;
  cwd: string;
}

export function getHealth() {
  return json<Health>("/api/health");
}

export interface SettingsResponse extends AppSettings {
  mappings: RepoMapping[];
}

export function getSettings() {
  return json<SettingsResponse>("/api/settings");
}

export function saveSettings(input: Partial<AppSettings>) {
  return json<SettingsResponse>("/api/settings", {
    method: "PUT",
    body: JSON.stringify(input),
  });
}

export function validateFolder(folder: string) {
  return json<{ valid: boolean; isGit: boolean; path: string }>(
    "/api/settings/validate",
    {
      method: "POST",
      body: JSON.stringify({ path: folder }),
    },
  );
}

export interface AutoMapResult {
  mapped: Array<{
    repo: string;
    path: string;
    via: "git remote" | "name" | "openCode";
  }>;
  unresolved: string[];
  scanned: number;
  root: string;
  session?: { id: string; webUrl: string } | null;
  agentError?: string | null;
}

export function autoMapFolders() {
  return json<AutoMapResult>("/api/mappings/auto", { method: "POST" });
}

export function getOpencodeStatus() {
  return json<OpencodeStatus>("/api/opencode/status");
}

export function startOpencode() {
  return json<OpencodeStatus>("/api/opencode/start", { method: "POST" });
}

export function createSession(input: { repo: string; title: string }) {
  return json<OpencodeSessionInfo>("/api/opencode/session", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function sendAgentPrompt(input: {
  sessionID: string;
  item?: InboxItem;
  comments?: Comment[];
  intent?: AgentIntent;
  question?: string;
  text?: string;
}) {
  return json<{ ok: boolean }>("/api/opencode/prompt", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function pairBrowser() {
  return json<{ link: string | null }>("/api/opencode/pair", {
    method: "POST",
  });
}
