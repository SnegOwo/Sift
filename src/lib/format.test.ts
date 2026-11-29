import { describe, expect, it } from "vitest";
import type { InboxItem } from "../../shared/types";
import { notificationSignal, primaryStatus } from "./format";

function item(overrides: Partial<InboxItem> = {}): InboxItem {
  return {
    id: "acme/widgets#1",
    repo: "acme/widgets",
    number: 1,
    kind: "pr",
    title: "Fix the widget",
    url: "https://github.com/acme/widgets/pull/1",
    author: "sneg",
    authorAvatar: null,
    body: "",
    labels: [],
    updatedAt: "2026-01-01T10:00:00Z",
    comments: 0,
    isDraft: false,
    merged: false,
    mergedAt: null,
    reviewDecision: null,
    checkState: null,
    sources: [],
    unread: false,
    notificationReason: null,
    flags: {
      authored: false,
      assigned: false,
      reviewRequested: false,
      reviewedByMe: false,
      mentioned: false,
      commented: false,
    },
    ...overrides,
  };
}

describe("notificationSignal", () => {
  it("flags an unread comment in red", () => {
    expect(
      notificationSignal(
        item({ unread: true, notificationReason: "comment" }),
      ),
    ).toEqual({ tone: "bad", label: "New comment" });
  });

  it("flags an unread mention in red", () => {
    expect(
      notificationSignal(
        item({ unread: true, notificationReason: "mention" }),
      ),
    ).toEqual({ tone: "bad", label: "Mentioned" });
  });

  it("marks an unread approved PR green", () => {
    expect(
      notificationSignal(
        item({ unread: true, reviewDecision: "APPROVED" }),
      ),
    ).toEqual({ tone: "ok", label: "Approved" });
  });

  it("lets a new comment win over an older approval", () => {
    expect(
      notificationSignal(
        item({
          unread: true,
          notificationReason: "comment",
          reviewDecision: "APPROVED",
        }),
      ),
    ).toEqual({ tone: "bad", label: "New comment" });
  });

  it("flags requested changes in red", () => {
    expect(
      notificationSignal(
        item({
          unread: true,
          notificationReason: "review_requested",
          reviewDecision: "CHANGES_REQUESTED",
        }),
      ),
    ).toEqual({ tone: "bad", label: "Changes requested" });
  });

  it("flags other unread notifications in red", () => {
    expect(
      notificationSignal(
        item({ unread: true, notificationReason: "review_requested" }),
      ),
    ).toEqual({ tone: "bad", label: "Review requested" });
    expect(
      notificationSignal(item({ unread: true, notificationReason: null })),
    ).toEqual({ tone: "bad", label: "Unread" });
  });

  it("stays quiet for a read approved PR", () => {
    expect(
      notificationSignal(item({ reviewDecision: "APPROVED" })),
    ).toBeNull();
    expect(notificationSignal(item())).toBeNull();
  });

  it("signals a merged PR as merged", () => {
    expect(
      notificationSignal(
        item({
          unread: true,
          merged: true,
          mergedAt: "2026-01-02T10:00:00Z",
          notificationReason: "state_change",
        }),
      ),
    ).toEqual({ tone: "ok", label: "Merged" });
    expect(
      primaryStatus(item({ merged: true, mergedAt: "2026-01-02T10:00:00Z" })),
    ).toEqual({ tone: "merged", label: "Merged" });
  });
});
