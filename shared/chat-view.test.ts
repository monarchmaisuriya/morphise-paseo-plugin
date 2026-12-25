import { describe, expect, it } from "vitest";
import { polishPrefs } from "./polish/prefs";
import { breaksSteps, turnRecap, chatLook, chatView, type ChatView, diffCounts, diffLines, foldLines, isTurnTrigger, lastTurnMarkdown, mcpName, relativePath, rowFate, rowStartsOpen, shellProgram, skippedStep, startsOpen, summarizeToolCall, thinkingStartsOpen, thoughtFirstLine, transformedTypes, wordDiff } from "./chat-view";

// Shaped like Paseo's timeline items (protocol AgentTimelineItem, ToolCallTimelineItem).
const call = (detail: Record<string, unknown>, status = "completed", extra: Record<string, unknown> = {}) => ({ type: "tool_call", callId: "c1", name: "Bash", detail, status, error: null, ...extra });
// A view with some rules changed, so each row rule is tested on its own; the chat settings resolve to `drawn` or `paseo`.
const drawn = chatView(undefined, [], false);
const paseo = chatView({ enabled: false }, [], false);
const view = (base: ChatView, change: Partial<ChatView> = {}): ChatView => ({ ...base, ...change });

describe("chat view rules", () => {
  it("draws compact tool rows, folded thoughts, merged steps, notices, pictures and pages unless chat rows are off", () => {
    expect([drawn.draw, drawn.toolCalls, drawn.merge, drawn.reasoning, drawn.notices, drawn.images, drawn.pages, [...drawn.hideFinished]]).toEqual([true, "compact", true, "fold", true, true, true, []]);
    expect([paseo.draw, paseo.toolCalls, paseo.merge, paseo.reasoning, paseo.notices, paseo.images, paseo.pages]).toEqual([false, "paseo", false, "show", false, false, false]);
    expect(chatView({ polish: { html: false } }, [], false)).toEqual(drawn);
    expect(transformedTypes(paseo)).toEqual([]);
    expect(rowFate("tool_call", call({ type: "shell", command: "ls" }), paseo)).toEqual({ kind: "keep" });
    expect(rowFate("reasoning", { type: "reasoning", text: "hmm" }, paseo)).toEqual({ kind: "keep" });
  });

  it("hides whole row types given, before any other rule", () => {
    const hidden = chatView(undefined, ["tool_call"], true);
    expect(rowFate("tool_call", call({ type: "shell", command: "ls" }), hidden)).toEqual({ kind: "hide" });
    expect(transformedTypes(hidden).sort()).toEqual(["assistant_message", "compaction", "error", "notification", "reasoning", "todo", "tool_call"]);
    expect(rowFate("user_message", { type: "user_message", text: "hi" }, chatView(undefined, ["user_message"], false))).toEqual({ kind: "hide" });
  });

  it("hides finished calls of the kinds a view hides, never running or failed ones, and leaves them out of merged runs", () => {
    const hiding = view(paseo, { hideFinished: new Set(["read", "edit"]) });
    expect(rowFate("tool_call", call({ type: "read", filePath: "a.ts" }), hiding)).toEqual({ kind: "hide" });
    expect(rowFate("tool_call", call({ type: "write", filePath: "b.ts" }), hiding)).toEqual({ kind: "hide" });
    expect(rowFate("tool_call", call({ type: "read", filePath: "a.ts" }, "running"), hiding)).toEqual({ kind: "keep" });
    expect(rowFate("tool_call", call({ type: "read", filePath: "a.ts" }, "failed", { error: "no such file" }), hiding)).toEqual({ kind: "keep" });
    expect(rowFate("tool_call", call({ type: "shell", command: "ls" }), hiding)).toEqual({ kind: "keep" });
    const merged = view(drawn, { hideFinished: new Set(["read"]) });
    expect(skippedStep(call({ type: "read", filePath: "a.ts" }), merged)).toBe(true);
    expect(skippedStep(call({ type: "read", filePath: "a.ts" }, "running"), merged)).toBe(false);
  });

  it("draws calls as Morphise's rows, merged between replies", () => {
    expect(rowFate("tool_call", call({ type: "shell", command: "npm test" }, "failed", { error: { message: "exit 1" } }), drawn)).toEqual({ kind: "step", alone: "tool" });
  });

  it("draws plans as a card and keeps the pending approval out; sub-agent calls stay Paseo's (they link to the chat)", () => {
    const hiding = view(drawn, { hideFinished: new Set(["other"]) });
    expect(rowFate("tool_call", call({ type: "plan", text: "1. Do it" }, "running"), hiding)).toEqual({ kind: "plan" });
    expect(rowFate("tool_call", call({ type: "unknown", input: {}, output: {} }, "running", { name: "ExitPlanMode" }), hiding)).toEqual({ kind: "hide" });
    expect(rowFate("tool_call", call({ type: "sub_agent", description: "Explore" }, "running"), hiding)).toEqual({ kind: "keep" });
    expect(rowFate("tool_call", call({ type: "unknown", input: { q: 1 }, output: {} }, "running"), hiding)).toEqual({ kind: "step", alone: "tool" });
    expect(rowFate("tool_call", call({ type: "worktree_setup", log: "" }), hiding)).toEqual({ kind: "hide" });
  });

  it("reads another agent's notice as a row only with Morphise's tool rows; it is never a step", () => {
    const notice = call({ type: "plain_text", text: "Agent a (A) finished." }, "completed", { name: "agent_message" });
    expect(isTurnTrigger(notice)).toBe(true);
    expect(isTurnTrigger(call({ type: "plain_text", text: "x" }, "completed", { agentMessage: {} }))).toBe(true);
    expect(rowFate("tool_call", notice, drawn)).toEqual({ kind: "agent-event" });
    expect(rowFate("tool_call", notice, paseo)).toEqual({ kind: "keep" });
  });

  it("shows thinking as a folded row, or as Paseo does while chat rows are off; inside merged steps it joins the run", () => {
    const thought = { type: "reasoning", text: "because" };
    expect(rowFate("reasoning", thought, drawn)).toEqual({ kind: "step", alone: "thought" });
    expect(rowFate("reasoning", thought, view(drawn, { reasoning: "hide" }))).toEqual({ kind: "hide" });
    expect(rowFate("reasoning", thought, view(drawn, { reasoning: "show" }))).toEqual({ kind: "step", alone: "keep" });
    expect(skippedStep(thought, view(drawn, { reasoning: "hide" }))).toBe(true);
    const look = chatLook();
    expect(thinkingStartsOpen(look, true, false)).toBe(true);
    expect(thinkingStartsOpen(look, false, true)).toBe(false);
    expect(thinkingStartsOpen({ ...look, reasoning: "expand" }, false, false)).toBe(true);
    expect(thinkingStartsOpen({ ...look, foldByKind: { thinking: "never" } }, false, false)).toBe(true);
    expect(thinkingStartsOpen({ ...look, reasoning: "show" }, false, true)).toBe(true);
  });

  it("a folded thought's first line is plain words: no Markdown marks, no code fence, one line", () => {
    expect(thoughtFirstLine("**Checking the config**\n\nThen the tests.")).toBe("Checking the config");
    expect(thoughtFirstLine("\n\n## Plan\nmore")).toBe("Plan");
    expect(thoughtFirstLine("- [x] Read `steps.ts` and [the docs](https://x.dev/a_b)")).toBe("Read steps.ts and the docs");
    expect(thoughtFirstLine("> 1. Look at _this_   and   that")).toBe("Look at this and that");
    expect(thoughtFirstLine("```ts\nconst a = 1;\n```")).toBe("const a = 1;");
    expect(thoughtFirstLine("snake_case_name stays and 2 * 3 * 4 too")).toBe("snake_case_name stays and 2 * 3 * 4 too");
    expect(thoughtFirstLine("  \n ")).toBe("");
  });

  it("never redraws prompts; replies only fold into merged steps or show their images", () => {
    expect(rowFate("user_message", { type: "user_message", text: "hi" }, drawn)).toEqual({ kind: "keep" });
    expect(rowFate("assistant_message", { type: "assistant_message", text: "ok" }, drawn)).toEqual({ kind: "step", alone: "keep" });
    expect(transformedTypes(view(paseo, { draw: true, images: true }))).toEqual(["assistant_message"]);
  });

  it("draws plans as the card in the chat, keeping an emptied plan as Paseo draws it, and lets each update end a run then", () => {
    const inChat = chatView(undefined, [], true);
    const todo = { type: "todo", items: [{ text: "a", completed: false }] };
    expect(rowFate("todo", todo, inChat)).toEqual({ kind: "steps", data: { steps: [{ text: "a", status: "pending" }] } });
    expect(rowFate("todo", { type: "todo", items: [] }, inChat)).toEqual({ kind: "keep" });
    // Drawn as its own row where it happened, between the steps before and after it; not passed over.
    expect(skippedStep(todo, inChat)).toBe(false);
    expect(breaksSteps(todo, inChat)).toBe(true);
    expect(breaksSteps(todo, drawn)).toBe(false);
    expect(rowFate("todo", todo, drawn)).toEqual({ kind: "todo" });
    expect(rowFate("todo", todo, paseo)).toEqual({ kind: "keep" });
  });

  it("summarises only tool calls", () => {
    expect(summarizeToolCall({ type: "reasoning", text: "x" })).toBeNull();
    expect(summarizeToolCall(call({ type: "search", query: "foo", filePaths: ["a", "b"] }))?.body).toBe("a\nb");
  });
});

