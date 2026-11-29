import { useEffect, useMemo, useRef, useState } from "react";
import type {
  LinearCreatedIssue,
  LinearOptions,
} from "../../shared/types";
import { createLinearIssue, getLinearOptions } from "../api";
import { IconArrowUpRight, IconLinear, IconX } from "./Icons";
import { Spinner } from "./Primitives";

interface Prefill {
  title: string;
  description: string;
}

interface Props {
  open: boolean;
  prefill?: Prefill | null;
  onClose: () => void;
}

type TemplateId = "blank" | "bug" | "feature" | "improvement";

const TEMPLATES: Array<{
  id: TemplateId;
  label: string;
  labels: string[];
  description: string;
}> = [
  {
    id: "blank",
    label: "Blank",
    labels: [],
    description: "",
  },
  {
    id: "bug",
    label: "Bug",
    labels: ["Bug"],
    description:
      "## What happened\n\n\n\n## Expected\n\n\n\n## Steps to reproduce\n1. \n2. \n\n## Context\n\n",
  },
  {
    id: "feature",
    label: "Feature",
    labels: ["Feature"],
    description:
      "## Problem\n\n\n\n## Proposed solution\n\n\n\n## Notes\n\n",
  },
  {
    id: "improvement",
    label: "Improvement",
    labels: ["Improvement"],
    description:
      "## Current behaviour\n\n\n\n## Proposed change\n\n\n\n## Why it matters\n\n",
  },
];

const PRIORITIES = [
  { value: 0, label: "No priority" },
  { value: 1, label: "Urgent" },
  { value: 2, label: "High" },
  { value: 3, label: "Medium" },
  { value: 4, label: "Low" },
];

function templateDescription(template: TemplateId): string {
  return TEMPLATES.find((entry) => entry.id === template)?.description ?? "";
}

