import { useEffect, useRef, useState } from "react";
import type { AgentIntent, Comment, InboxItem, OpencodeStatus } from "../../shared/types";
import type { AgentRun } from "../lib/agent";
import { reduceAgentEvent, runStatusLabel } from "../lib/agent";
import { IconChevronDown } from "./Icons";
import {
  createSession,
  pairBrowser,
  sendAgentPrompt,
  validateFolder,
} from "../api";
import {
  IconArrowUpRight,
  IconCode,
  IconCopy,
  IconFolder,
  IconGitPull,
  IconLayers,
  IconLoader,
  IconMessage,
  IconPlus,
  IconSend,
  IconTerminal,
} from "./Icons";
import type { PointerEvent as ReactPointerEvent } from "react";
import { Markdown } from "./Markdown";
import { Keycap, Spinner } from "./Primitives";

const AGENT_HEIGHT_KEY = "sift.agent.height.v1";

function loadAgentHeight(): number | null {
  try {
    const value = Number(localStorage.getItem(AGENT_HEIGHT_KEY));
    if (Number.isFinite(value) && value >= 150 && value <= 1_200) return value;
  } catch {
    // Resizing is a convenience only.
  }
  return null;
}

const INTENTS: Array<{
  id: AgentIntent;
  label: string;
  caption: string;
  icon: typeof IconLayers;
}> = [
  {
    id: "summarize",
    label: "Summarize",
    caption: "What changed and why",
    icon: IconLayers,
  },
  {
    id: "review",
    label: "Review the diff",
    caption: "Correctness, risk, tests",
    icon: IconGitPull,
  },
  {
    id: "reply",
    label: "Draft a reply",
    caption: "Text only, never posted",
    icon: IconMessage,
  },
  {
    id: "find-code",
    label: "Find the relevant code",
    caption: "Trace the call path",
    icon: IconCode,
  },
];

type RunUpdate = (updater: (previous: AgentRun) => AgentRun) => void;

interface Props {
  item: InboxItem;
  comments: Comment[];
  run?: AgentRun;
  mapping: string | null;
  opencode: OpencodeStatus;
  startingOpencode: boolean;
  askSignal: number;
  askForItem: string | null;
  onRun: RunUpdate;
  onStartOpencode: () => Promise<OpencodeStatus>;
  onSaveMapping: (repo: string, folder: string) => Promise<void>;
  onSettings: () => void;
}

