import { useEffect, useMemo, useState } from "react";
import type { InboxItem } from "../../shared/types";
import { primaryStatus, relativeTime } from "../lib/format";
import {
  IconChevronRight,
  IconSearch,
} from "./Icons";
import { ItemCard } from "./ItemCard";

export type LookerKind = "all" | "pr" | "issue";
export type LookerRecent = "all" | "7" | "30" | "90";

const LIMIT = 20;
const COLLAPSED_KEY = "sift.looker.collapsed.v1";

function loadCollapsed(): Set<string> {
  try {
    const parsed = JSON.parse(localStorage.getItem(COLLAPSED_KEY) ?? "[]");
    return new Set(Array.isArray(parsed) ? parsed.filter((v) => typeof v === "string") : []);
  } catch {
    return new Set();
  }
}

function projectTone(items: InboxItem[]): string {
  const tones = items.map((item) => primaryStatus(item).tone);
  if (tones.includes("bad")) return "bad";
  if (tones.includes("pending")) return "pending";
  if (tones.includes("ok")) return "ok";
  if (tones.includes("merged")) return "merged";
  return "idle";
}

interface Project {
  repo: string;
  items: InboxItem[];
  prs: InboxItem[];
  issues: InboxItem[];
  latest: string;
}

interface Props {
  items: InboxItem[];
  kinds: LookerKind;
  recent: LookerRecent;
  selectedId: string | null;
  manualIds: string[];
  loading?: boolean;
  onKinds: (kinds: LookerKind) => void;
  onRecent: (recent: LookerRecent) => void;
  onSelect: (item: InboxItem) => void;
  onRemove: (item: InboxItem) => void;
}

