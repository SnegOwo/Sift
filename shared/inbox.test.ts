import { describe, expect, it } from "vitest";
import type { InboxItem } from "./types";
import {
  countUnread,
  emptyFilters,
  filterItems,
  groupFor,
  groupItems,
  mergeItems,
  repositoryCounts,
  sortItems,
} from "./inbox";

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

describe("mergeItems", () => {
  it("deduplicates the same PR across sources and merges its metadata", () => {
    const work = item({
      sources: ["work"],
      flags: {
        authored: true,
        assigned: false,
        reviewRequested: false,
        reviewedByMe: false,
        mentioned: false,
        commented: false,
      },
      updatedAt: "2026-01-01T09:00:00Z",
      comments: 2,
      checkState: "SUCCESS",
    });
    const mention = item({
      sources: ["mentions"],
      updatedAt: "2026-01-02T11:30:00Z",
      comments: 7,
      checkState: "FAILURE",
      unread: true,
      notificationReason: "mention",
      flags: {
        authored: false,
        assigned: false,
        reviewRequested: false,
        reviewedByMe: false,
        mentioned: true,
        commented: true,
      },
      body: "A much longer description",
    } as Partial<InboxItem>);

    const merged = mergeItems([work, mention]);

    expect(merged).toHaveLength(1);
    expect(merged[0].sources).toEqual(["work", "mentions"]);
    expect(merged[0].flags.authored).toBe(true);
    expect(merged[0].flags.mentioned).toBe(true);
    expect(merged[0].comments).toBe(7);
    expect(merged[0].unread).toBe(true);
    expect(merged[0].updatedAt).toBe("2026-01-02T11:30:00Z");
    expect(merged[0].checkState).toBe("FAILURE");
    expect(merged[0].body).toBe("A much longer description");
  });

  it("keeps the stronger review decision and adds unique labels", () => {
    const first = item({
      reviewDecision: "APPROVED",
      labels: [{ name: "bug", color: "d73a4a" }],
    });
    const second = item({
      reviewDecision: "CHANGES_REQUESTED",
      labels: [
        { name: "bug", color: "d73a4a" },
        { name: "needs tests", color: "fbca04" },
      ],
    });

    const [merged] = mergeItems([first, second]);
    expect(merged.reviewDecision).toBe("CHANGES_REQUESTED");
    expect(merged.labels.map((label) => label.name)).toEqual(["bug", "needs tests"]);
  });
});

describe("groupFor", () => {
  it("puts review requests ahead of authored work", () => {
    expect(
      groupFor(
        item({
          flags: {
            authored: true,
            assigned: false,
            reviewRequested: true,
            reviewedByMe: false,
            mentioned: false,
            commented: false,
          },
        }),
      ),
    ).toBe("review");
  });

  it("groups assigned issues under work", () => {
    expect(
      groupFor(
        item({
          kind: "issue",
          flags: {
            authored: false,
            assigned: true,
            reviewRequested: false,
            reviewedByMe: false,
            mentioned: false,
            commented: false,
          },
        }),
      ),
    ).toBe("work");
  });

  it("falls back to mentions for ambient threads", () => {
    expect(
      groupFor(
        item({
          flags: {
            authored: false,
            assigned: false,
            reviewRequested: false,
            reviewedByMe: false,
            mentioned: true,
            commented: false,
          },
        }),
      ),
    ).toBe("mentions");
  });

  it("puts looked-at items in the looker group", () => {
    expect(
      groupFor(item({ sources: ["looker"], flags: { ...item().flags } })),
    ).toBe("looker");
  });
});

describe("groupItems and sorting", () => {
  it("groups items in review, work, mentions order and sorts unread first", () => {
    const review = item({ id: "acme/a#1", sources: ["review"], flags: { ...item().flags, reviewRequested: true } });
    const workOld = item({ id: "acme/a#2", sources: ["work"], flags: { ...item().flags, authored: true }, updatedAt: "2026-01-01T08:00:00Z" });
    const workNew = item({ id: "acme/a#3", sources: ["work"], flags: { ...item().flags, authored: true }, unread: true, updatedAt: "2026-01-03T08:00:00Z" });
    const mention = item({ id: "acme/a#4", sources: ["mentions"], flags: { ...item().flags, mentioned: true } });

    const groups = groupItems([mention, workOld, review, workNew]);

    expect(groups.map((group) => group.id)).toEqual([
      "review",
      "work",
      "mentions",
      "merged",
      "looker",
    ]);
    expect(groups[1].items.map((entry) => entry.id)).toEqual(["acme/a#3", "acme/a#2"]);
  });

  it("sorts by unread then recency without mutating the input", () => {
    const input = [
      item({ id: "acme/a#1", unread: false, updatedAt: "2026-01-03T00:00:00Z" }),
      item({ id: "acme/a#2", unread: true, updatedAt: "2026-01-01T00:00:00Z" }),
    ];
    const sorted = sortItems(input);
    expect(sorted[0].id).toBe("acme/a#2");
    expect(input[0].id).toBe("acme/a#1");
  });
});