export function AgentPanel({
  item,
  comments,
  run,
  mapping,
  opencode,
  startingOpencode,
  askSignal,
  askForItem,
  onRun,
  onStartOpencode,
  onSaveMapping,
  onSettings,
}: Props) {
  const [busy, setBusy] = useState(false);
  const [collapsed, setCollapsed] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [pathDraft, setPathDraft] = useState(mapping ?? "");
  const [savingPath, setSavingPath] = useState(false);
  const [followUp, setFollowUp] = useState("");
  const [customQuestion, setCustomQuestion] = useState("");
  const [copied, setCopied] = useState(false);
  const [authorizing, setAuthorizing] = useState(false);
  const [panelHeight, setPanelHeight] = useState<number | null>(loadAgentHeight);

  const panelRef = useRef<HTMLElement | null>(null);
  const messagesRef = useRef<HTMLDivElement | null>(null);
  const followUpRef = useRef<HTMLTextAreaElement | null>(null);
  const firstIntentRef = useRef<HTMLButtonElement | null>(null);
  const pathRef = useRef<HTMLInputElement | null>(null);
  const dragCleanup = useRef<(() => void) | null>(null);

  useEffect(
    () => () => {
      dragCleanup.current?.();
      document.body.classList.remove("is-resizing-agent");
    },
    [],
  );

  function beginResize(event: ReactPointerEvent<HTMLButtonElement>) {
    if (event.button !== 0 || collapsed) return;
    const panel = panelRef.current;
    if (!panel) return;

    event.preventDefault();
    const startY = event.clientY;
    const startHeight = panel.getBoundingClientRect().height;
    const parentHeight = panel.parentElement?.clientHeight ?? window.innerHeight;
    const maxHeight = Math.max(180, parentHeight - 96);
    let lastHeight = startHeight;
    let moved = false;

    document.body.classList.add("is-resizing-agent");

    const move = (pointer: PointerEvent) => {
      const next = Math.max(
        150,
        Math.min(maxHeight, startHeight + startY - pointer.clientY),
      );
      if (Math.abs(next - startHeight) > 2) moved = true;
      lastHeight = next;
      setPanelHeight(next);
    };

    const finish = () => {
      document.body.classList.remove("is-resizing-agent");
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", finish);
      window.removeEventListener("pointercancel", finish);
      dragCleanup.current = null;
      if (moved) {
        try {
          localStorage.setItem(AGENT_HEIGHT_KEY, String(Math.round(lastHeight)));
        } catch {
          // Ignore storage failures.
        }
      }
    };

    dragCleanup.current = finish;
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", finish);
    window.addEventListener("pointercancel", finish);
  }

  function resetHeight() {
    setPanelHeight(null);
    try {
      localStorage.removeItem(AGENT_HEIGHT_KEY);
    } catch {
      // Ignore storage failures.
    }
  }

  useEffect(() => {
    setPathDraft(mapping ?? "");
  }, [mapping]);

  useEffect(() => {
    const query = window.matchMedia("(max-width: 860px)");
    const onChange = () => {
      if (query.matches) setCollapsed(true);
    };
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    if (!run?.sessionID) return;
    const source = new EventSource(
      `/api/opencode/events?sessionID=${encodeURIComponent(run.sessionID)}&after=${run.lastSeq}`,
    );

    const handle = (raw: MessageEvent<string>) => {
      try {
        const event = JSON.parse(raw.data) as Parameters<typeof reduceAgentEvent>[1];
        onRun((previous) =>
          event.seq <= previous.lastSeq
            ? previous
            : reduceAgentEvent(previous, event),
        );
      } catch {
        // Ignore malformed frames; the stream keeps going.
      }
    };

    source.addEventListener("agent", handle as EventListener);
    return () => {
      source.removeEventListener("agent", handle as EventListener);
      source.close();
    };
    // Reconnect only when the session changes. Replays use lastSeq.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [run?.sessionID]);

  const lastText = run?.messages.at(-1)?.text ?? "";
  const messageCount = run?.messages.length ?? 0;

  useEffect(() => {
    const element = messagesRef.current;
    if (!element) return;
    const distance = element.scrollHeight - element.scrollTop - element.clientHeight;
    if (distance < 140) element.scrollTop = element.scrollHeight;
  }, [lastText, messageCount, run?.status]);

  useEffect(() => {
    if (!askSignal || askForItem !== item.id) return;
    setCollapsed(false);
    panelRef.current?.scrollIntoView({ block: "nearest", behavior: "smooth" });
    const target = run?.sessionID ? followUpRef.current : firstIntentRef.current;
    target?.focus({ preventScroll: true });
    if (!run?.sessionID && !mapping) {
      pathRef.current?.focus({ preventScroll: true });
    }
  }, [askSignal, askForItem, item.id, mapping, run?.sessionID]);

  const statusLabel =
    opencode.state === "ready"
      ? "OpenCode ready"
      : opencode.state === "starting" || startingOpencode
        ? "Starting OpenCode"
        : opencode.state === "error"
          ? "OpenCode unavailable"
          : "OpenCode is not running";

  const shortStatus =
    opencode.state === "ready"
      ? "ready"
      : opencode.state === "starting" || startingOpencode
        ? "starting"
        : opencode.state === "error"
          ? "unavailable"
          : "not running";

  const opencodeTone =
    opencode.state === "ready"
      ? "ok"
      : opencode.state === "error"
        ? "bad"
        : opencode.state === "starting" || startingOpencode
          ? "pending"
          : "idle";

  async function saveMapping() {
    const folder = pathDraft.trim();
    if (!folder) {
      setFormError("Paste the absolute path to the local checkout.");
      return;
    }
    setSavingPath(true);
    setFormError(null);
    try {
      const result = await validateFolder(folder);
      if (!result.valid || !result.isGit) {
        setFormError(
          "Pick the checkout root — the folder that contains .git.",
        );
        return;
      }
      await onSaveMapping(item.repo, folder);
    } catch (error) {
      setFormError(
        error instanceof Error ? error.message : "Could not save that folder.",
      );
    } finally {
      setSavingPath(false);
    }
  }

  async function start(intent: AgentIntent | null, question = "") {
    if (!mapping) {
      setFormError("Map this repository to a local folder first.");
      pathRef.current?.focus();
      return;
    }

    const custom = question.trim();
    setBusy(true);
    setFormError(null);
    if (custom) setCustomQuestion("");
    const intentLabel = custom
      ? custom
      : (INTENTS.find((entry) => entry.id === intent)?.label ?? "Ask OpenCode");

    onRun(() => ({
      itemId: item.id,
      sessionID: null,
      directory: mapping,
      webUrl: "",
      status: "starting",
      error: null,
      activity: null,
      lastSeq: 0,
      intent: intent ?? null,
      messages: [
        {
          id: `${item.id}-intent-${Date.now()}`,
          role: "user",
          text: intentLabel,
          at: Date.now(),
          intent: intent ?? undefined,
          done: true,
        },
      ],
    }));

    try {
      if (opencode.state !== "ready") {
        await onStartOpencode();
      }
      const session = await createSession({
        repo: item.repo,
        title: `${item.kind === "pr" ? "PR" : "Issue"} ${item.repo}#${item.number} · ${item.title}`.slice(
          0,
          120,
        ),
      });

      onRun((previous) => ({
        ...previous,
        sessionID: session.sessionID,
        directory: session.directory,
        webUrl: session.webUrl,
        status: "working",
        error: null,
        activity: "Reading the item…",
      }));

      await sendAgentPrompt({
        sessionID: session.sessionID,
        item,
        comments,
        ...(intent ? { intent } : {}),
        ...(custom ? { question: custom } : {}),
      });
    } catch (error) {
      onRun((previous) => ({
        ...previous,
        status: "error",
        error:
          error instanceof Error
            ? error.message
            : "OpenCode could not start this session.",
      }));
    } finally {
      setBusy(false);
    }
  }

  async function submitFollowUp() {
    const text = followUp.trim();
    if (!text || !run?.sessionID) return;
    setFollowUp("");
    onRun((previous) => ({
      ...previous,
      status: "working",
      error: null,
      activity: "Thinking…",
      messages: [
        ...previous.messages,
        {
          id: `${item.id}-followup-${Date.now()}`,
          role: "user",
          text,
          at: Date.now(),
          done: true,
        },
      ],
    }));
    try {
      await sendAgentPrompt({ sessionID: run.sessionID, text });
    } catch (error) {
      onRun((previous) => ({
        ...previous,
        status: "error",
        error:
          error instanceof Error ? error.message : "OpenCode rejected the prompt.",
      }));
    }
  }

  async function copySession() {
    if (!run?.sessionID) return;
    try {
      await navigator.clipboard.writeText(run.sessionID);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  async function authorizeBrowser() {
    const popup = window.open("about:blank", "_blank");
    setAuthorizing(true);
    try {
      const { link } = await pairBrowser();
      if (link && popup) {
        popup.location.href = link;
      } else {
        popup?.close();
      }
    } catch {
      popup?.close();
    } finally {
      setAuthorizing(false);
    }
  }

  function resetRun() {
    onRun(() => ({
      itemId: item.id,
      sessionID: null,
      directory: "",
      webUrl: "",
      messages: [],
      status: "idle",
      error: null,
      activity: null,
      lastSeq: 0,
      intent: null,
    }));
  }

  const hasRun = Boolean(run?.sessionID || run?.error || (run?.messages.length ?? 0));

  useEffect(() => {
    if (hasRun) setCollapsed(false);
  }, [hasRun]);

  return (
    <section
      className="agent-panel"
      ref={panelRef}
      aria-label="OpenCode agent"
      data-has-run={hasRun}
      data-collapsed={collapsed}
      data-resized={!collapsed && panelHeight !== null ? "true" : "false"}
      style={!collapsed && panelHeight !== null ? { height: panelHeight } : undefined}
    >
      {!collapsed ? (
        <button
          type="button"
          className="agent-resizer"
          onPointerDown={beginResize}
          onDoubleClick={resetHeight}
          aria-label="Resize OpenCode panel"
          title="Drag to resize · double-click to reset"
        />
      ) : null}
      <header className="agent-panel__head">
        <span className="agent-panel__mark">
          <IconTerminal size={15} />
        </span>
        <div className="agent-panel__heading">
          <span className="agent-panel__title">
            OpenCode
            <span className="agent-panel__tag">orchestrator</span>
          </span>
          <span className={`agent-panel__status agent-panel__status--${run?.status ?? opencodeTone}`}>
            <span className="agent-panel__status-dot" />
            {run ? runStatusLabel(run) : shortStatus}
          </span>
        </div>
        <div className="agent-panel__head-actions">
          {run?.sessionID ? (
            <>
              <button
                type="button"
                className="icon-button"
                onClick={copySession}
                title={copied ? "Copied" : "Copy session ID"}
              >
                <IconCopy size={13} />
              </button>
              {run.webUrl ? (
                <a
                  className="agent-link"
                  href={run.webUrl}
                  target="_blank"
                  rel="noreferrer"
                  title="Open this session in the OpenCode web UI"
                >
                  Open in OpenCode
                  <IconArrowUpRight size={12} />
                </a>
              ) : null}
            </>
          ) : null}
          {hasRun ? (
            <button
              type="button"
              className="icon-button"
              onClick={resetRun}
              title="Start a fresh request"
            >
              <IconPlus size={14} />
            </button>
          ) : null}
          <button
            type="button"
            className="icon-button agent-panel__toggle"
            onClick={() => setCollapsed((value) => !value)}
            aria-expanded={!collapsed}
            aria-label={collapsed ? "Expand agent panel" : "Collapse agent panel"}
            title={collapsed ? "Expand" : "Collapse"}
          >
            <IconChevronDown size={14} />
          </button>
        </div>
      </header>

      {!hasRun ? (
        <div className="agent-body">
          <p className="agent-intro">
            The orchestrator reads this repo's local checkout. Writes need
            approval.
          </p>

          {mapping ? (
            <div className="agent-folder">
              <IconFolder size={14} />
              <span className="agent-folder__label">Folder</span>
              <span className="agent-folder__path mono" title={mapping}>
                {mapping}
              </span>
              <button
                type="button"
                className="text-button text-button--muted"
                onClick={onSettings}
              >
                Change
              </button>
            </div>
          ) : (
            <div className="agent-map">
              <div className="agent-map__head">
                <IconFolder size={14} />
                <span>Map {item.repo} to a folder</span>
              </div>
              <p>
                Pick the repository root — the folder that contains{" "}
                <code>.git</code> — so OpenCode can read the real code and diff.
              </p>
              <div className="agent-map__form">
                <input
                  ref={pathRef}
                  className="input mono"
                  value={pathDraft}
                  onChange={(event) => setPathDraft(event.target.value)}
                  placeholder="/absolute/path/to/repo"
                  spellCheck={false}
                  aria-label={`Local folder for ${item.repo}`}
                />
                <button
                  type="button"
                  className="button button--quiet"
                  onClick={saveMapping}
                  disabled={savingPath || !pathDraft.trim()}
                >
                  {savingPath ? <Spinner size={12} /> : null}
                  Save
                </button>
              </div>
              {formError ? <p className="form-error">{formError}</p> : null}
            </div>
          )}

          <div className="intent-grid">
            {INTENTS.map(({ id, label, caption, icon: Icon }, index) => (
              <button
                key={id}
                ref={index === 0 ? firstIntentRef : undefined}
                type="button"
                className="intent"
                onClick={() => void start(id)}
                disabled={busy}
              >
                <span className="intent__icon">
                  <Icon size={16} />
                </span>
                <span className="intent__text">
                  <span className="intent__label">{label}</span>
                  <span className="intent__caption">{caption}</span>
                </span>
              </button>
            ))}
          </div>

          <form
            className="agent-custom"
            onSubmit={(event) => {
              event.preventDefault();
              void start(null, customQuestion);
            }}
          >
            <span className="agent-custom__label">Or ask your own</span>
            <div className="composer">
              <textarea
                className="composer__input"
                rows={2}
                value={customQuestion}
                onChange={(event) => setCustomQuestion(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Enter" && !event.shiftKey) {
                    event.preventDefault();
                    void start(null, customQuestion);
                  }
                }}
                placeholder="Ask anything about this item or repo…"
                aria-label="Ask OpenCode a custom question"
                disabled={busy}
              />
              <button
                type="submit"
                className="composer__send"
                disabled={busy || !customQuestion.trim()}
                aria-label="Ask custom question"
              >
                <IconSend size={15} />
              </button>
            </div>
          </form>

          {formError && mapping ? (
            <p className="form-error">{formError}</p>
          ) : null}

          <div className="agent-footnote">
            {opencode.state !== "ready" ? (
              <>
                <span className={`mini-dot mini-dot--${opencodeTone}`} />
                <span>{statusLabel}</span>
                <button
                  type="button"
                  className="text-button"
                  onClick={() => void onStartOpencode()}
                  disabled={startingOpencode}
                >
                  {startingOpencode ? <Spinner size={11} /> : null}
                  Start
                </button>
              </>
            ) : null}
            <span className="agent-footnote__spacer" />
            <span className="agent-footnote__note">Writes need approval</span>
          </div>
        </div>
      ) : (
        <div className="agent-session">
          <div className="agent-messages" ref={messagesRef}>
            {run?.messages.map((message) => {
              if (message.role === "user") {
                return (
                  <div className="msg msg--user" key={message.id}>
                    <span className="msg__label">
                      You
                      {message.intent ? (
                        <span className="msg__intent">{message.intent.replace("-", " ")}</span>
                      ) : null}
                    </span>
                    <p>{message.text}</p>
                  </div>
                );
              }
              if (message.role === "notice") {
                return (
                  <div className="msg msg--notice" key={message.id}>
                    <span className="msg__label">Permission</span>
                    <p>{message.text}</p>
                  </div>
                );
              }
              return (
                <div className="msg msg--assistant" key={message.id}>
                  <Markdown text={message.text} />
                  {!message.done ? <span className="typing-caret" /> : null}
                </div>
              );
            })}

            {run && (run.status === "working" || run.status === "starting") ? (
              <div className="thinking" role="status">
                <span className="thinking__bars">
                  <span />
                  <span />
                  <span />
                </span>
                <span>{run.activity || runStatusLabel(run)}</span>
              </div>
            ) : null}
          </div>

          {run?.error ? (
            <div className="agent-error" role="alert">
              <span className="agent-error__title">OpenCode needs a hand</span>
              <p>{run.error}</p>
              <div className="agent-error__actions">
                <button
                  type="button"
                  className="button button--quiet"
                  onClick={() => void onStartOpencode()}
                  disabled={startingOpencode}
                >
                  {startingOpencode ? <Spinner size={12} /> : <IconLoader size={12} />}
                  Start OpenCode
                </button>
                {run.webUrl ? (
                  <a
                    className="button button--quiet"
                    href={run.webUrl}
                    target="_blank"
                    rel="noreferrer"
                  >
                    Open session
                  </a>
                ) : null}
              </div>
            </div>
          ) : null}

          <div className="composer">
            <textarea
              ref={followUpRef}
              className="composer__input"
              rows={2}
              value={followUp}
              onChange={(event) => setFollowUp(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void submitFollowUp();
                }
              }}
              placeholder="Ask a follow-up…"
              aria-label="Ask OpenCode a follow-up"
            />
            <button
              type="button"
              className="composer__send"
              onClick={() => void submitFollowUp()}
              disabled={!followUp.trim() || !run?.sessionID}
              aria-label="Send follow-up"
            >
              <IconSend size={15} />
            </button>
          </div>
          <div className="agent-session__foot">
            <span className="mono agent-session__id" title={run?.sessionID ?? ""}>
              {run?.sessionID ? run.sessionID.slice(0, 12) : "…"}
            </span>
            {run?.webUrl ? (
              <a
                className="text-button text-button--muted"
                href={run.webUrl}
                target="_blank"
                rel="noreferrer"
              >
                Open in OpenCode
                <IconArrowUpRight size={11} />
              </a>
            ) : null}
            <button
              type="button"
              className="text-button text-button--muted"
              onClick={() => void authorizeBrowser()}
              disabled={authorizing}
              title="Create a one-time link that authorizes this browser with the local OpenCode service"
            >
              {authorizing ? <Spinner size={10} /> : null}
              Authorize browser
            </button>
            <span className="agent-session__spacer" />
            <span className="agent-session__hint">
              <Keycap>Enter</Keycap> send · <Keycap>Shift</Keycap>
              <Keycap>Enter</Keycap> newline
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