describe("tool cards", () => {
  it("counts diff lines and numbers them from the hunk header", () => {
    const diff = "--- a/x.ts\n+++ b/x.ts\n@@ -10,3 +10,4 @@\n keep\n-old\n+new\n+added\n keep2";
    expect(diffCounts(diff)).toEqual({ added: 2, removed: 1 });
    expect(diffLines(diff).map((line) => [line.kind, line.oldLine, line.newLine])).toEqual([
      ["hunk", null, null],
      ["same", 10, 10],
      ["remove", 11, null],
      ["add", null, 11],
      ["add", null, 12],
      ["same", 12, 13],
    ]);
  });

  it("puts facts in the header: diff counts, exit codes, matches, HTTP codes", () => {
    expect(summarizeToolCall(call({ type: "edit", filePath: "x.ts", unifiedDiff: "@@ -1 +1 @@\n-a\n+b" }))?.facts).toEqual(["+1 −1"]);
    expect(summarizeToolCall(call({ type: "edit", filePath: "x.ts", oldString: "a", newString: "b\nc" }))).toMatchObject({ bodyKind: "diff", facts: ["+2 −1"] });
    expect(summarizeToolCall(call({ type: "shell", command: "false", exitCode: 1 }))?.facts).toEqual(["exit 1"]);
    expect(summarizeToolCall(call({ type: "shell", command: "true", exitCode: 0 }))?.facts).toEqual(["no output"]);
    expect(summarizeToolCall(call({ type: "search", query: "x", numMatches: 3, filePaths: ["a", "b"], durationMs: 1500 }))?.facts).toEqual(["3 matches", "2 files", "1.5s"]);
    expect(summarizeToolCall(call({ type: "fetch", url: "https://x", code: 404 }))?.facts).toEqual(["404"]);
  });

  it("opens failed and running cards by the fold rule, and failed always", () => {
    expect(startsOpen("finished", "running")).toBe(true);
    expect(startsOpen("finished", "completed")).toBe(false);
    expect(startsOpen("always", "running")).toBe(false);
    expect(startsOpen("always", "failed")).toBe(true);
    expect(startsOpen("never", "completed")).toBe(true);
  });

  it("keeps the first and last lines of long output", () => {
    const body = Array.from({ length: 30 }, (_, index) => `l${index + 1}`).join("\n");
    expect(foldLines(body, 4)).toEqual({ head: ["l1", "l2"], tail: ["l29", "l30"], hidden: 26 });
    expect(foldLines("a\nb\nc", 4).hidden).toBe(0);
    expect(foldLines(body, null).head).toHaveLength(30);
  });

  it("draws the same rows on phones", () => {
    expect(chatView(undefined, [], false, true)).toEqual(drawn);
  });

  it("gives Morphise's rows one fixed look", () => {
    expect(chatLook(undefined)).toEqual({ fold: "finished", foldByKind: {}, foldMinLines: 0, outputLines: 12, codeLines: 30, wrap: true, labels: "both", paths: "relative", commandColors: true, strength: "full", accent: null, textSize: "medium", codeSize: "medium", textPx: null, codePx: null, density: "normal", timestamps: true, images: true, reasoning: "fold" });
    expect(chatLook({ enabled: false, recap: false })).toEqual(chatLook(undefined));
  });
});

