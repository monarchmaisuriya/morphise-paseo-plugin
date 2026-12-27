import { describe, expect, it } from "vitest";
import { profileSchema } from "./profile";
import { chatTree, effectiveIndicator, listedChatKeys, listsChats, matchingTree, owningRowKey, readMark, rowShows, rowTitle, runningShownBelow, sectionTree, statusLine, visibleChats, workingShownOnActiveRow } from "./row-meta";

const view = (patch: Record<string, unknown> = {}) => profileSchema.parse({ sidebar: { view: patch } }).sidebar.view;

describe("rowShows", () => {
  it("shows the branch, project, time in status and every Paseo detail but added and removed lines", () => {
    expect(rowShows(view())).toEqual({ branch: true, project: true, diff: false, host: true, pullRequest: true, checks: true, services: true, labels: true, lastActivity: true });
  });
});

describe("rowTitle", () => {
  it("names the row by title, else name", () => {
    expect(rowTitle(view(), { name: "api1", title: "Fix login", branch: "fix/login" })).toBe("Fix login");
    expect(rowTitle(view(), { name: "api1", title: null, branch: "fix/login" })).toBe("api1");
  });
});

describe("statusLine", () => {
  it("leads with what needs the user, then what is running, then the latest chat", () => {
    expect(statusLine("needs_input", "Chat", "Row")).toEqual({ text: "Waiting for your permission", tone: "warning" });
    expect(statusLine("failed", "Chat", "Row")).toEqual({ text: "Failed", tone: "danger" });
    expect(statusLine("running", "Scan logs", "Row")).toEqual({ text: "Working · Scan logs", tone: "muted" });
    expect(statusLine("running", "Row", "Row")).toEqual({ text: "Working", tone: "muted" });
    expect(statusLine("done", "Scan logs", "Row")).toEqual({ text: "Scan logs", tone: "muted" });
    expect(statusLine("done", "Row", "Row")).toBeNull();
    expect(statusLine("attention", null, "Row")).toBeNull();
  });
  it("leaves out the latest chat when the row's chats are listed under it, so its title is not shown twice", () => {
    expect(statusLine("running", "Scan logs", "Row", true)).toEqual({ text: "Working", tone: "muted" });
    expect(statusLine("done", "Scan logs", "Row", true)).toBeNull();
    expect(statusLine("needs_input", "Scan logs", "Row", true)).toEqual({ text: "Waiting for your permission", tone: "warning" });
    expect(statusLine("failed", "Scan logs", "Row", true)).toEqual({ text: "Failed", tone: "danger" });
  });
});

describe("owningRowKey", () => {
  const tree = {
    top: [
      { key: "h:a", id: "a" },
      { key: "h:b", id: "b" },
    ],
    children: new Map([["a", [{ key: "h:s" }]]]),
  };

  it("is the open chat, or the chat an open sub-agent sits under when sub-agents show", () => {
    expect(owningRowKey(tree, "h:b", true)).toBe("h:b");
    expect(owningRowKey(tree, "h:s", true)).toBe("h:a");
  });

  it("is nothing when the open agent is not shown here, so the workspace keeps the highlight", () => {
    expect(owningRowKey(tree, "h:s", false)).toBeNull();
    expect(owningRowKey(tree, "h:z", true)).toBeNull();
    expect(owningRowKey(tree, null, true)).toBeNull();
  });
});

describe("visibleChats", () => {
  const refs = ["a", "b", "c", "d", "e", "f", "g"].map((key) => ({ key }));

  it("lists the latest few and counts the rest", () => {
    expect(visibleChats(refs, 5, false, null)).toEqual({ rows: refs.slice(0, 5), hidden: 2 });
    expect(visibleChats(refs, 5, true, null)).toEqual({ rows: refs, hidden: 0 });
    expect(visibleChats(refs.slice(0, 3), 5, false, null)).toEqual({ rows: refs.slice(0, 3), hidden: 0 });
  });

  it("keeps the open chat listed even past the limit", () => {
    expect(visibleChats(refs, 5, false, "g")).toEqual({ rows: [...refs.slice(0, 5), { key: "g" }], hidden: 1 });
    expect(visibleChats(refs, 5, false, "b").rows).toEqual(refs.slice(0, 5));
  });
});

