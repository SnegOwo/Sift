import { useEffect, useRef, useState } from "react";
import type {
  Comment,
  InboxItem,
  ItemDetail,
  OpencodeStatus,
} from "../../shared/types";
import type { AgentRun } from "../lib/agent";
import { getItem } from "../api";
import {
  absoluteTime,
  checkStatus,
  notificationLabel,
  relativeTime,
  reviewStatus,
} from "../lib/format";
import { AgentPanel } from "./AgentPanel";
import {
  IconAlert,
  IconArrowUpRight,
  IconBell,
  IconLinear,
  IconTerminal,
  IconX,
} from "./Icons";
import { Avatar, StatusDot } from "./Primitives";
import { Markdown } from "./Markdown";
import { UserHoverCard } from "./UserHoverCard";

interface Props {
  item: InboxItem;
  mapping: string | null;
  run?: AgentRun;
  opencode: OpencodeStatus;
  startingOpencode: boolean;
  askSignal: number;
  askForItem: string | null;
  onClose: () => void;
  onAsk: () => void;
  onRun: (updater: (previous: AgentRun) => AgentRun) => void;
  onStartOpencode: () => Promise<OpencodeStatus>;
  onSaveMapping: (repo: string, folder: string) => Promise<void>;
  onSettings: () => void;
  onCreateIssue: (prefill: { title: string; description: string }) => void;
}

function CommentItem({ comment }: { comment: Comment }) {
  const [expanded, setExpanded] = useState(false);
  const long = comment.body.length > 620;
  const body = expanded || !long ? comment.body : `${comment.body.slice(0, 620)}…`;
  const review = comment.kind === "review" ? comment.state : null;

  return (
    <article className="comment">
      <div className="comment__rail">
        <Avatar src={comment.authorAvatar} name={comment.author} size={22} />
        <span className="comment__line" />
      </div>
      <div className="comment__body">
        <div className="comment__head">
          <UserHoverCard login={comment.author}>
            <span className="comment__author">{comment.author}</span>
          </UserHoverCard>
          {review ? (
            <span className="comment__review" data-state={review.toLowerCase()}>
              {review.toLowerCase().replace("_", " ")}
            </span>
          ) : null}
          {comment.association ? (
            <span className="comment__association">{comment.association.toLowerCase()}</span>
          ) : null}
          <span className="comment__time mono" title={absoluteTime(comment.createdAt)}>
            {relativeTime(comment.createdAt)}
          </span>
        </div>
        <Markdown text={body} className="markdown--comment" />
        {long ? (
          <button
            type="button"
            className="text-button text-button--muted"
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? "Show less" : "Show more"}
          </button>
        ) : null}
      </div>
    </article>
  );
}

function CommentSkeleton() {
  return (
    <div className="comment comment--skeleton" aria-hidden="true">
      <div className="comment__rail">
        <div className="skeleton skeleton--dot" />
      </div>
      <div className="comment__body">
        <div className="skeleton skeleton--line" style={{ width: 130 }} />
        <div className="skeleton skeleton--line" style={{ width: "88%" }} />
        <div className="skeleton skeleton--line" style={{ width: "64%" }} />
      </div>
    </div>
  );
}

