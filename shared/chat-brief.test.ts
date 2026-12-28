import { describe, expect, it } from "vitest";
import { buildBrief, chatHeading, chatLine, hideSecrets, joinBriefs, looksSecret, memberOf, needsYou, parseHelperAnswer, visibleBrief, withHelper, withoutOldReplies, type LiveState } from "./chat-brief";

const agent = { id: "chat", parentAgentId: null, title: "Fix login" };
const idle: LiveState = { running: false, outcome: "completed", since: "2026-12-25T10:00:00Z", permissions: [] };
const at = (minute: number) => `2026-12-25T09:${String(minute).padStart(2, "0")}:00Z`;
const prompt = (text: string, minute: number, turnId: string) => ({ turnId, timestamp: at(minute), item: { type: "user_message", text, messageId: `u-${turnId}` } });
const reply = (text: string, minute: number, turnId: string) => ({ turnId, timestamp: at(minute), item: { type: "assistant_message", text, messageId: `a-${turnId}` } });
const shell = (command: string, exitCode: number, turnId: string, callId: string, status = exitCode ? "failed" : "completed") => ({ turnId, timestamp: at(5), item: { type: "tool_call", callId, status, detail: { type: "shell", command, exitCode, output: "" } } });
const edit = (path: string, turnId: string) => ({ turnId, timestamp: at(6), item: { type: "tool_call", callId: `e-${path}`, status: "completed", detail: { type: "edit", filePath: path, unifiedDiff: "@@\n-a\n+b" } } });
const write = (path: string, turnId: string, minute = 6) => ({ turnId, timestamp: at(minute), item: { type: "tool_call", callId: `w-${path}-${minute}`, status: "completed", detail: { type: "write", filePath: path, content: "x" } } });
const read = (path: string, turnId: string) => ({ turnId, timestamp: at(2), item: { type: "tool_call", callId: `r-${path}`, status: "completed", detail: { type: "read", filePath: path, content: "x" } } });
const todo = (turnId: string, items: { text: string; status: string }[]) => ({ turnId, timestamp: at(7), item: { type: "todo", items } });

