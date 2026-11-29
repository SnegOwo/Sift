import { useEffect, useRef, useState } from "react";
import type { InboxItem } from "../../shared/types";
import { IconSearch } from "./Icons";
import { Spinner } from "./Primitives";

interface Props {
  onAdd: (reference: string) => Promise<InboxItem>;
  warnings: string[];
  loading: boolean;
  onLoadAll: () => void;
  onUnloadAll: () => void;
  bulkBusy: boolean;
  reposCount: number;
  canUnload: boolean;
}

export function LookerComposer({
  onAdd,
  warnings,
  loading,
  onLoadAll,
  onUnloadAll,
  bulkBusy,
  reposCount,
  canUnload,
}: Props) {
  const [reference, setReference] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmingUnload, setConfirmingUnload] = useState(false);
  const confirmTimer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (confirmTimer.current) window.clearTimeout(confirmTimer.current);
    },
    [],
  );

  function requestUnload() {
    if (confirmTimer.current) window.clearTimeout(confirmTimer.current);
    if (!confirmingUnload) {
      setConfirmingUnload(true);
      confirmTimer.current = window.setTimeout(
        () => setConfirmingUnload(false),
        3500,
      );
      return;
    }
    setConfirmingUnload(false);
    onUnloadAll();
  }

  async function submit() {
    const value = reference.trim();
    if (!value) return;
    setBusy(true);
    setError(null);
    try {
      await onAdd(value);
      setReference("");
    } catch (reason) {
      setError(
        reason instanceof Error
          ? reason.message
          : "That PR or issue could not be added.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="looker-composer" aria-label="Add to Looker">
      <form
        className="looker-composer__row"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <IconSearch size={14} />
        <input
          value={reference}
          onChange={(event) => setReference(event.target.value)}
          placeholder="Paste a PR/issue URL or owner/repo#123"
          aria-label="Add a PR or issue to Looker"
          spellCheck={false}
        />
        <button
          type="submit"
          className="button button--primary button--small"
          disabled={busy || !reference.trim()}
        >
          {busy ? <Spinner size={11} /> : null}
          {busy ? "Adding…" : "Add"}
        </button>
      </form>

      <div className="looker-composer__foot">
        <p className="looker-composer__hint">
          Add one item, or load every open PR and issue from your mapped
          projects. All time only removes the date filter.
        </p>
        <div className="looker-composer__actions">
          <button
            type="button"
            className="button button--quiet button--small"
            onClick={onLoadAll}
            disabled={bulkBusy || reposCount === 0}
            title={
              reposCount > 0
                ? `Load open PRs and issues from ${reposCount} project${reposCount === 1 ? "" : "s"}`
                : "Add a PR or issue, or map a repository in Settings first."
            }
          >
            {bulkBusy ? <Spinner size={11} /> : null}
            {bulkBusy ? "Loading open work…" : "Load all open PRs & issues"}
          </button>
          <button
            type="button"
            className="button button--quiet button--small"
            onClick={requestUnload}
            disabled={bulkBusy || !canUnload}
            title="Remove every item from Looker"
          >
            {confirmingUnload ? "Confirm unload" : "Unload all"}
          </button>
        </div>
      </div>

      {error ? <p className="form-error">{error}</p> : null}
      {!error && warnings.length > 0 ? (
        <p className="looker-composer__warning">{warnings.join(" · ")}</p>
      ) : null}
      {bulkBusy ? (
        <p className="looker-composer__loading">
          <Spinner size={11} /> Loading open PRs and issues. This can take a
          moment for large projects.
        </p>
      ) : loading ? (
        <p className="looker-composer__loading">
          <Spinner size={11} /> Loading looked items…
        </p>
      ) : null}
    </section>
  );
}
