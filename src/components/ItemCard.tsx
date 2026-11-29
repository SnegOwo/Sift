import type { CSSProperties } from "react";
import type { InboxItem } from "../../shared/types";
import {
  compactNumber,
  notificationSignal,
  primaryStatus,
  relativeTime,
} from "../lib/format";
import { Avatar, StatusDot } from "./Primitives";
import { IconMerge, IconMessage, IconX } from "./Icons";

interface Props {
  item: InboxItem;
  index: number;
  selected: boolean;
  onSelect: (item: InboxItem) => void;
  onRemove?: (item: InboxItem) => void;
  onDismiss?: (item: InboxItem) => void;
  showRepo?: boolean;
}

export function ItemCard({
  item,
  index,
  selected,
  onSelect,
  onRemove,
  onDismiss,
  showRepo = true,
}: Props) {
  const status = primaryStatus(item);
  const signal = notificationSignal(item);
  const merged = item.merged;

  const style = {
    "--i": Math.min(index, 12),
  } as CSSProperties;

  return (
    <div
      className="item-card"
      style={style}
      role="button"
      tabIndex={0}
      data-item-id={item.id}
      data-selected={selected}
      data-unread={item.unread}
      data-signal={signal?.tone}
      aria-current={selected ? "true" : undefined}
      onClick={() => onSelect(item)}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onSelect(item);
        }
      }}
    >
      <div className="item-card__top">
        {showRepo ? (
          <span className="item-card__repo mono">{item.repo}</span>
        ) : null}
        <span className="item-card__number mono">#{item.number}</span>
        <span className="item-card__spacer" />
        {merged ? (
          <span className="merged-mark" title="Merged pull request">
            <IconMerge size={11} />
            Merged
          </span>
        ) : signal ? (
          <span
            className="signal-badge"
            data-tone={signal.tone}
            title={signal.label}
          >
            <span className="signal-badge__dot" />
            {signal.label}
          </span>
        ) : null}
        {onDismiss ? (
          <button
            type="button"
            className="item-card__remove"
            onClick={(event) => {
              event.stopPropagation();
              onDismiss(item);
            }}
            aria-label={`Hide ${item.repo}#${item.number} from Merged`}
            title="Hide from Merged"
          >
            <IconX size={11} />
          </button>
        ) : null}
        {onRemove ? (
          <button
            type="button"
            className="item-card__remove"
            onClick={(event) => {
              event.stopPropagation();
              onRemove(item);
            }}
            aria-label={`Remove ${item.repo}#${item.number} from Looker`}
            title="Remove from Looker"
          >
            <IconX size={11} />
          </button>
        ) : null}
      </div>

      <h3 className="item-card__title">{item.title}</h3>

      <div className="item-card__meta">
        <span className="item-card__author">
          <Avatar src={item.authorAvatar} name={item.author} size={15} />
          <span>{item.author}</span>
        </span>
        <span className="item-card__time mono" title={item.updatedAt}>
          {relativeTime(item.updatedAt)}
        </span>

        {item.labels[0] ? (
          <span className="row-tag" title={item.labels[0].name}>
            {item.labels[0].name}
          </span>
        ) : null}

        <span className="item-card__spacer" />

        {item.comments > 0 ? (
          <span className="item-card__comments mono" title={`${item.comments} comments`}>
            <IconMessage size={12} />
            {compactNumber(item.comments)}
          </span>
        ) : null}
        {merged ? null : <StatusDot tone={status.tone} label={status.label} />}
      </div>

    </div>
  );
}