describe("rule-built brief", () => {
  it("keeps absolute file edits and reply links on the turn that produced them", () => {
    const entries = [prompt("Document it", 1, "t1"), edit("/work/src/a.ts", "t1"), reply("See https://example.org/result.", 8, "t1"), prompt("Next", 9, "t2"), reply("Done", 12, "t2")];
    const brief = buildBrief(agent, entries, idle, new Map(), Date.parse(at(12)));
    expect(brief.activity.map((turn) => turn.outputs)).toEqual([undefined, ["/work/src/a.ts", "https://example.org/result"]]);
  });
  it("keeps when each turn ended and the question its reply ended on", () => {
    const entries = [
      prompt("Add an export", 1, "t1"), edit("src/a.ts", "t1"), reply("I can use either id.\n\n**Which id should it use?**", 8, "t1"),
      prompt("The short one", 9, "t2"), reply("Is it done? Yes.\n\nThe export works.", 12, "t2"),
    ];
    const brief = buildBrief(agent, entries, idle, new Map(), Date.parse(at(13)));
    expect(brief.activity.map((turn) => [turn.endedAt, turn.asked])).toEqual([[at(12), null], [at(8), "Which id should it use?"]]);
  });

  it("lists the files the chat changed, each once, newest change last, and whether the chat made it", () => {
    const entries = [
      prompt("Add an export", 1, "t1"), read("src/old.ts", "t1"), write("src/old.ts", "t1", 3), write("/repo/src/new.ts", "t1", 4), edit("src/a.ts", "t1"),
      { turnId: "t1", timestamp: at(7), item: { type: "tool_call", callId: "bad", status: "failed", detail: { type: "edit", filePath: "src/no.ts" } } },
      write("src/new.ts", "t1", 7), reply("done", 8, "t1"),
    ];
    const brief = buildBrief(agent, entries, idle, new Map(), Date.parse(at(9)));
    expect(brief.changed).toEqual([
      { path: "src/old.ts", name: "old.ts", created: false, at: at(3) },
      { path: "src/a.ts", name: "a.ts", created: false, at: at(6) },
      { path: "/repo/src/new.ts", name: "new.ts", created: true, at: at(7) },
    ]);
    const later = buildBrief(agent, [prompt("more", 20, "t2"), write("src/new.ts", "t2", 21), reply("ok", 22, "t2")], idle, new Map(), Date.parse(at(23)), brief);
    expect(later.changed.at(-1)).toEqual({ path: "/repo/src/new.ts", name: "new.ts", created: true, at: at(21) });
    expect(joinBriefs(brief, buildBrief(agent, [prompt("more", 20, "t2"), write("src/new.ts", "t2", 21), reply("ok", 22, "t2")], idle, new Map(), Date.parse(at(23)))).changed.map((file) => [file.name, file.created])).toEqual([["old.ts", false], ["a.ts", false], ["new.ts", true]]);
  });

  it("shows a plan, a pull request and a source link (mock-up A)", () => {
    const entries = [
      prompt("Fix the login bug from https://acme.slack.com/archives/C1/p123", 1, "t1"),
      todo("t1", [{ text: "Reproduce", status: "completed" }, { text: "Fix", status: "in_progress" }, { text: "Test", status: "pending" }]),
      { turnId: "t1", timestamp: at(8), item: { type: "tool_call", callId: "pr", status: "completed", detail: { type: "shell", command: "gh pr create", exitCode: 0, output: "https://github.com/acme/web/pull/42" } } },
      reply("Opened https://github.com/acme/web/pull/42", 9, "t1"),
    ];
    const brief = buildBrief(agent, entries, idle, new Map(), Date.parse(at(10)));
    expect(brief.steps.map((step) => step.status)).toEqual(["completed", "in_progress", "pending"]);
    expect(brief.prs).toEqual([{ url: "https://github.com/acme/web/pull/42", number: 42, repo: "acme/web", at: at(8), status: null }]);
    expect(brief.source).toMatchObject({ link: "https://acme.slack.com/archives/C1/p123", messageId: "u-t1", at: at(1) });
    expect(brief.goal).toEqual({ text: "Fix the login bug from https://acme.slack.com/archives/C1/p123", source: "prompt" });
    expect(brief.labels).toEqual(["No files changed", "1 of 3 steps done"]);
    expect(brief.state).toBe("done");
  });

  it("lists only pull requests a command in the chat printed, not ones a reply only mentions", () => {
    const created = { turnId: "t1", timestamp: at(4), item: { type: "tool_call", callId: "pr", status: "completed", detail: { type: "shell", command: "gh pr create --fill", exitCode: 0, output: "https://github.com/acme/web/pull/7\n" } } };
    const entries = [prompt("ship it", 1, "t1"), created, reply("Opened https://github.com/acme/web/pull/7. For comparison see https://github.com/other/repo/pull/99", 9, "t1")];
    expect(buildBrief(agent, entries, idle, new Map(), Date.parse(at(10))).prs).toEqual([{ url: "https://github.com/acme/web/pull/7", number: 7, repo: "acme/web", at: at(4), status: null }]);
  });

  it("lists failed commands of the latest turn with failures, newest first, each once (mock-up D)", () => {
    const entries = [
      prompt("quick fix", 1, "t1"), shell("npm test", 1, "t1", "c1"), edit("src/a.ts", "t1"), reply("done", 8, "t1"),
      prompt("again", 9, "t2"), shell("npm test", 0, "t2", "c2"), shell("npm run lint", 2, "t2", "c3"), shell("npm run lint", 2, "t2", "c3"), reply("lint fails", 12, "t2"),
    ];
    const brief = buildBrief(agent, entries, idle, new Map(), Date.parse(at(13)));
    expect(brief.failed).toEqual([{ id: "failed:t2:c3", messageId: null, turnId: "t2", command: "npm run lint", title: "npm run lint", exitCode: 2, stepIndex: null, at: at(5), note: null }]);
    expect(brief.steps).toEqual([]);
    expect(brief.prs).toEqual([]);
  });

  it.each([
    ["text", "Exit code 1\nTraceback (most recent call last):\n  File \"<stdin>\", line 1\nModuleNotFoundError: No module named 'PIL'"],
    ["text blocks", [{ type: "text", text: "Exit code 1" }, { type: "text", text: "ModuleNotFoundError: No module named 'PIL'" }]],
  ])("reads why a Claude command failed from its error, given as %s", (_, content) => {
    const call = { turnId: "t1", timestamp: at(5), item: { type: "tool_call", callId: "c1", name: "Bash", status: "failed", error: { type: "tool_result", is_error: true, content }, detail: { type: "shell", command: "python3 draw.py" } } };
    const brief = buildBrief(agent, [prompt("draw it", 1, "t1"), call], idle, new Map(), Date.parse(at(6)));
    expect(brief.failed).toMatchObject([{ exitCode: 1, note: "ModuleNotFoundError: No module named 'PIL'" }]);
  });

  it("reports the turn's edits and keeps every turn, newest first", () => {
    const entries: unknown[] = Array.from({ length: 12 }, (_, index) => [prompt(`ask ${index}`, index, `t${index}`), reply(`answer ${index}`, index, `t${index}`)]).flat();
    entries.push(edit("a.ts", "t11"), edit("b.ts", "t11"));
    const brief = buildBrief(agent, entries as never, idle, new Map([["t11", "failed" as const]]), Date.parse(at(30)));
    expect(brief.activity).toHaveLength(12);
    expect(brief.activity[0]).toMatchObject({ turnId: "t11", outcome: "failed", request: "ask 11", text: "answer 11", edits: 2 });
    expect(brief.activity.at(-1)).toMatchObject({ request: "ask 0", edits: 0 });
    const sent = withoutOldReplies(brief);
    expect(sent.activity[9]).toMatchObject({ reply: "answer 2", replyKept: false });
    expect(sent.activity[10]).toMatchObject({ text: "answer 1", reply: null, replyKept: true });
    expect(brief.labels[0]).toBe("2 file changes");
  });

  it("says which steps each turn finished", () => {
    const step = (text: string, status: string) => ({ text, status });
    const entries = [
      prompt("start", 1, "t1"), todo("t1", [step("A", "in_progress"), step("B", "pending"), step("C", "pending")]), todo("t1", [step("A", "completed"), step("B", "completed"), step("C", "pending")]),
      prompt("go on", 9, "t2"), todo("t2", [step("A", "completed"), step("B", "completed"), step("C", "completed")]),
      prompt("thanks", 12, "t3"),
    ];
    expect(buildBrief(agent, entries, idle, new Map(), 0).activity.map((turn) => turn.finished)).toEqual([[], ["C"], ["A", "B"]]);
    // A plan first seen half done says nothing about which turn did it.
    expect(buildBrief(agent, entries.slice(3), idle, new Map(), 0).activity.map((turn) => turn.finished)).toEqual([[], []]);
  });

  it("joins a later read to what is known of the chat before it, and drops turns that were taken back", () => {
    const opened = (number: number, minute: number, turnId: string) => ({ turnId, timestamp: at(minute), item: { type: "tool_call", callId: `pr${number}`, status: "completed", detail: { type: "shell", command: "gh pr create", exitCode: 0, output: `https://github.com/acme/web/pull/${number}` } } });
    const step = (status: string) => [{ text: "A", status }];
    const first = [prompt("Fix the login", 1, "t1"), todo("t1", step("in_progress")), opened(1, 2, "t1"), reply("one", 3, "t1")];
    const second = [prompt("again", 10, "t2"), todo("t2", step("completed")), opened(2, 11, "t2"), reply("two", 12, "t2")];
    const third = [prompt("last", 20, "t3"), reply("three", 21, "t3")];
    const build = (entries: unknown[]) => buildBrief(agent, entries as never, idle, new Map(), 0);
    const joined = joinBriefs(build([...first, ...second]), build([...second, ...third]));
    expect(joined.activity.map((turn) => turn.request)).toEqual(["last", "again", "Fix the login"]);
    expect(joined.activity[1]!.finished).toEqual(["A"]);
    expect(joined.prs.map((pr) => pr.number)).toEqual([1, 2]);
    expect(joined.source?.text).toBe("Fix the login");
    expect(joined.goal).toEqual({ text: "Fix the login", source: "prompt" });
    // No plan in the last read: the steps stay.
    expect(joinBriefs(joined, build(third))).toMatchObject({ steps: step("completed"), labels: ["No files changed", "1 of 1 steps done"] });
    // The person went back to the second turn and asked something else: what followed is gone.
    const other = joinBriefs(joined, build([prompt("instead", 15, "t4")]));
    expect(other.activity.map((turn) => turn.request)).toEqual(["instead", "again", "Fix the login"]);
    const back = joinBriefs(joined, build([prompt("instead", 5, "t4")]));
    expect(back.activity.map((turn) => turn.request)).toEqual(["instead", "Fix the login"]);
    expect(back.prs.map((pr) => pr.number)).toEqual([1]);
  });

  it("keeps an outcome only the stored brief knows", () => {
    const entries = [prompt("a", 1, "t1"), prompt("b", 2, "t2")];
    const stored = buildBrief(agent, entries, idle, new Map([["t1", "failed" as const]]), 0);
    expect(buildBrief(agent, entries, idle, new Map(), 0, stored).activity.map((turn) => turn.outcome)).toEqual(["completed", "failed"]);
  });

  it("is waiting while a permission is open and working while a turn runs (mock-up F)", () => {
    const entries = [prompt("deploy", 1, "t1")];
    expect(buildBrief(agent, entries, { ...idle, running: true, outcome: null }, new Map(), 0).state).toBe("working");
    const waiting = buildBrief(agent, entries, { ...idle, running: true, permissions: [{ id: "p1", title: "Run rm -rf build" }] }, new Map(), 0);
    expect(waiting.state).toBe("waiting");
    expect(needsYou(waiting)).toBe(1);
    expect(buildBrief(agent, [], { running: false, outcome: null, since: null, permissions: [] }, new Map(), 0)).toMatchObject({ state: "idle", goal: null, source: null });
  });

  it("counts a message from another agent as a turn's prompt (a sub-agent or swarm member)", () => {
    const fromLead = (text: string, minute: number, turnId: string) => ({ turnId, timestamp: at(minute), item: { type: "tool_call", callId: `paseo-agent-message:${turnId}`, name: "agent_message", status: "completed", agentMessage: { event: "message", sender: { id: "lead", title: "Lead" }, text }, detail: { type: "plain_text", text } } });
    const brief = buildBrief({ ...agent, parentAgentId: "lead" }, [fromLead("Add the endpoint", 1, "t1"), reply("OK", 2, "t1"), fromLead("Now test it", 3, "t2"), reply("Tested", 4, "t2")] as never, idle, new Map(), 0);
    expect(brief.goal).toEqual({ text: "Add the endpoint", source: "prompt" });
    expect(brief.source).toMatchObject({ text: "Add the endpoint", messageId: null });
    expect(brief.activity.map((turn) => turn.text)).toEqual(["Tested", "OK"]);
    expect(brief.labels).toEqual(["No files changed"]);
  });

  it("hides key-shaped text in what it keeps", () => {
    const brief = buildBrief(agent, [prompt("use sk-abcdefghijklmnopqrstuvwx to call it", 1, "t1"), shell("curl -H 'Authorization: ghp_abcdefghijklmnopqrstuvwxyz12' x", 1, "t1", "c1")], idle, new Map(), 0);
    expect(brief.goal?.text).toBe("use [hidden] to call it");
    expect(brief.failed[0]!.command).toContain("[hidden]");
  });
});