describe("diff edge cases", () => {
  it("counts removed '--' and added '++' lines inside a hunk, and skips 'No newline' notes", () => {
    const diff = "--- a/q.sql\n+++ b/q.sql\n@@ -1,2 +1,3 @@\n--- old comment\n-select 1;\n+-- new comment\n+select 2;\n\\ No newline at end of file\n+foo";
    expect(diffCounts(diff)).toEqual({ added: 3, removed: 2 });
    expect(diffLines(diff).filter((line) => line.kind === "add").map((line) => line.newLine)).toEqual([1, 2, 3]);
  });

  it("does not count the empty line after a final newline", () => {
    expect(summarizeToolCall(call({ type: "read", filePath: "a", content: "x\ny\n" }))?.facts).toEqual(["2 lines"]);
  });
});

describe("lastTurnMarkdown", () => {
  it("joins streamed reply chunks and keeps one line per tool call, in its latest state", () => {
    const at = (item: unknown) => ({ item, timestamp: "2026-11-12T10:00:00.000Z" });
    const entries = [at({ type: "user_message", text: "Go" }), at({ type: "assistant_message", text: "Hel" }), at({ type: "assistant_message", text: "lo world" }), at({ ...call({ type: "shell", command: "ls" }, "running"), callId: "c9" }), at({ ...call({ type: "shell", command: "ls" }), callId: "c9" })];
    expect(lastTurnMarkdown(entries)).toBe("**Prompt**\n\nGo\n\nHello world\n\n- Ran `ls` no output");
  });

  const entry = (item: unknown) => ({ item, timestamp: "2026-11-12T10:00:00.000Z" });
  it("copies the last prompt, its replies and a line per tool call", () => {
    const entries = [entry({ type: "user_message", text: "old" }), entry({ type: "assistant_message", text: "old answer" }), entry({ type: "user_message", text: "Fix it" }), entry(call({ type: "shell", command: "npm test", exitCode: 1 }, "failed")), entry({ type: "assistant_message", text: "Fixed." })];
    expect(lastTurnMarkdown(entries)).toBe("**Prompt**\n\nFix it\n\n- Ran `npm test` exit 1 (failed)\n\nFixed.");
    expect(lastTurnMarkdown([entry({ type: "assistant_message", text: "x" })])).toBeNull();
  });
});

