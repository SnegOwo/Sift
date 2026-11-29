export type SourceId =
  | "review"
  | "work"
  | "mentions"
  | "notifications"
  | "merged"
  | "looker";

export type GroupId = "review" | "work" | "mentions" | "merged" | "looker";

export type ItemKind = "pr" | "issue";

export type CheckState =
  | "SUCCESS"
  | "FAILURE"
  | "ERROR"
  | "PENDING"
  | "EXPECTED"
  | "NEUTRAL"
  | null;

export type ReviewDecision =
  | "APPROVED"
  | "CHANGES_REQUESTED"
  | "REVIEW_REQUIRED"
  | null;

export interface Label {
  name: string;
  color: string;
}

export interface ItemFlags {
  authored: boolean;
  assigned: boolean;
  reviewRequested: boolean;
  reviewedByMe: boolean;
  mentioned: boolean;
  commented: boolean;
}

export interface InboxItem {
  id: string;
  repo: string;
  number: number;
  kind: ItemKind;
  title: string;
  url: string;
  author: string;
  authorAvatar: string | null;
  body: string;
  labels: Label[];
  updatedAt: string;
  comments: number;
  isDraft: boolean;
  merged: boolean;
  mergedAt: string | null;
  reviewDecision: ReviewDecision;
  checkState: CheckState;
  sources: SourceId[];
  unread: boolean;
  notificationReason: string | null;
  flags: ItemFlags;
}

export interface InboxUser {
  login: string;
  name: string | null;
  avatarUrl: string;
  htmlUrl: string;
}

export interface InboxWarning {
  source: string;
  message: string;
}

export interface GitHubProfile {
  login: string;
  name: string | null;
  avatarUrl: string;
  htmlUrl: string;
  bio: string | null;
  company: string | null;
  location: string | null;
  blog: string | null;
  followers: number;
  following: number;
  publicRepos: number;
  createdAt: string;
}

export interface InboxResponse {
  items: InboxItem[];
  user: InboxUser | null;
  fetchedAt: string;
  warnings: InboxWarning[];
  error?: {
    code: string;
    message: string;
    hint?: string;
  };
}

export interface Comment {
  id: string;
  author: string;
  authorAvatar: string | null;
  body: string;
  createdAt: string;
  association?: string | null;
  kind: "comment" | "review";
  state?: string | null;
}

export interface ItemDetail {
  item: InboxItem;
  comments: Comment[];
  fetchedAt: string;
}

export interface RepoMapping {
  repo: string;
  path: string;
  exists: boolean;
  isGit: boolean;
}

export interface LookedItem {
  repo: string;
  number: number;
  kind: "pr" | "issue";
  addedAt: string;
}

export interface AppSettings {
  repoMappings: Record<string, string>;
  refreshSeconds: number;
  lookedItems: LookedItem[];
  lookedRepos: string[];
}

export interface LinearTeam {
  id: string;
  key: string;
  name: string;
}

export interface LinearLabel {
  id: string;
  name: string;
  color: string;
}

export interface LinearState {
  id: string;
  name: string;
  type: string;
  color: string;
  position: number;
}

export interface LinearProject {
  id: string;
  name: string;
  state: string;
}

export interface LinearMember {
  id: string;
  name: string;
  displayName: string;
  email: string;
  avatarUrl?: string | null;
}

export interface LinearViewer {
  id: string;
  name: string;
  email: string;
}

export interface LinearOptions {
  configured: boolean;
  viewer: LinearViewer | null;
  teams: LinearTeam[];
  defaultTeamId: string | null;
  team: LinearTeam | null;
  labels: LinearLabel[];
  states: LinearState[];
  projects: LinearProject[];
  members: LinearMember[];
  error?: string;
}

export interface LinearCreatedIssue {
  id: string;
  identifier: string;
  title: string;
  url: string;
  teamKey: string;
  teamName: string;
  stateName: string | null;
}

export interface OpencodeStatus {
  state: "ready" | "stopped" | "starting" | "error";
  url?: string;
  version?: string;
  error?: string;
  startedAt?: number;
}

export interface ActivityDay {
  date: string;
  count: number;
  weekday: number;
  level: 0 | 1 | 2 | 3 | 4;
}

export interface ActivityResponse {
  login: string | null;
  total: number;
  weeks: ActivityDay[][];
  from: string;
  to: string;
  error?: string;
}

export interface OpencodeSessionInfo {
  sessionID: string;
  directory: string;
  webUrl: string;
  pairUrl?: string;
}

export type AgentIntent =
  | "summarize"
  | "review"
  | "reply"
  | "find-code";

export type AgentEvent =
  | { seq: number; type: "text.started" }
  | { seq: number; type: "text.delta"; delta: string }
  | { seq: number; type: "text.ended" }
  | { seq: number; type: "reasoning.delta"; delta: string }
  | { seq: number; type: "tool"; label: string }
  | { seq: number; type: "status"; status: "busy" | "idle" | "retry" }
  | { seq: number; type: "idle" }
  | { seq: number; type: "error"; message: string }
  | { seq: number; type: "permission"; message: string }
  | { seq: number; type: "reset" };