describe("looksSecret", () => {
  it.each([
    "sk-proj-abcdefghijklmnopqrstuv", "ghp_abcdefghijklmnopqrstuvwxyz1234", "github_pat_11ABCDEFGHIJKLMNOPQRSTUV", "xoxb-123456789012-abcdef",
    "AKIAABCDEFGHIJKLMNOP", "-----BEGIN RSA PRIVATE KEY-----\nabc\n-----END RSA PRIVATE KEY-----", "QUJDREVGR0hJSktMTU5PUFFSU1RVVldYWVphYmNkZWZnaGlqa2xt",
  ])("finds %s", (value) => { expect(looksSecret(value)).toBe(true); expect(hideSecrets(`x ${value} y`)).not.toContain(value); });
  it.each(["Fixed the login bug in src/auth/session.ts", "Run npm test, then open https://github.com/acme/web/pull/42", "skip-this-step", "commit 26938c818c3e4bd85034033cb106a341e38a9812", "packages/server/src/server/agent/create-agent-lifecycle-dispatch"])("keeps %s", (value) => {
    expect(looksSecret(value)).toBe(false);
    expect(hideSecrets(value)).toBe(value);
  });
});

describe("helper answers", () => {
  it("reads a fenced answer and rejects anything else", () => {
    expect(parseHelperAnswer('```json\n{"goal":"Ship login","questions":[{"text":"Remove worktrees after merge?","answers":["Yes","No"]}]}\n```')).toEqual({ goal: "Ship login", questions: [{ text: "Remove worktrees after merge?", answers: ["Yes", "No"] }], paste: [] });
    expect(parseHelperAnswer("no json here")).toBeNull();
    expect(parseHelperAnswer('{"questions":"nope"}')).toBeNull();
  });

  it("adds the helper's fields with stable ids and drops paste text that looks secret (mock-up E)", () => {
    const base = buildBrief(agent, [prompt("what is X?", 1, "t1"), reply("X is Y. Want a write-up?", 2, "t1")], idle, new Map(), 0);
    const answer = { goal: "Explain X", questions: [{ text: "Want a write-up?", answers: ["Yes", "No"] }], paste: [{ label: "Slack reply", text: "X is Y." }, { label: "Token", text: "sk-abcdefghijklmnopqrstuvwx" }] };
    const brief = withHelper(base, answer, { messageId: "a-t1", turnId: "t1" });
    expect(brief.goal).toEqual({ text: "Explain X", source: "model" });
    expect(brief.questions).toEqual([{ id: "question:a-t1:0:Want a write-up?", messageId: "a-t1", turnId: "t1", text: "Want a write-up?", answers: ["Yes", "No"] }]);
    expect(brief.paste.map((item) => item.label)).toEqual(["Slack reply"]);
    expect(withHelper(base, answer, { messageId: "a-t1", turnId: "t1" }).questions[0]!.id).toBe(brief.questions[0]!.id);
    const shown = visibleBrief(brief, new Set([brief.questions[0]!.id]));
    expect(shown.questions).toEqual([]);
    expect(memberOf(brief, new Set())).toEqual({ agentId: "chat", title: "Fix login", state: "done", goal: "Explain X", needsYou: 1 });
  });
});