describe("listedChatKeys and runningShownBelow", () => {
  const ref = (id: string) => ({ key: `h:${id}`, id });
  const tree = { top: [ref("a"), ref("b"), ref("c")], children: new Map([["a", [ref("s1"), ref("s2")]]]) };
  const listing = (patch: Partial<Parameters<typeof listedChatKeys>[2]> = {}) => ({ limit: 2, subLimit: 1, subAgents: true as boolean | "open", isExpanded: () => false, openKey: null, ...patch });

  it("lists the drawn chats and sub-agents, as the rows are drawn", () => {
    expect([...listedChatKeys("w", tree, listing())]).toEqual(["h:a", "h:s1", "h:b"]);
    expect([...listedChatKeys("w", tree, listing({ subAgents: false }))]).toEqual(["h:a", "h:b"]);
    expect([...listedChatKeys("w", tree, listing({ subAgents: "open", openKey: "h:s2" }))]).toEqual(["h:a", "h:s2", "h:b"]);
    expect([...listedChatKeys("w", tree, listing({ isExpanded: (key) => key === "chats:w" }))]).toContain("h:c");
  });

  it("hides a chat's only sub-agent when asked, even while it is open, and keeps two or more", () => {
    const lone = { top: [ref("a"), ref("b")], children: new Map([["a", [ref("s1")]], ["b", [ref("s2"), ref("s3")]]]) };
    expect([...listedChatKeys("w", lone, listing({ limit: 5, subLimit: 5 }))]).toEqual(["h:a", "h:s1", "h:b", "h:s2", "h:s3"]);
    expect([...listedChatKeys("w", lone, listing({ limit: 5, subLimit: 5, singleSubAgent: "hide", openKey: "h:s1" }))]).toEqual(["h:a", "h:b", "h:s2", "h:s3"]);
    expect([...listedChatKeys("w", lone, listing({ limit: 5, singleSubAgent: "hide", subAgents: "open", openKey: "h:s1" }))]).toEqual(["h:a", "h:b"]);
    // Its running work then shows on the chat row.
    expect(runningShownBelow([ref("s1")], listedChatKeys("w", lone, listing({ limit: 5, singleSubAgent: "hide" })))).toBe(false);
    // The open lone sub-agent's chat row holds the highlight.
    expect(owningRowKey(lone, "h:s1", true)).toBe("h:a");
    // A workspace's lone chat whose lone sub-agent is hidden lists nothing, under "hide" for both.
    expect(listsChats("hide", [ref("a")], new Map([["a", [ref("s1")]]]), listing({ singleSubAgent: "hide" }))).toBe(false);
  });

  it("lists a lone chat only when asked, or when its sub-agents would show", () => {
    const one = [ref("a")];
    expect(listsChats(undefined, one, new Map(), listing())).toBe(true);
    expect(listsChats("hide", one, new Map(), listing())).toBe(false);
    expect(listsChats("hide", one, new Map([["a", [ref("s1")]]]), listing())).toBe(true);
    expect(listsChats("hide", one, new Map([["a", [ref("s1")]]]), listing({ subAgents: false }))).toBe(false);
    expect(listsChats("hide", [ref("a"), ref("b")], new Map(), listing())).toBe(true);
    expect(listsChats("hide", [], new Map(), listing())).toBe(false);
  });

  it("leaves the pulse to the rows below only when every running chat is drawn there", () => {
    const listed = listedChatKeys("w", tree, listing());
    expect(runningShownBelow([ref("s1")], listed)).toBe(true);
    expect(runningShownBelow([ref("s1"), ref("c")], listed)).toBe(false);
    expect(runningShownBelow([], listed)).toBe(false);
  });
});

describe("working shown on the active nested row", () => {
  const a = { key: "local:a" }, b = { key: "local:b" };
  const visible = new Set([a.key, b.key]);
  it("hides duplicate work only while its sole working chat is selected and visible", () => {
    expect(workingShownOnActiveRow("running", [a], visible, a.key)).toBe(true);
    expect(workingShownOnActiveRow("waiting", [a], visible, a.key)).toBe(true);
    expect(workingShownOnActiveRow("running", [a], visible, b.key)).toBe(false);
    expect(workingShownOnActiveRow("running", [a], visible, null)).toBe(false);
    expect(workingShownOnActiveRow("running", [a], new Set(), a.key)).toBe(false);
    expect(workingShownOnActiveRow("running", [a, b], visible, a.key)).toBe(false);
    expect(workingShownOnActiveRow("running", [], visible, a.key)).toBe(false);
    expect(workingShownOnActiveRow("running", [a], visible, "remote:a")).toBe(false);
  });
  it("never hides permission, error, or unread status", () => {
    for (const state of ["needs_input", "failed", "attention", "done"] as const) expect(workingShownOnActiveRow(state, [a], visible, a.key)).toBe(false);
  });
});

