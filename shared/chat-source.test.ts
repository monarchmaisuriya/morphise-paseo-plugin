import { expect, it } from "vitest";
import { chatSource, sourceFromText } from "./chat-source";

it("reads a source from a title, the first clue in priority order winning", () => {
  expect(sourceFromText("Scan Slack message D0BE9D2KJG5")).toBe("slack");
  expect(sourceFromText("Scan PR #968 and Slack threads for next steps")).toBe("slack");
  expect(sourceFromText("Scan Jira PO-753 and write RCA")).toBe("jira");
  expect(sourceFromText("RCA for PO-757 from Jira scan")).toBe("jira");
  expect(sourceFromText("Pull top 5 issues from Notion Popups Work page")).toBe("notion");
  expect(sourceFromText("Review PR #5854 phone verification email cap fix")).toBe("pr_review");
  expect(sourceFromText("Scan Sentry issue 7896731788 and diagnose")).toBe("sentry");
  expect(sourceFromText("Scan Sentry issue from Slack thread C0BFF288V")).toBe("sentry");
  expect(sourceFromText("Scan branches and stage Klaviyo to Brevo migrations")).toBeNull();
  expect(sourceFromText(null)).toBeNull();
});

it("reads a source from a first message's links when the title has none", () => {
  expect(sourceFromText("look at https://sendinblue.slack.com/archives/C0BD6/p17969")).toBe("slack");
  expect(sourceFromText("see https://mailinblue.atlassian.net/browse/PO-761")).toBe("jira");
  expect(sourceFromText("https://www.notion.so/brevo/Popups-Work-1f2e")).toBe("notion");
  expect(sourceFromText("https://pushowl.sentry.io/issues/7896731788/?project=1")).toBe("sentry");
  expect(sourceFromText("review https://github.com/pushowl/pushowl-backend/pull/6040 please")).toBe("pr_review");
});

it("marks Botwise chats as bot runs, falls back to the first message, then to branch or plain chat", () => {
  expect(chatSource({ bot: true, title: "Scan Slack message", firstMessage: null, ownBranch: true })).toBe("bot");
  expect(chatSource({ bot: false, title: "Explain the recovery", firstMessage: "https://acme.slack.com/archives/C1/p2", ownBranch: false })).toBe("slack");
  expect(chatSource({ bot: false, title: "Stage Klaviyo to Brevo branches", firstMessage: "move the templates over", ownBranch: true })).toBe("branch");
  expect(chatSource({ bot: false, title: "Explain simply how the recovery will work", firstMessage: null, ownBranch: false })).toBe("chat");
});
