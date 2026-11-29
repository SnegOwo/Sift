import type { AgentEvent, AgentIntent } from "../../shared/types";

export type AgentMessageRole = "user" | "assistant" | "notice";

export interface AgentMessage {
  id: string;
  role: AgentMessageRole;
  text: string;
  at: number;
  done?: boolean;
  intent?: AgentIntent;
}

export interface AgentRun {
  itemId: string;
  sessionID: string | null;
  directory: string;
  webUrl: string;
  messages: AgentMessage[];
  status: "starting" | "working" | "idle" | "error" | "permission";
  error: string | null;
  activity: string | null;
  lastSeq: number;
  intent: AgentIntent | null;
}

export function emptyRun(itemId: string): AgentRun {
  return {
    itemId,
    sessionID: null,
    directory: "",
    webUrl: "",
    messages: [],
    status: "starting",
    error: null,
    activity: null,
    lastSeq: 0,
    intent: null,
  };
}

export function reduceAgentEvent(run: AgentRun, event: AgentEvent): AgentRun {
  const next: AgentRun = {
    ...run,
    lastSeq: Math.max(run.lastSeq, event.seq),
  };

  switch (event.type) {
    case "text.started": {
      const last = next.messages.at(-1);
      if (last?.role === "assistant" && !last.done) return next;
      return {
        ...next,
        status: "working",
        error: null,
        messages: [
          ...next.messages,
          {
            id: `${next.itemId}-${event.seq}`,
            role: "assistant",
            text: "",
            at: Date.now(),
            done: false,
          },
        ],
      };
    }
    case "text.delta": {
      const messages = [...next.messages];
      const lastIndex = messages.length - 1;
      const last = messages[lastIndex];
      if (last?.role === "assistant" && !last.done) {
        messages[lastIndex] = { ...last, text: last.text + event.delta };
      } else {
        messages.push({
          id: `${next.itemId}-${event.seq}`,
          role: "assistant",
          text: event.delta,
          at: Date.now(),
          done: false,
        });
      }
      return { ...next, status: "working", error: null, messages };
    }
    case "text.ended": {
      const messages = [...next.messages];
      const lastIndex = messages.length - 1;
      const last = messages[lastIndex];
      if (last?.role === "assistant") {
        messages[lastIndex] = { ...last, done: true };
      }
      return { ...next, messages };
    }
    case "tool":
      return { ...next, status: "working", activity: event.label, error: null };
    case "status":
      if (event.status === "retry") {
        return { ...next, status: "working", activity: "Retrying…" };
      }
      if (event.status === "busy") {
        return { ...next, status: "working", activity: "Working…" };
      }
      return markIdle(next);
    case "idle":
      return markIdle(next);
    case "error":
      return {
        ...next,
        status: "error",
        activity: null,
        error: event.message,
        messages: markAssistantDone(next.messages),
      };
    case "permission":
      return {
        ...next,
        status: "permission",
        activity: null,
        messages: [
          ...markAssistantDone(next.messages),
          {
            id: `${next.itemId}-permission-${event.seq}`,
            role: "notice",
            text: event.message,
            at: Date.now(),
            done: true,
          },
        ],
      };
    case "reasoning.delta":
      return { ...next, status: "working" };
    case "reset":
      return {
        ...next,
        messages: next.messages.filter((message) => message.role === "user"),
        status: "working",
        activity: "Reconnecting…",
      };
    default:
      return next;
  }
}

function markAssistantDone(messages: AgentMessage[]): AgentMessage[] {
  return messages.map((message) =>
    message.role === "assistant" && !message.done
      ? { ...message, done: true }
      : message,
  );
}

function markIdle(run: AgentRun): AgentRun {
  const last = run.messages.at(-1);
  return {
    ...run,
    status: "idle",
    activity: null,
    messages:
      last?.role === "assistant" && !last.done
        ? [
            ...run.messages.slice(0, -1),
            { ...last, done: true },
          ]
        : run.messages,
  };
}

export function runStatusLabel(run: AgentRun): string {
  switch (run.status) {
    case "starting":
      return run.sessionID ? "Starting" : "Opening session";
    case "working":
      return run.activity || "Working";
    case "idle":
      return "Ready";
    case "error":
      return "Needs attention";
    case "permission":
      return "Waiting for permission";
    default:
      return "Ready";
  }
}
