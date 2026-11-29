import type { MouseEvent } from "react";
import type {
  ActivityResponse,
  InboxUser,
  OpencodeStatus,
} from "../../shared/types";
import type { InboxFilters, InboxScope } from "../../shared/inbox";
import { compactNumber } from "../lib/format";
import { ActivityGraph } from "./ActivityGraph";
import {
  IconAt,
  IconBell,
  IconEye,
  IconGitPull,
  IconInbox,
  IconLinear,
  IconMerge,
  IconMoon,
  IconSearch,
  IconSettings,
  IconSun,
  IconX,
} from "./Icons";
import { Avatar, Spinner } from "./Primitives";

export interface RailCounts {
  all: number;
  review: number;
  work: number;
  mentions: number;
  merged: number;
  looker: number;
  unread: number;
}

interface Props {
  user: InboxUser | null;
  counts: RailCounts;
  filters: InboxFilters;
  repos: Array<{ repo: string; count: number }>;
  view: "inbox" | "settings";
  theme: "dark" | "light";
  opencode: OpencodeStatus;
  startingOpencode: boolean;
  activity: ActivityResponse | null;
  activityLoading: boolean;
  lastUpdated: string;
  refreshSeconds: number;
  notification: { tone: "bad" | "ok"; label: string } | null;
  onScope: (scope: InboxScope) => void;
  onFilters: (patch: Partial<InboxFilters>) => void;
  onSettings: () => void;
  onNewIssue: () => void;
  onInbox: () => void;
  onTheme: (event: MouseEvent<HTMLButtonElement>) => void;
  onStartOpencode: () => void;
  onClose?: () => void;
}

const NAV: Array<{
  id: InboxScope;
  label: string;
  icon: typeof IconInbox;
  count: keyof RailCounts;
  tone?: "review" | "merged";
}> = [
  { id: "all", label: "Inbox", icon: IconInbox, count: "all" },
  { id: "review", label: "Needs your review", icon: IconEye, count: "review", tone: "review" },
  { id: "work", label: "Your work", icon: IconGitPull, count: "work" },
  { id: "mentions", label: "Mentions", icon: IconAt, count: "mentions" },
  { id: "merged", label: "Merged", icon: IconMerge, count: "merged", tone: "merged" },
  { id: "looker", label: "Looker", icon: IconSearch, count: "looker" },
  { id: "unread", label: "Unread", icon: IconBell, count: "unread" },
];

function OpenCodeState({
  opencode,
  starting,
  onStart,
}: {
  opencode: OpencodeStatus;
  starting: boolean;
  onStart: () => void;
}) {
  const state = starting ? "starting" : opencode.state;
  const label =
    state === "ready"
      ? "Ready for handoff"
      : state === "starting"
        ? "Starting…"
        : state === "error"
          ? "Could not start"
          : "Not running";

  return (
    <div className="rail-opencode" data-state={state}>
      <div className="rail-opencode__head">
        <span className={`mini-dot mini-dot--${state === "ready" ? "ok" : state === "error" ? "bad" : "idle"}`} />
        <span>OpenCode</span>
      </div>
      <p className="rail-opencode__label">{label}</p>
      {state === "stopped" || state === "error" ? (
        <button
          className="text-button"
          type="button"
          onClick={onStart}
          disabled={starting}
        >
          {starting ? <Spinner size={12} /> : null}
          Start OpenCode
        </button>
      ) : null}
    </div>
  );
}