export function LookerList({
  items,
  kinds,
  recent,
  selectedId,
  manualIds,
  loading = false,
  onKinds,
  onRecent,
  onSelect,
  onRemove,
}: Props) {
  const [collapsed, setCollapsed] = useState<Set<string>>(() => loadCollapsed());
  const [fullSections, setFullSections] = useState<Set<string>>(new Set());

  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSED_KEY, JSON.stringify([...collapsed]));
    } catch {
      // Collapse state is a convenience only.
    }
  }, [collapsed]);

  const projects = useMemo<Project[]>(() => {
    const groups = new Map<string, InboxItem[]>();
    for (const item of items) {
      const current = groups.get(item.repo) ?? [];
      current.push(item);
      groups.set(item.repo, current);
    }

    return [...groups.entries()]
      .map(([repo, groupItems]) => {
        const sorted = [...groupItems].sort(
          (left, right) =>
            (Date.parse(right.updatedAt) || 0) -
            (Date.parse(left.updatedAt) || 0),
        );
        return {
          repo,
          items: sorted,
          prs: sorted.filter((item) => item.kind === "pr"),
          issues: sorted.filter((item) => item.kind === "issue"),
          latest: sorted[0]?.updatedAt ?? "",
        };
      })
      .sort(
        (left, right) =>
          (Date.parse(right.latest) || 0) - (Date.parse(left.latest) || 0),
      );
  }, [items]);

  const toggle = (key: string) => {
    setCollapsed((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const section = (project: Project, kind: "pr" | "issue") => {
    const rows = kind === "pr" ? project.prs : project.issues;
    if (rows.length === 0) return null;
    const key = `${project.repo}:${kind}`;
    const open = !collapsed.has(key);
    const allOpen = fullSections.has(key);
    const visible = allOpen ? rows : rows.slice(0, LIMIT);

    return (
      <div className="looker-section" key={key}>
        <button
          type="button"
          className="looker-section__head"
          aria-expanded={open}
          onClick={() => toggle(key)}
        >
          <IconChevronRight
            size={11}
            className="looker-chevron"
            data-open={open}
          />
          <span className="looker-section__dot" data-kind={kind} />
          <span>{kind === "pr" ? "Pull requests" : "Issues"}</span>
          <span className="looker-section__count mono">{rows.length}</span>
          <span className="looker-section__rule" />
        </button>

        {open ? (
          <div className="looker-rows">
            {visible.map((item, index) => (
              <ItemCard
                key={item.id}
                item={item}
                index={index}
                selected={selectedId === item.id}
                onSelect={onSelect}
                onRemove={
                  manualIds.includes(item.id) ? onRemove : undefined
                }
                showRepo={false}
              />
            ))}
            {rows.length > LIMIT ? (
              <div className="looker-more">
                <span className="looker-more__note mono">
                  {visible.length} of {rows.length}
                </span>
                <button
                  type="button"
                  className="button button--quiet button--small"
                  onClick={() =>
                    setFullSections((current) => {
                      const next = new Set(current);
                      if (next.has(key)) next.delete(key);
                      else next.add(key);
                      return next;
                    })
                  }
                >
                  {allOpen
                    ? `Show first ${LIMIT}`
                    : `Show all ${rows.length}`}
                </button>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    );
  };

  const allKeys = projects.flatMap((project) => [
    project.repo,
    `${project.repo}:pr`,
    `${project.repo}:issue`,
  ]);

  return (
    <div className="list-scroll looker-list" id="inbox-list">
      <div className="looker-toolbar">
        <div className="segmented" role="group" aria-label="Looker item type">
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
              data-active={kinds === value}
              onClick={() => onKinds(value)}
            >
              {label}
            </button>
          ))}
        </div>

        <select
          className="looker-select"
          value={recent}
          onChange={(event) => onRecent(event.target.value as LookerRecent)}
          aria-label="Looker recency"
        >
          <option value="all">All time</option>
          <option value="7">Last 7 days</option>
          <option value="30">Last 30 days</option>
          <option value="90">Last 90 days</option>
        </select>

        <span className="looker-toolbar__spacer" />
        <span className="looker-toolbar__count mono">
          {items.length} {items.length === 1 ? "item" : "items"}
        </span>
        <button
          type="button"
          className="text-button text-button--muted"
          onClick={() => setCollapsed(new Set())}
        >
          Expand
        </button>
        <button
          type="button"
          className="text-button text-button--muted"
          onClick={() => setCollapsed(new Set(allKeys))}
        >
          Collapse
        </button>
      </div>

      {loading && items.length === 0 ? (
        <div className="looker-loading-state" aria-busy="true">
          {Array.from({ length: 4 }, (_, index) => (
            <div className="looker-loading-row" key={index}>
              <span className="skeleton skeleton--line" style={{ width: 90 }} />
              <span className="skeleton skeleton--title" style={{ width: `${70 - index * 8}%` }} />
              <span className="skeleton skeleton--line" style={{ width: "42%" }} />
            </div>
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="looker-empty-state">
          <span className="looker-empty-state__icon">
            <IconSearch size={20} />
          </span>
          <p className="eyebrow">Looker</p>
          <h2>
            {recent === "all"
              ? "No looked items yet."
              : "Nothing recent in this window."}
          </h2>
          <p>
            {kinds === "all"
              ? "Add a PR or issue above, or use Load all open PRs & issues."
              : `No ${kinds === "pr" ? "pull requests" : "issues"} in this view.`}
          </p>
        </div>
      ) : (
        projects.map((project) => {
          const open = !collapsed.has(project.repo);
          return (
            <section className="looker-project" key={project.repo}>
              <button
                type="button"
                className="looker-project__head"
                aria-expanded={open}
                onClick={() => toggle(project.repo)}
              >
                <IconChevronRight
                  size={12}
                  className="looker-chevron"
                  data-open={open}
                />
                <span
                  className={`mini-dot mini-dot--${projectTone(project.items)}`}
                />
                <span className="looker-project__name mono">{project.repo}</span>
                <span className="looker-project__count mono">
                  {project.items.length}
                </span>
                <span className="looker-project__meta">
                  {project.prs.length} PR
                  {project.prs.length === 1 ? "" : "s"} ·{" "}
                  {project.issues.length} issue
                  {project.issues.length === 1 ? "" : "s"}
                </span>
                <span className="looker-project__rule" />
                <span className="looker-project__time mono">
                  {relativeTime(project.latest)}
                </span>
              </button>

              {open ? (
                <div className="looker-project__body">
                  {section(project, "pr")}
                  {section(project, "issue")}
                </div>
              ) : null}
            </section>
          );
        })
      )}
    </div>
  );
}