export function LinearIssueDialog({ open, prefill, onClose }: Props) {
  const [options, setOptions] = useState<LinearOptions | null>(null);
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [template, setTemplate] = useState<TemplateId>("blank");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [labels, setLabels] = useState<string[]>([]);
  const [priority, setPriority] = useState(0);
  const [stateId, setStateId] = useState("");
  const [projectId, setProjectId] = useState("");
  const [assigneeId, setAssigneeId] = useState("");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [created, setCreated] = useState<LinearCreatedIssue | null>(null);
  const titleRef = useRef<HTMLInputElement | null>(null);
  const descriptionRef = useRef<HTMLTextAreaElement | null>(null);

  const team = useMemo(
    () =>
      options?.teams.find((entry) => entry.key.toUpperCase() === "DEV") ??
      options?.team ??
      null,
    [options],
  );

  useEffect(() => {
    if (!open) return;
    setCreated(null);
    setCreateError(null);
    setTitle(prefill?.title ?? "");
    setDescription(prefill?.description ?? "");
    setTemplate("blank");
    setLabels([]);
    setPriority(0);
    setProjectId("");
    setLoadError(null);
    window.setTimeout(() => titleRef.current?.focus(), 60);
  }, [open, prefill]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setLoading(true);
    getLinearOptions()
      .then((result) => {
        if (cancelled) return;
        setOptions(result);
        setLoadError(result.error ?? null);
        const preferredState =
          result.states.find((state) => state.name === "Todo") ??
          result.states.find((state) => state.type === "unstarted") ??
          result.states[0];
        setStateId(preferredState?.id ?? "");
        setAssigneeId(result.viewer?.id ?? "");
        window.setTimeout(() => titleRef.current?.focus(), 50);
      })
      .catch((error: unknown) => {
        if (cancelled) return;
        setLoadError(
          error instanceof Error ? error.message : "Linear could not be loaded.",
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !creating) onClose();
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = previous;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, creating, onClose]);

  if (!open) return null;

  const unavailable =
    !options?.configured || Boolean(options && !options.team);

  function applyTemplate(next: TemplateId) {
    setTemplate(next);
    const entry = TEMPLATES.find((item) => item.id === next);
    if (!entry) return;
    const currentDescription = description.trim();
    const previousTemplateDescription = templateDescription(template).trim();
    if (!currentDescription || currentDescription === previousTemplateDescription) {
      setDescription(entry.description);
    }
    if (!options) return;
    const wanted = new Set(entry.labels);
    setLabels(
      options.labels
        .filter((label) => wanted.has(label.name))
        .map((label) => label.id),
    );
    window.setTimeout(() => {
      const textarea = descriptionRef.current;
      if (!textarea) return;
      textarea.focus();
      textarea.setSelectionRange(0, 0);
      textarea.scrollTop = 0;
    }, 30);
  }

  function toggleLabel(id: string) {
    setLabels((current) =>
      current.includes(id)
        ? current.filter((label) => label !== id)
        : [...current, id],
    );
  }

  async function submit() {
    if (!options?.configured || !title.trim() || creating) return;
    setCreating(true);
    setCreateError(null);
    try {
      const result = await createLinearIssue({
        title: title.trim(),
        description,
        teamId: team?.id,
        labelIds: labels,
        priority,
        stateId: stateId || undefined,
        projectId: projectId || undefined,
        assigneeId: assigneeId || undefined,
      });
      setCreated(result.issue);
    } catch (error) {
      setCreateError(
        error instanceof Error
          ? error.message
          : "Linear could not create the issue.",
      );
    } finally {
      setCreating(false);
    }
  }

  function createAnother() {
    setCreated(null);
    setTitle("");
    setDescription("");
    setTemplate("blank");
    setLabels([]);
    setPriority(0);
    setProjectId("");
    setCreateError(null);
    window.setTimeout(() => titleRef.current?.focus(), 40);
  }

  return (
    <div
      className="linear-overlay"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !creating) onClose();
      }}
    >
      <section
        className="linear-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="linear-dialog-title"
      >
        <header className="linear-dialog__head">
          <span className="linear-dialog__mark">
            <IconLinear size={17} />
          </span>
          <div className="linear-dialog__titles">
            <p className="eyebrow">Linear · Dev</p>
            <h2 id="linear-dialog-title">New issue</h2>
          </div>
          <button
            type="button"
            className="icon-button icon-button--bordered"
            onClick={onClose}
            aria-label="Close"
            disabled={creating}
          >
            <IconX size={15} />
          </button>
        </header>

        {created ? (
          <div className="linear-success">
            <span className="linear-success__mark">
              <IconLinear size={22} />
            </span>
            <p className="eyebrow">Created</p>
            <h3>{created.identifier}</h3>
            <p>{created.title}</p>
            <div className="linear-success__actions">
              <a
                className="button button--primary"
                href={created.url}
                target="_blank"
                rel="noreferrer"
              >
                Open in Linear
                <IconArrowUpRight size={13} />
              </a>
              <button type="button" className="button button--quiet" onClick={createAnother}>
                Create another
              </button>
              <button type="button" className="button button--quiet" onClick={onClose}>
                Close
              </button>
            </div>
          </div>
        ) : loading && !options ? (
          <div className="linear-loading">
            <Spinner size={16} />
            <span>Reading Linear teams and labels…</span>
          </div>
        ) : unavailable ? (
          <div className="linear-unavailable">
            <p className="eyebrow">Not configured</p>
            <h3>Connect Linear to create issues.</h3>
            <p>
              {loadError ??
                options?.error ??
                "Add LINEAR_API_KEY to .env. The key stays on the local server and is never sent to the browser."}
            </p>
            <p className="linear-unavailable__hint mono">
              LINEAR_API_KEY=lin_api_…
            </p>
          </div>
        ) : (
          <form
            className="linear-form"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            {loadError ? <p className="form-error">{loadError}</p> : null}

            <div className="linear-templates" role="group" aria-label="Issue template">
              {TEMPLATES.map((entry) => (
                <button
                  key={entry.id}
                  type="button"
                  className="linear-template"
                  data-active={template === entry.id}
                  onClick={() => applyTemplate(entry.id)}
                >
                  {entry.label}
                </button>
              ))}
              <span className="linear-templates__hint">
                Templates fill the description and labels.
              </span>
            </div>

            <label className="linear-field linear-field--title">
              <span>Title</span>
              <input
                ref={titleRef}
                value={title}
                onChange={(event) => setTitle(event.target.value)}
                placeholder="What should the Dev team build or fix?"
                maxLength={250}
                required
              />
            </label>

            <label className="linear-field">
              <span>Description</span>
              <textarea
                ref={descriptionRef}
                rows={10}
                value={description}
                onChange={(event) => setDescription(event.target.value)}
                placeholder="Markdown is supported."
              />
            </label>

            <div className="linear-labels">
              <span className="linear-field__label">Labels</span>
              <div className="linear-labels__row">
                {options.labels.map((label) => (
                  <button
                    key={label.id}
                    type="button"
                    className="linear-label"
                    data-active={labels.includes(label.id)}
                    onClick={() => toggleLabel(label.id)}
                  >
                    <span
                      className="linear-label__dot"
                      style={{ background: `#${label.color.replace(/^#/, "")}` }}
                    />
                    {label.name}
                  </button>
                ))}
                {options.labels.length === 0 ? (
                  <span className="linear-labels__empty">No labels in this team.</span>
                ) : null}
              </div>
            </div>

            <div className="linear-grid">
              <label className="linear-field">
                <span>Priority</span>
                <select
                  value={priority}
                  onChange={(event) => setPriority(Number(event.target.value))}
                >
                  {PRIORITIES.map((entry) => (
                    <option key={entry.value} value={entry.value}>
                      {entry.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="linear-field">
                <span>State</span>
                <select
                  value={stateId}
                  onChange={(event) => setStateId(event.target.value)}
                >
                  {options.states.map((state) => (
                    <option key={state.id} value={state.id}>
                      {state.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="linear-field">
                <span>Project</span>
                <select
                  value={projectId}
                  onChange={(event) => setProjectId(event.target.value)}
                >
                  <option value="">No project</option>
                  {options.projects.map((project) => (
                    <option key={project.id} value={project.id}>
                      {project.name}
                    </option>
                  ))}
                </select>
              </label>

              <label className="linear-field">
                <span>Assignee</span>
                <select
                  value={assigneeId}
                  onChange={(event) => setAssigneeId(event.target.value)}
                >
                  <option value="">Unassigned</option>
                  {options.members.map((member) => (
                    <option key={member.id} value={member.id}>
                      {member.displayName || member.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {createError ? <p className="form-error">{createError}</p> : null}

            <footer className="linear-form__foot">
              <span className="linear-team">
                <span className="linear-team__dot" />
                {team ? `${team.key} · ${team.name}` : "Dev team"}
              </span>
              <span className="linear-form__note">
                Creates a real Linear issue. Nothing is created until you press
                Create.
              </span>
              <span className="linear-form__spacer" />
              <button
                type="button"
                className="button button--quiet"
                onClick={onClose}
                disabled={creating}
              >
                Cancel
              </button>
              <button
                type="submit"
                className="button button--primary"
                disabled={creating || !title.trim()}
              >
                {creating ? <Spinner size={12} /> : null}
                {creating ? "Creating…" : "Create issue"}
              </button>
            </footer>
          </form>
        )}
      </section>
    </div>
  );
}