describe("0.15 chat rules", () => {
  it("draws MCP tools with their service and input and result", () => {
    expect(mcpName("mcp__acme-codebase__search_code")).toEqual({ service: "acme-codebase", action: "Search code" });
    expect(mcpName("Bash")).toBeNull();
    expect(summarizeToolCall({ type: "tool_call", callId: "c", name: "CodexMcpElicitation", mcp: { server: "linear", tool: "list_issues" }, detail: { type: "unknown", input: {}, output: "ok" }, status: "completed", error: null })).toMatchObject({ subject: "linear" });
    const summary = summarizeToolCall({ type: "tool_call", callId: "c", name: "mcp__x__read_file", detail: { type: "unknown", input: { path: "a" }, output: "ok" }, status: "completed", error: null });
    expect(summary).toMatchObject({ detail: "unknown", subject: "x", body: 'Input\n{\n  "path": "a"\n}\n\nResult\nok' });
    expect(rowFate("tool_call", { type: "tool_call", callId: "c", name: "mcp__x__y", detail: { type: "unknown", input: {}, output: {} }, status: "completed", error: null }, drawn)).toEqual({ kind: "step", alone: "tool" });
  });

  it("summarises shell output and failed edits", () => {
    expect(summarizeToolCall(call({ type: "shell", command: "ls", output: "a\nb\n", exitCode: 0 }))?.facts).toEqual(["2 lines"]);
    expect(summarizeToolCall(call({ type: "shell", command: "true", output: "", exitCode: 0 }))?.facts).toEqual(["no output"]);
    expect(summarizeToolCall(call({ type: "edit", filePath: "x", unifiedDiff: "@@ -1 +1 @@\n-a\n+b" }, "failed"))?.facts[0]).toBe("Not applied");
  });

  it("turns everything off with the master switch, but still hides whole row types", () => {
    const off = chatView({ enabled: false }, ["error"], false);
    expect(rowFate("error", { type: "error", message: "x" }, off)).toEqual({ kind: "hide" });
    expect(rowFate("tool_call", call({ type: "read", filePath: "a" }), off)).toEqual({ kind: "keep" });
    expect(rowFate("assistant_message", { type: "assistant_message", text: "ok" }, off)).toEqual({ kind: "keep" });
    expect(transformedTypes(off)).toEqual(["error"]);
  });

  it("draws errors, notices and compaction as notice rows", () => {
    expect(transformedTypes(view(paseo, { notices: true })).sort()).toEqual(["compaction", "error", "notification"]);
    expect(rowFate("notification", { type: "notification", level: "warning", message: "Rate limited" }, drawn)).toEqual({ kind: "notice" });
    expect(rowFate("compaction", { type: "compaction", status: "completed" }, paseo)).toEqual({ kind: "keep" });
  });

  it("folds per kind, keeps short details open, and opens failures unless asked not to", () => {
    const look = { fold: "finished" as const, foldByKind: { read: "always" as const }, foldMinLines: 3 };
    expect(rowStartsOpen(look, "read", "running", 20)).toBe(false);
    expect(rowStartsOpen(look, "shell", "running", 20)).toBe(true);
    expect(rowStartsOpen(look, "shell", "completed", 2)).toBe(true);
    expect(rowStartsOpen(look, "read", "failed", 50)).toBe(true);
    // Failed calls follow the fold rules like any other when "failed calls start open" is off.
    expect(rowStartsOpen(look, "read", "failed", 50, false)).toBe(false);
    expect(rowStartsOpen({ ...look, fold: "never" }, "shell", "failed", 50, false)).toBe(true);
    expect(polishPrefs(undefined).failedOpen).toBe(true);
  });

  it("finds the program a command runs", () => {
    expect(shellProgram("FOO=1 sudo /usr/bin/git status")).toBe("git");
    expect(shellProgram("cd api && npm test")).toBe("npm");
  });

  it("shows paths relative to the workspace", () => {
    expect(relativePath("/ws/app/src/a.ts", "/ws/app")).toBe("src/a.ts");
    expect(relativePath("/other/a.ts", "/ws/app")).toBe("/other/a.ts");
    expect(relativePath("src/a.ts", "/ws/app")).toBe("src/a.ts");
  });

  it("marks changed words between a removed and an added line", () => {
    const diff = wordDiff("return items.reduce(sum)", "return prices.reduce(sum)");
    expect(diff.before.filter((part) => part.changed).map((part) => part.text)).toEqual(["items"]);
    expect(diff.after.filter((part) => part.changed).map((part) => part.text)).toEqual(["prices"]);
  });

  it("hands Morphise's rows the options they share with Morphise's", () => {
    const prefs = polishPrefs(undefined);
    expect([prefs.diffWrap, prefs.commandColors, prefs.steps, prefs.density, prefs.phoneChat, prefs.reasoning]).toEqual(["on", "always", "full", "normal", "on", "collapsed"]);
    expect(prefs.rowIcons).toEqual({ steps: "show", tool: "show", thought: "show" });
  });
});

