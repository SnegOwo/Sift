import type { InboxItem } from "../../shared/types";

export function relativeTime(iso: string, now = Date.now()): string {
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return "—";
  const seconds = Math.max(0, Math.round((now - time) / 1000));
  if (seconds < 45) return "now";
  if (seconds < 60 * 60) return `${Math.floor(seconds / 60)}m`;
  if (seconds < 60 * 60 * 24) return `${Math.floor(seconds / 3600)}h`;
  if (seconds < 60 * 60 * 24 * 7) return `${Math.floor(seconds / 86400)}d`;
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
  }).format(new Date(time));
}

export function absoluteTime(iso: string): string {
  const time = Date.parse(iso);
  if (!Number.isFinite(time)) return "";
  return new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(time));
}

export function clockTime(value: number): string {
  return new Intl.DateTimeFormat(undefined, {
    hour: "numeric",
    minute: "2-digit",
  }).format(new Date(value));
}

export function compactNumber(value: number): string {
  return new Intl.NumberFormat(undefined, {
    notation: value > 999 ? "compact" : "standard",
    maximumFractionDigits: 1,
  }).format(value);
}

export function avatarFallback(name: string): string {
  return name.slice(0, 2).toUpperCase();
}

export function repoOwner(repo: string): string {
  return repo.split("/")[0] ?? repo;
}

export interface StatusBadge {
  tone: "ok" | "bad" | "pending" | "neutral" | "merged";
  label: string;
}

export function checkStatus(item: InboxItem): StatusBadge | null {
  if (item.kind === "issue") return { tone: "neutral", label: "Open" };
  if (item.isDraft) return { tone: "neutral", label: "Draft" };
  switch (item.checkState) {
    case "SUCCESS":
      return { tone: "ok", label: "Checks passed" };
    case "FAILURE":
    case "ERROR":
      return { tone: "bad", label: "Checks failing" };
    case "PENDING":
    case "EXPECTED":
      return { tone: "pending", label: "Checks running" };
    case "NEUTRAL":
      return { tone: "neutral", label: "Checks neutral" };
    default:
      return null;
  }
}

export function reviewStatus(item: InboxItem): StatusBadge | null {
  if (item.kind === "issue") return null;
  switch (item.reviewDecision) {
    case "APPROVED":
      return { tone: "ok", label: "Approved" };
    case "CHANGES_REQUESTED":
      return { tone: "bad", label: "Changes requested" };
    case "REVIEW_REQUIRED":
      return { tone: "pending", label: "Review required" };
    default:
      return null;
  }
}

/** The one status shown on a card: merged first, then review state, then checks. */
export function primaryStatus(item: InboxItem): StatusBadge {
  if (item.merged) return { tone: "merged", label: "Merged" };
  return (
    reviewStatus(item) ??
    checkStatus(item) ?? { tone: "neutral", label: "Open" }
  );
}

export function notificationLabel(reason: string | null): string {
  switch (reason) {
    case "review_requested":
      return "Review requested";
    case "mention":
      return "Mentioned";
    case "team_mention":
      return "Team mentioned";
    case "comment":
      return "New comment";
    case "assign":
      return "Assigned";
    case "author":
      return "Your thread";
    case "state_change":
      return "State changed";
    case "subscribed":
      return "Subscribed";
    case "ci_activity":
      return "CI activity";
    default:
      return "Unread";
  }
}

export type NotificationSignalTone = "ok" | "bad";

export interface NotificationSignal {
  tone: NotificationSignalTone;
  label: string;
}

/**
 * The bright badge on a row. Green means the PR was approved; red means the
 * item needs a look — a new comment, mention, review request, requested
 * changes, or any other unread notification.
 */
export function notificationSignal(item: InboxItem): NotificationSignal | null {
  if (!item.unread) return null;

  const reason = item.notificationReason;
  if (reason === "comment" || reason === "mention" || reason === "team_mention") {
    return {
      tone: "bad",
      label: reason === "comment" ? "New comment" : "Mentioned",
    };
  }

  if (item.merged) {
    return { tone: "ok", label: "Merged" };
  }

  if (item.kind === "pr" && item.reviewDecision === "APPROVED") {
    return { tone: "ok", label: "Approved" };
  }

  if (item.kind === "pr" && item.reviewDecision === "CHANGES_REQUESTED") {
    return { tone: "bad", label: "Changes requested" };
  }

  return { tone: "bad", label: notificationLabel(reason) };
}

export function truncate(value: string, length: number): string {
  if (value.length <= length) return value;
  return `${value.slice(0, length).trimEnd()}…`;
}