describe("filters", () => {
  const items = [
    item({ id: "acme/widgets#1", repo: "acme/widgets", kind: "pr", unread: true, flags: { ...item().flags, authored: true } }),
    item({
      id: "acme/gadgets#2",
      repo: "acme/gadgets",
      number: 2,
      kind: "issue",
      title: "Crash on save",
      flags: { ...item().flags, assigned: true },
      labels: [{ name: "bug", color: "d73a4a" }],
    }),
  ];

  it("searches title, repo, number, author and labels", () => {
    expect(filterItems(items, { ...emptyFilters, query: "crash" })).toHaveLength(1);
    expect(filterItems(items, { ...emptyFilters, query: "acme/widgets" })).toHaveLength(1);
    expect(filterItems(items, { ...emptyFilters, query: "#2" })).toHaveLength(1);
    expect(filterItems(items, { ...emptyFilters, query: "bug" })).toHaveLength(1);
    expect(filterItems(items, { ...emptyFilters, query: "nothing" })).toHaveLength(0);
  });

  it("combines scope, kind, repo and unread filters", () => {
    expect(filterItems(items, { ...emptyFilters, scope: "work" })).toHaveLength(2);
    expect(filterItems(items, { ...emptyFilters, kinds: "issue" })).toHaveLength(1);
    expect(filterItems(items, { ...emptyFilters, repo: "acme/widgets" })).toHaveLength(1);
    expect(filterItems(items, { ...emptyFilters, unreadOnly: true })).toHaveLength(1);

    const withLooker = [
      ...items,
      item({ id: "acme/outside#9", repo: "acme/outside", sources: ["looker"] }),
    ];
    expect(filterItems(withLooker, { ...emptyFilters, scope: "looker" })).toHaveLength(1);
    expect(filterItems(withLooker, { ...emptyFilters, scope: "all" })).toHaveLength(
      items.length,
    );
  });

  it("keeps merged pull requests in their own scope", () => {
    const merged = item({
      id: "acme/widgets#2",
      number: 2,
      merged: true,
      mergedAt: "2026-01-02T10:00:00Z",
      sources: ["merged"],
      flags: { ...item().flags, authored: true },
    });

    expect(groupFor(merged)).toBe("merged");
    expect(filterItems([merged], { ...emptyFilters, scope: "merged" })).toHaveLength(1);
    expect(filterItems([merged], { ...emptyFilters, scope: "all" })).toHaveLength(0);
    expect(filterItems([merged], { ...emptyFilters, scope: "work" })).toHaveLength(0);
  });

  it("filters items by their last change date", () => {
    const fresh = item({
      id: "acme/widgets#3",
      updatedAt: new Date().toISOString(),
    });
    const old = item({
      id: "acme/widgets#4",
      updatedAt: new Date(Date.now() - 100 * 24 * 60 * 60 * 1000).toISOString(),
    });

    expect(filterItems([fresh, old], { ...emptyFilters, recent: "7" })).toHaveLength(1);
    expect(filterItems([fresh, old], { ...emptyFilters, recent: "90" })).toHaveLength(1);
    expect(filterItems([fresh, old], { ...emptyFilters, recent: "all" })).toHaveLength(2);
  });
});

describe("inbox counters", () => {
  it("counts unread items and repositories", () => {
    const items = [
      item({ id: "a#1", repo: "a", unread: true }),
      item({ id: "a#2", repo: "a" }),
      item({ id: "b#1", repo: "b", unread: true }),
    ];
    expect(countUnread(items)).toBe(2);
    expect(repositoryCounts(items)).toEqual([
      { repo: "a", count: 2 },
      { repo: "b", count: 1 },
    ]);
  });
});