describe("a chat's heading", () => {
  const long = "Please look at the export page because it hangs when a report has more than a thousand rows";
  const of = (title: string | null, first = long, goal?: string) => {
    const brief = buildBrief({ ...agent, title }, [prompt(first, 1, "t1")], idle, new Map(), 0);
    return chatHeading(goal ? { ...brief, goal: { text: goal, source: "model" } } : brief);
  };
  it("is the title a person or model gave", () => {
    expect(of("Export hangs")).toEqual({ text: "Export hangs", from: "title" });
    expect(of("Fix the export", "Fix the export")).toEqual({ text: "Fix the export", from: "title" });
    expect(of("Fix the export", "Fix the export\nIt hangs on big reports")).toEqual({ text: "Fix the export", from: "title" });
  });
  it("is what the chat is for when the title is only the cut start of its first message", () => {
    expect(of(long.slice(0, 60), long, "Fix the export hang")).toEqual({ text: "Fix the export hang", from: "goal" });
    expect(of(`  ${long}`.trim().slice(0, 60), `\n  ${long.replace("look at", "look   at")}`, "Fix the export hang").from).toBe("goal");
    expect(of(null, long, "Fix the export hang").from).toBe("goal");
  });
  it("ends at a whole word when only the first message is known", () => {
    expect(of(long.slice(0, 60))).toEqual({ text: "Please look at the export page because it hangs when a…", from: "message" });
    expect(of(null)).toEqual({ text: "Please look at the export page because it hangs when a…", from: "message" });
    expect(of(null, "Fix **login**")).toEqual({ text: "Fix login", from: "message" });
    expect(of(null, "x".repeat(200)).text).toBe(`${"x".repeat(59)}…`);
    expect(of("  ", "").text).toBe("Untitled chat");
  });
  it("names a member the same way, without saying it twice", () => {
    const brief = buildBrief({ ...agent, title: long.slice(0, 60) }, [prompt(long, 1, "t1")], idle, new Map(), 0);
    expect(memberOf(brief, new Set())).toMatchObject({ title: "Please look at the export page because it hangs when a…", goal: null });
  });
});