export function DetailPane({
  item,
  mapping,
  run,
  opencode,
  startingOpencode,
  askSignal,
  askForItem,
  onClose,
  onAsk,
  onRun,
  onStartOpencode,
  onSaveMapping,
  onSettings,
  onCreateIssue,
}: Props) {
  const [detail, setDetail] = useState<ItemDetail | null>(null);
  const [loading, setLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [descriptionExpanded, setDescriptionExpanded] = useState(false);
  const cache = useRef(new Map<string, ItemDetail>());

  useEffect(() => {
    setDescriptionExpanded(false);
  }, [item.id]);

  useEffect(() => {
    let cancelled = false;
    const cacheKey = `${item.id}:${item.updatedAt}`;
    const cached = cache.current.get(cacheKey);
    if (cached) {
      setDetail(cached);
      setDetailError(null);
      setLoading(false);
      return;
    }

    setDetail(null);
    setLoading(true);
    setDetailError(null);
    getItem(item.repo, item.number, item.kind)
      .then((result) => {
        if (cancelled) return;
        cache.current.set(cacheKey, result);
        setDetail(result);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setDetailError(
          error instanceof Error ? error.message : "Could not load the discussion.",
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [item.id, item.kind, item.number, item.repo, item.updatedAt]);

  const body = detail?.item.body || item.body;
  const comments = detail?.comments ?? [];
  const longDescription = body.length > 620;
  const review = reviewStatus(item);
  const checks = checkStatus(item);

  return (
    <aside className="detail-pane" aria-label={`${item.repo} #${item.number}`}>
      <div className="detail-scroll">
        <div className="detail-topline">
          <span className="detail-repo mono">{item.repo}</span>
          <span className="detail-number mono">#{item.number}</span>
          <span className="kind-tag">{item.kind === "pr" ? "Pull request" : "Issue"}</span>
          <span className="detail-topline__spacer" />
          <a
            className="icon-button"
            href={item.url}
            target="_blank"
            rel="noreferrer"
            title="Open on GitHub"
            aria-label="Open on GitHub"
          >
            <IconArrowUpRight size={15} />
          </a>
          <button
            type="button"
            className="icon-button icon-button--bordered detail-close"
            onClick={onClose}
            aria-label="Close detail"
            title="Close (Esc) — or hold right-click and draw an L"
          >
            <IconX size={16} />
          </button>
        </div>

        <h2 className="detail-title">{item.title}</h2>

        <div className="detail-byline">
          <Avatar src={item.authorAvatar} name={item.author} size={20} />
          <span>
            <UserHoverCard login={item.author}>
              <span className="detail-byline__author">{item.author}</span>
            </UserHoverCard>
            <span className="detail-byline__verb">
              {item.kind === "pr" ? "opened this pull request" : "opened this issue"}
            </span>
          </span>
          <span className="detail-byline__time mono" title={absoluteTime(item.updatedAt)}>
            updated {relativeTime(item.updatedAt)}
          </span>
        </div>

        {item.unread && item.notificationReason ? (
          <div className="unread-banner">
            <IconBell size={13} />
            <span>Unread · {notificationLabel(item.notificationReason)}</span>
          </div>
        ) : null}

        <div className="detail-statuses">
          {item.merged ? <StatusDot tone="merged" label="Merged" /> : null}
          {review ? <StatusDot tone={review.tone} label={review.label} /> : null}
          {checks ? <StatusDot tone={checks.tone} label={checks.label} /> : null}
          {item.isDraft ? <StatusDot tone="neutral" label="Draft" /> : null}
        </div>

        <div className="detail-actions">
          <button className="button button--primary" type="button" onClick={onAsk}>
            <IconTerminal size={14} />
            Ask OpenCode
          </button>
          <button
            className="button button--quiet"
            type="button"
            onClick={() =>
              onCreateIssue({
                title: item.title,
                description: [
                  `${item.kind === "pr" ? "Pull request" : "Issue"}: ${item.url}`,
                  "",
                  body.trim().slice(0, 4_000) || "(No description.)",
                  "",
                  "---",
                  `From Sift · ${item.repo}#${item.number} · @${item.author}`,
                ].join("\n"),
              })
            }
            title="Create a Linear issue in the Dev team"
          >
            <IconLinear size={14} />
            Create Linear issue
          </button>
        </div>

        {item.labels.length > 0 ? (
          <div className="detail-labels">
            {item.labels.map((label) => (
              <span className="label label--detail" key={label.name}>
                <span
                  className="label__dot"
                  style={{ backgroundColor: `#${label.color}` }}
                />
                {label.name}
              </span>
            ))}
          </div>
        ) : null}

        <section className="detail-section" aria-labelledby="description-title">
          <div className="section-title">
            <h3 id="description-title">Description</h3>
            <span className="section-rule" />
          </div>
          {body.trim() ? (
            <>
              <div
                className={`description-body ${
                  longDescription && !descriptionExpanded ? "is-clamped" : ""
                }`}
              >
                <Markdown text={body} className="markdown--description" />
              </div>
              {longDescription ? (
                <button
                  type="button"
                  className="text-button text-button--muted"
                  onClick={() => setDescriptionExpanded((value) => !value)}
                >
                  {descriptionExpanded ? "Show less" : "Show full description"}
                </button>
              ) : null}
            </>
          ) : (
            <p className="muted-copy">No description was provided.</p>
          )}
        </section>

        {loading || detailError || comments.length > 0 ? (
          <section className="detail-section" aria-labelledby="activity-title">
            <div className="section-title">
              <h3 id="activity-title">Recent activity</h3>
              {!loading ? (
                <span className="section-count mono">{comments.length}</span>
              ) : null}
              <span className="section-rule" />
            </div>

            {loading ? (
              <>
                <CommentSkeleton />
                <CommentSkeleton />
              </>
            ) : detailError ? (
              <p className="detail-error">
                <IconAlert size={13} />
                {detailError}
              </p>
            ) : (
              comments.map((comment) => (
                <CommentItem key={comment.id} comment={comment} />
              ))
            )}
          </section>
        ) : null}
      </div>

      <AgentPanel
        key={item.id}
        item={item}
        comments={comments}
        run={run}
        mapping={mapping}
        opencode={opencode}
        startingOpencode={startingOpencode}
        askSignal={askSignal}
        askForItem={askForItem}
        onRun={onRun}
        onStartOpencode={onStartOpencode}
        onSaveMapping={onSaveMapping}
        onSettings={onSettings}
      />
    </aside>
  );
}