export function LeftRail({
  user,
  counts,
  filters,
  repos,
  view,
  theme,
  opencode,
  startingOpencode,
  activity,
  activityLoading,
  lastUpdated,
  refreshSeconds,
  notification,
  onScope,
  onFilters,
  onSettings,
  onNewIssue,
  onInbox,
  onTheme,
  onStartOpencode,
  onClose,
}: Props) {
  return (
    <aside className="rail" aria-label="Inbox navigation">
      <div className="rail__brand">
        <span className="rail__mark">
          <img src="/logo.png" alt="" />
        </span>
        <span className="rail__wordmark">
          Sift
          <span className="rail__wordmark-sub">GitHub inbox</span>
        </span>
        {onClose ? (
          <button
            className="icon-button rail__close"
            type="button"
            onClick={onClose}
            aria-label="Close navigation"
          >
            <IconX size={16} />
          </button>
        ) : null}
      </div>

      <nav className="rail__nav" aria-label="Sources">
        <p className="rail__eyebrow">Sources</p>
        {NAV.map(({ id, label, icon: Icon, count, tone }) => {
          const active = view === "inbox" && filters.scope === id;
          return (
            <button
              key={id}
              type="button"
              className="rail__nav-item"
              data-active={active}
              aria-current={active ? "page" : undefined}
              onClick={() => {
                onInbox();
                onScope(id);
              }}
            >
              <span className="rail__nav-icon" data-tone={tone}>
                <Icon size={15} />
              </span>
              <span className="rail__nav-label">{label}</span>
              {id === "all" && notification ? (
                <span
                  className="rail__nav-signal"
                  data-tone={notification.tone}
                  title={notification.label}
                  role="status"
                  aria-label={notification.label}
                >
                  <span className="rail__nav-signal__dot" />
                </span>
              ) : null}
              <span className="rail__nav-count mono">{counts[count]}</span>
            </button>
          );
        })}
      </nav>

      <div className="rail__divider" />

      <details className="rail-refine">
        <summary>
          <span>Filters</span>
          {filters.kinds !== "all" ||
          filters.repo ||
          filters.recent !== "all" ? (
            <span className="rail-refine__count mono">
              {Number(filters.kinds !== "all") +
                Number(Boolean(filters.repo)) +
                Number(filters.recent !== "all")}
            </span>
          ) : null}
        </summary>

        <section className="rail__filters" aria-label="Filters">
          <div className="segmented" role="group" aria-label="Item type">
            {(
              [
                ["all", "All"],
                ["pr", "PRs"],
                ["issue", "Issues"],
              ] as const
            ).map(([value, label]) => (
              <button
                key={value}
                type="button"
                data-active={filters.kinds === value}
                onClick={() => onFilters({ kinds: value })}
              >
                {label}
              </button>
            ))}
          </div>

          {filters.scope !== "looker" ? (
            <label className="rail-filter-field">
              <span>Changed</span>
              <select
                value={filters.recent}
                onChange={(event) =>
                  onFilters({
                    recent: event.target.value as InboxFilters["recent"],
                  })
                }
              >
                <option value="all">Any time</option>
                <option value="7">Last 7 days</option>
                <option value="30">Last 30 days</option>
                <option value="90">Last 90 days</option>
              </select>
            </label>
          ) : null}

          {repos.length > 0 ? (
            <div className="repo-filter">
              <div className="repo-filter__head">
                <span>Repositories</span>
                {filters.repo ? (
                  <button
                    type="button"
                    className="text-button text-button--muted"
                    onClick={() => onFilters({ repo: null })}
                  >
                    Clear
                  </button>
                ) : null}
              </div>
              <div className="repo-filter__list">
                {repos.slice(0, 6).map(({ repo, count }) => (
                  <button
                    key={repo}
                    type="button"
                    className="repo-filter__item"
                    data-active={filters.repo === repo}
                    onClick={() =>
                      onFilters({ repo: filters.repo === repo ? null : repo })
                    }
                    title={repo}
                  >
                    <span className="repo-filter__name mono">{repo}</span>
                    <span className="repo-filter__count mono">{count}</span>
                  </button>
                ))}
              </div>
            </div>
          ) : null}
        </section>
      </details>

      <div className="rail-activity">
        <div className="rail-activity__head">
          <span>Activity</span>
          {activity ? (
            <span className="rail-activity__total mono">
              {compactNumber(activity.total)}
            </span>
          ) : null}
        </div>
        <ActivityGraph
          weeks={activity?.weeks ?? []}
          total={activity?.total}
          login={activity?.login}
          compact
          loading={activityLoading}
          error={activity?.error}
        />
        <p className="rail-activity__foot">
          {activity?.login ? `@${activity.login} · ` : ""}last 20 weeks
        </p>
      </div>

      <div className="rail__spacer" />

      <OpenCodeState
        opencode={opencode}
        starting={startingOpencode}
        onStart={onStartOpencode}
      />

      <div className="rail-dither" aria-hidden="true" />

      <div className="rail__utility">
        <button
          type="button"
          className="rail__utility-button"
          onClick={onTheme}
          title={theme === "dark" ? "Switch to white theme" : "Switch to ink theme"}
        >
          {theme === "dark" ? <IconSun size={15} /> : <IconMoon size={15} />}
          <span>{theme === "dark" ? "White theme" : "Ink theme"}</span>
        </button>
        <button
          type="button"
          className="rail__utility-button"
          onClick={onNewIssue}
          title="Create a Linear issue (n)"
        >
          <IconLinear size={15} />
          <span>New issue</span>
        </button>
        <button
          type="button"
          className="rail__utility-button"
          data-active={view === "settings"}
          onClick={onSettings}
        >
          <IconSettings size={15} />
          <span>Settings</span>
        </button>
      </div>

      {user ? (
        <a
          className="rail__user"
          href={user.htmlUrl}
          target="_blank"
          rel="noreferrer"
          title="Open your GitHub profile"
        >
          <Avatar src={user.avatarUrl} name={user.login} size={22} />
          <span className="rail__user-text">
            <span className="rail__user-name">{user.name || user.login}</span>
            <span className="rail__user-login mono">@{user.login}</span>
          </span>
        </a>
      ) : null}

      <p className="rail__stamp">
        <span>updated</span>
        <span className="mono">{lastUpdated}</span>
        <span className="rail__stamp-sep">·</span>
        <span>every {refreshSeconds}s</span>
      </p>
    </aside>
  );
}