describe("text a person reads", () => {
  const turn = (text: string, command = "npm test") => buildBrief(agent, [
    { turnId: "t1", timestamp: at(1), item: { type: "user_message", messageId: "u1", text: "Fix these:\n- one\n- two" } },
    { turnId: "t1", timestamp: at(2), item: { type: "tool_call", callId: "c1", status: "failed", detail: { type: "shell", command, exitCode: 1, output: "" } } },
    { turnId: "t1", timestamp: at(3), item: { type: "assistant_message", messageId: "a1", text } },
  ], { running: false, outcome: "completed", since: null, permissions: [] }, new Map(), 0);
  it("keeps a reply's line breaks for opening it, beside a one-line preview", () => {
    expect(turn("## Done\n\n**It** works.").activity[0]).toMatchObject({ text: "**Done** **It** works.", reply: "## Done\n\n**It** works." });
    expect(turn("x\n".repeat(3000)).activity[0]!.reply!.length).toBeLessThan(2100);
    expect(turn("Done").source?.text).toBe("Fix these:\n- one\n- two");
  });
  it("names a failed command by its telling part, and keeps its lines", () => {
    expect(turn("x", "cd /w/app\nnpm run lint").failed[0]).toMatchObject({ title: "npm run lint", command: "cd /w/app\nnpm run lint" });
  });
  it("hides secrets in all of it", () => {
    const brief = turn("key sk-abcdefghijklmnopqrstuvwxyz123456", "cd /w\necho sk-abcdefghijklmnopqrstuvwxyz123456");
    expect(JSON.stringify(brief)).not.toContain("sk-abcdefghijkl");
  });
  it("gives the sidebar a question without marks", () => {
    const brief = withHelper(turn("x"), { questions: [{ text: "Merge **#42** now?", answers: [] }], paste: [] }, { messageId: "a1", turnId: "t1" });
    expect(chatLine(brief)?.text).toBe("Merge #42 now?");
  });
});