describe("turnRecap", () => {
  const at = (item: unknown, timestamp: string) => ({ item, timestamp });
  it("sums up the last turn: time, files changed, failed commands, calls counted once", () => {
    const entries = [
      at({ type: "user_message", text: "old" }, "2026-11-12T09:00:00.000Z"),
      at({ type: "user_message", text: "Fix it" }, "2026-11-12T10:00:00.000Z"),
      at({ ...call({ type: "edit", filePath: "/w/a.ts", unifiedDiff: "@@ -1 +1,2 @@\n-a\n+b\n+c" }, "running"), callId: "e1" }, "2026-11-12T10:00:10.000Z"),
      at({ ...call({ type: "edit", filePath: "/w/a.ts", unifiedDiff: "@@ -1 +1,2 @@\n-a\n+b\n+c" }), callId: "e1" }, "2026-11-12T10:00:11.000Z"),
      at({ ...call({ type: "shell", command: "npm test", exitCode: 1 }, "failed"), callId: "s1" }, "2026-11-12T10:01:00.000Z"),
    ];
    expect(turnRecap(entries, Date.parse("2026-11-12T10:02:05.000Z"), "completed")).toEqual({
      prompt: "@2026-11-12T10:00:00.000Z",
      seconds: 125,
      files: [{ path: "/w/a.ts", added: 2, removed: 1 }],
      failed: [{ command: "npm test", exitCode: 1 }],
      calls: 2,
      outcome: "completed",
      error: "",
    });
    expect(turnRecap([], 0, "completed")).toBeNull();
    // A prompt that arrived after the turn ended belongs to the next turn.
    const later = [...entries, at({ type: "user_message", text: "Next" }, "2026-11-12T10:03:00.000Z")];
    expect(turnRecap(later, Date.parse("2026-11-12T10:02:05.000Z"), "completed")?.files).toHaveLength(1);
  });

  it("counts a large change's lines in full and keeps long paths that start alike apart", () => {
    const added = Array.from({ length: 20_000 }, (_, index) => `+line ${index}`).join("\n");
    const root = `/w/${"d".repeat(320)}`;
    const entries = [
      at({ type: "user_message", text: "Big" }, "2026-11-12T10:00:00.000Z"),
      at({ ...call({ type: "edit", filePath: "/w/big.ts", unifiedDiff: `@@ -1 +1,20000 @@\n-old\n${added}` }), callId: "e1" }, "2026-11-12T10:00:10.000Z"),
      at({ ...call({ type: "write", filePath: `${root}/a.ts`, content: "a\nb" }), callId: "w1" }, "2026-11-12T10:00:11.000Z"),
      at({ ...call({ type: "write", filePath: `${root}/b.ts`, content: "c" }), callId: "w2" }, "2026-11-12T10:00:12.000Z"),
    ];
    expect(turnRecap(entries, Date.parse("2026-11-12T10:01:00.000Z"), "completed")?.files).toEqual([
      { path: "/w/big.ts", added: 20_000, removed: 1 },
      { path: `${root}/a.ts`, added: 2, removed: 0 },
      { path: `${root}/b.ts`, added: 1, removed: 0 },
    ]);
  });
});

