import type { Group, InboxFilters } from "../../shared/inbox";
import type { InboxItem, InboxWarning } from "../../shared/types";
import { ItemCard } from "./ItemCard";
import { IconAlert, IconInbox, IconRefresh } from "./Icons";
import { Spinner } from "./Primitives";

interface Props {
  groups: Group[];
  allItems: InboxItem[];
  loading: boolean;
  refreshing: boolean;
  selectedId: string | null;
  filters: InboxFilters;
  removable?: boolean;
  onRemove?: (item: InboxItem) => void;
  onDismiss?: (item: InboxItem) => void;
  warnings: InboxWarning[];
  error?: { code: string; message: string; hint?: string };
  emptyEyebrow?: string;
  emptyTitle?: string;
  emptyCopy?: string;
  emptyActionLabel?: string;
  onEmptyAction?: () => void;
  onSelect: (item: InboxItem) => void;
  onRefresh: () => void;
  onClearFilters: () => void;
  onSettings: () => void;
}

function CardSkeleton() {
  return (
    <div className="item-card item-card--skeleton" aria-hidden="true">
      <div className="skeleton skeleton--line" style={{ width: "34%" }} />
      <div className="skeleton skeleton--title" style={{ width: "82%" }} />
      <div className="skeleton skeleton--line" style={{ width: "54%" }} />
      <div className="skeleton-row">
        <div className="skeleton skeleton--dot" />
        <div className="skeleton skeleton--pill" />
        <div className="skeleton skeleton--pill" style={{ width: 46 }} />
        <div className="skeleton skeleton--pill" style={{ width: 62, marginLeft: "auto" }} />
      </div>
    </div>
  );
}

export function ItemList({
  groups,
  allItems,
  loading,
  refreshing,
  selectedId,
  filters,
  removable,
  onRemove,
  onDismiss,
  warnings,
  error,
  emptyEyebrow,
  emptyTitle,
  emptyCopy,
  emptyActionLabel,
  onEmptyAction,
  onSelect,
  onRefresh,
  onClearFilters,
  onSettings,
}: Props) {
  if (loading) {
    return (
      <div className="list-scroll" aria-busy="true" aria-label="Loading inbox">
        <div className="group">
          <div className="group-head">
            <span className="skeleton skeleton--line" style={{ width: 118 }} />
          </div>
          {Array.from({ length: 3 }, (_, index) => (
            <CardSkeleton key={index} />
          ))}
        </div>
        <div className="group">
          <div className="group-head">
            <span className="skeleton skeleton--line" style={{ width: 92 }} />
          </div>
          <CardSkeleton />
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className="list-scroll">
        <div className="state-card state-card--error">
          <span className="state-card__icon state-card__icon--error">
            <IconAlert size={20} />
          </span>
          <p className="eyebrow">Connection</p>
          <h2>GitHub did not answer.</h2>
          <p className="state-card__copy">{error.message}</p>
          {error.hint ? <p className="state-card__hint">{error.hint}</p> : null}
          <div className="state-card__actions">
            <button className="button button--primary" type="button" onClick={onRefresh}>
              Try again
            </button>
            <button className="button button--quiet" type="button" onClick={onSettings}>
              Check settings
            </button>
          </div>
          <p className="state-card__code mono">{error.code}</p>
        </div>
      </div>
    );
  }

  if (allItems.length === 0) {
    return (
      <div className="list-scroll">
        <div className="state-card state-card--empty">
          <span className="state-card__icon state-card__icon--calm">
            <IconInbox size={22} />
          </span>
          <p className="eyebrow">Inbox zero</p>
          <h2>Nothing needs you right now.</h2>
          <p className="state-card__copy">
            Review requests, assigned issues, mentions and unread threads will
            collect here. Sift checks again on its own.
          </p>
          <div className="state-card__actions">
            <button
              className="button button--quiet"
              type="button"
              onClick={onRefresh}
              disabled={refreshing}
            >
              {refreshing ? <Spinner size={13} /> : <IconRefresh size={13} />}
              Refresh now
            </button>
          </div>
        </div>
      </div>
    );
  }

  const visibleCount = groups.reduce((sum, group) => sum + group.items.length, 0);

  if (visibleCount === 0) {
    return (
      <div className="list-scroll">
        <div className="state-card state-card--empty">
          <span className="state-card__icon state-card__icon--calm">
            <IconInbox size={22} />
          </span>
          <p className="eyebrow">{emptyEyebrow ?? "Filtered"}</p>
          <h2>{emptyTitle ?? "Nothing matches this view."}</h2>
          <p className="state-card__copy">
            {emptyCopy ??
              (filters.query
                ? `No item matches “${filters.query}”.`
                : "Try a wider source, another repository, or clear the filters.")}
          </p>
          <div className="state-card__actions">
            {emptyActionLabel ? (
              <button
                className="button button--quiet"
                type="button"
                onClick={onEmptyAction ?? onClearFilters}
              >
                {emptyActionLabel}
              </button>
            ) : null}
          </div>
        </div>
      </div>
    );
  }

  let flatIndex = 0;

  return (
    <div className="list-scroll" id="inbox-list">
      {warnings.length > 0 ? (
        <div className="notice" role="status">
          <IconAlert size={14} />
          <div>
            {warnings.map((warning) => (
              <p key={`${warning.source}-${warning.message}`}>{warning.message}</p>
            ))}
          </div>
        </div>
      ) : null}

      {groups
        .filter((group) => group.items.length > 0)
        .map((group) => (
          <section className="group" key={group.id} aria-labelledby={`group-${group.id}`}>
            <div className="group-head">
              <span className="group-head__dot" data-group={group.id} />
              <h2 id={`group-${group.id}`} className="group-head__title">
                {group.label}
              </h2>
              <span className="group-head__count mono">{group.items.length}</span>
              <span className="group-head__rule" />
            </div>
            <div className="group-items">
              {group.items.map((item) => {
                const index = flatIndex++;
                return (
                  <ItemCard
                    key={item.id}
                    item={item}
                    index={index}
                    selected={selectedId === item.id}
                    onSelect={onSelect}
                    onRemove={removable ? onRemove : undefined}
                    onDismiss={onDismiss}
                  />
                );
              })}
            </div>
          </section>
        ))}
    </div>
  );
}