describe("chatTree", () => {
  const ref = (id: string) => ({ key: `h:${id}`, id });
  const parents = new Map<string, string | null>([
    ["a", null],
    ["s1", "a"],
    ["s2", "s1"],
    ["o", "gone"],
    ["b", null],
  ]);

  it("nests sub-agents, deeper ones too, under their top-level chat, in list order", () => {
    const { top, children } = chatTree([ref("s2"), ref("a"), ref("o"), ref("s1"), ref("b")], parents);
    expect(top.map((item) => item.id)).toEqual(["a", "o", "b"]);
    expect(children.get("a")?.map((item) => item.id)).toEqual(["s2", "s1"]);
  });

  it("puts a sub-agent whose parent is not listed at the top level", () => {
    expect(chatTree([ref("o")], parents).top.map((item) => item.id)).toEqual(["o"]);
  });

  it("stops on a parent loop and still lists each chat once", () => {
    const loop = new Map<string, string | null>([["x", "y"], ["y", "x"]]);
    const { top, children } = chatTree([ref("x"), ref("y")], loop);
    expect(top.length + [...children.values()].flat().length).toBe(2);
  });
});

describe("matchingTree", () => {
  const ref = (id: string) => ({ key: `h:${id}`, id });
  const tree = { top: [ref("a"), ref("b"), ref("c")], children: new Map([["a", [ref("a1"), ref("a2")]], ["b", [ref("b1")]]]) };
  const kept = (...ids: string[]) => {
    const { top, children } = matchingTree(tree, new Set(ids.map((id) => `h:${id}`)));
    return { top: top.map((item) => item.id), children: Object.fromEntries([...children].map(([id, subs]) => [id, subs.map((item) => item.id)])) };
  };

  it("keeps matching chats and, under them, only matching sub-agents", () => {
    expect(kept("a", "a2", "c")).toEqual({ top: ["a", "c"], children: { a: ["a2"] } });
  });

  it("keeps a chat that does not match while one of its sub-agents does", () => {
    expect(kept("b1")).toEqual({ top: ["b"], children: { b: ["b1"] } });
  });

  it("is empty when nothing matches", () => {
    expect(kept()).toEqual({ top: [], children: {} });
  });
});

describe("marks", () => {
  const entered = "2026-11-12T09:00:00Z";

  it("reads only well-formed marks", () => {
    expect(readMark({ kind: "done", at: "2026-11-12T10:00:00Z", since: entered })).toEqual({ kind: "done", at: "2026-11-12T10:00:00Z", since: entered });
    expect(readMark({ kind: "done", at: "2026-11-12T10:00:00Z", since: null })).toEqual({ kind: "done", at: "2026-11-12T10:00:00Z", since: null });
    expect(readMark({ kind: "other", at: "2026-11-12T10:00:00Z", since: entered })).toBeNull();
    expect(readMark({ kind: "done", at: "soon", since: entered })).toBeNull();
    expect(readMark({ kind: "done", at: "2026-11-12T10:00:00Z", since: 5 })).toBeNull();
    expect(readMark(null)).toBeNull();
  });

  it("shows the mark while the status it was made against has not changed", () => {
    const done = { kind: "done" as const, at: "2026-11-12T10:00:00Z", since: entered };
    expect(effectiveIndicator("attention", entered, done)).toBe("done");
    expect(effectiveIndicator("running", "2026-11-12T11:00:00Z", done)).toBe("running");
    expect(effectiveIndicator("done", entered, { kind: "unread", at: "2026-11-12T10:00:00Z", since: entered })).toBe("attention");
    expect(effectiveIndicator("done", entered, null)).toBe("done");
  });

  it("never hides a permission request or a failure", () => {
    const done = { kind: "done" as const, at: "2026-11-12T10:00:00Z", since: entered };
    expect(effectiveIndicator("needs_input", entered, done)).toBe("needs_input");
    expect(effectiveIndicator("failed", entered, done)).toBe("failed");
  });
});

it("lists a section's agents only, with a sub-agent in its chat's place when the chat is in another section", () => {
  const ref = (id: string) => ({ key: `h:${id}`, id });
  const tree = { top: [ref("a"), ref("b"), ref("c")], children: new Map([["a", [ref("a1"), ref("a2")]], ["b", [ref("b1"), ref("b2")]]]) };
  const belongs = new Set(["h:a1", "h:b", "h:b2"]);
  const listed = sectionTree(tree, (key) => belongs.has(key));
  expect(listed.top.map((agent) => agent.id)).toEqual(["a1", "b"]);
  expect([...listed.children].map(([id, subs]) => [id, subs.map((sub) => sub.id)])).toEqual([["b", ["b2"]]]);
});