describe("file paths", () => {
  it("keeps the whole path of a file tool while the subject is cut", () => {
    const long = `/${"a".repeat(400)}.ts`;
    const summary = summarizeToolCall({ type: "tool_call", callId: "c", name: "Read", status: "completed", error: null, detail: { type: "read", filePath: long, content: "x" } });
    expect(summary?.path).toBe(long);
    expect(summary?.subject.length).toBeLessThan(long.length);
  });
});

describe("plans and pages", () => {
  it("keeps a finished plan when finished Other calls are hidden", () => {
    const hiding = view(drawn, { hideFinished: new Set(["other"]) });
    expect(rowFate("tool_call", { type: "tool_call", name: "plan_approval", status: "completed", detail: { type: "plan", text: "1. Do it" } }, hiding)).toEqual({ kind: "plan" });
  });

  it("draws pages while Morphise draws chat rows, whatever HTML pages says (it only gives new agents the tool)", () => {
    expect(chatView({ polish: { html: false } }, [], false).pages).toBe(true);
    expect(chatView({}, [], false).pages).toBe(true);
    expect(chatView({ enabled: false, polish: { html: true } }, [], false).pages).toBe(false);
  });
});

it("says why a call failed, in each shape a provider gives the reason", () => {
  const reason = (error: unknown) => summarizeToolCall(call({ type: "shell", command: "npm test" }, "failed", { error }))!.error;
  expect(reason("exit 1")).toBe("exit 1");
  expect(reason({ message: "exit 1" })).toBe("exit 1");
  expect(reason({ type: "tool_result", is_error: true, content: "Exit code 1\nno test found" })).toBe("Exit code 1\nno test found");
  expect(reason({ content: [{ type: "text", text: "first" }, { type: "text", text: "second" }] })).toBe("first\nsecond");
  expect([reason(null), reason({}), reason({ content: [] })]).toEqual(["Failed", "Failed", "Failed"]);
});
