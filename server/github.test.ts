import { describe, expect, it } from "vitest";
import { notificationTarget, type NotificationThread } from "./github";

function thread(url: string, type = "PullRequest"): NotificationThread {
  return {
    id: "1",
    unread: true,
    reason: "review_requested",
    subject: {
      title: "A thread",
      type,
      url,
    },
  };
}

describe("notificationTarget", () => {
  it("maps a pull request notification URL to a PR", () => {
    expect(
      notificationTarget(
        thread("https://api.github.com/repos/acme/widgets/pulls/42"),
      ),
    ).toEqual({ repo: "acme/widgets", number: 42, kind: "pr" });
  });

  it("maps an issue notification URL to an issue", () => {
    expect(
      notificationTarget(
        thread("https://api.github.com/repos/acme/widgets/issues/7", "Issue"),
      ),
    ).toEqual({ repo: "acme/widgets", number: 7, kind: "issue" });
  });

  it("ignores non-issue thread types", () => {
    expect(
      notificationTarget(
        thread("https://api.github.com/repos/acme/widgets/pulls/42", "Commit"),
      ),
    ).toBeNull();
  });

  it("ignores unrelated notification URLs", () => {
    expect(
      notificationTarget(
        thread("https://api.github.com/repos/acme/widgets/releases/9"),
      ),
    ).toBeNull();
  });
});
