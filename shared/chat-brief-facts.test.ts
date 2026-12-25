import { describe, expect, it } from "vitest";
import { briefSchema, buildBrief, visibleBrief, type LiveState } from "./chat-brief";

const agent = { id: "chat", parentAgentId: null, title: null };
const idle: LiveState = { running: false, outcome: "completed", since: null, permissions: [] };
const at = (minute: number) => `2026-12-25T09:${String(minute).padStart(2, "0")}:00Z`;
let minute = 0;
const entry = (turnId: string, item: Record<string, unknown>) => ({ turnId, timestamp: at(minute++ % 60), item });
const prompt = (turnId: string, text = "go") => entry(turnId, { type: "user_message", text, messageId: `u-${turnId}` });
const reply = (turnId: string, text: string) => entry(turnId, { type: "assistant_message", text, messageId: `a-${turnId}` });
let calls = 0;
const call = (turnId: string, detail: Record<string, unknown>, status = "completed") => entry(turnId, { type: "tool_call", callId: `c${calls++}`, status, detail });
const shell = (turnId: string, command: string, output = "", status = "completed", exitCode: number | null = status === "failed" ? 1 : 0) => call(turnId, { type: "shell", command, output, exitCode }, status);
const plan = (turnId: string, ...items: [string, string][]) => entry(turnId, { type: "todo", items: items.map(([text, status], index) => ({ id: String(index), text, status, activeForm: `Doing ${text}` })) });
const build = (entries: unknown[], live = idle, earlier?: ReturnType<typeof buildBrief>) => buildBrief(agent, entries as never, live, new Map(), 0, earlier);

describe("a failure's step", () => {
  it("is the task that was running, even when the plan moved on", () => {
    const brief = build([prompt("t1"), plan("t1", ["Read", "completed"], ["Build", "in_progress"]), shell("t1", "make", "ok\nerror: no rule for x\nmake: stopped", "failed", 2), plan("t1", ["Read", "completed"], ["Build", "completed"], ["Ship", "in_progress"])]);
    expect(brief.failed[0]).toMatchObject({ stepIndex: 1, note: "error: no rule for x", exitCode: 2 });
    expect(brief.failed[0]!.at).not.toBeNull();
  });
  it("is unknown when the plan was replaced, though the new task has the same id", () => {
    const brief = build([prompt("t1"), plan("t1", ["Build", "in_progress"]), shell("t1", "make", "", "failed"), plan("t1", ["Write docs", "in_progress"])]);
    expect(brief.failed[0]!.stepIndex).toBeNull();
  });
  it("is unknown with no plan or with two tasks running", () => {
    expect(build([prompt("t1"), shell("t1", "make", "", "failed")]).failed[0]!.stepIndex).toBeNull();
    expect(build([prompt("t1"), plan("t1", ["A", "in_progress"], ["B", "in_progress"]), shell("t1", "make", "", "failed")]).failed[0]!.stepIndex).toBeNull();
  });
  it("notes Claude's failure without its exit code line, colours or keys", () => {
    const brief = build([prompt("t1"), shell("t1", "make", "Exit code 7\n\u001b[31mfatal: bad key ghp_abcdefghijklmnopqrstuvwxyz12\u001b[0m", "failed", null)]);
    expect(brief.failed[0]).toMatchObject({ note: "fatal: bad key [hidden]", exitCode: 7 });
  });
  it("hides a key that the cut would have shortened", () => {
    const [failed] = build([prompt("t1"), shell("t1", `${"x ".repeat(90)}ghp_abcdefghijklmnopqrstuvwxyz12`, `error ${"y ".repeat(90)}ghp_abcdefghijklmnopqrstuvwxyz12`, "failed")]).failed;
    expect(failed!.note).not.toContain("ghp_");
    expect(failed!.command).not.toContain("ghp_");
  });
});

describe("the last test run", () => {
  it("is passed until a file changes", () => {
    expect(build([prompt("t1"), shell("t1", "npm test")]).tests).toMatchObject({ outcome: "passed", command: "npm test" });
    expect(build([prompt("t1"), shell("t1", "npm test"), call("t1", { type: "edit", filePath: "a.ts" })]).tests).toBeNull();
  });
  it("stays failed after an edit", () => {
    expect(build([prompt("t1"), shell("t1", "npm test", "", "failed"), call("t1", { type: "edit", filePath: "a.ts" })]).tests?.outcome).toBe("failed");
  });
  it("is cleared by a newer run whose result cannot be read", () => {
    expect(build([prompt("t1"), shell("t1", "npm test"), shell("t1", "npm test | tail -5")]).tests).toBeNull();
    expect(build([prompt("t1"), shell("t1", "npm test"), shell("t1", "npm test", "", "running", null)]).tests).toBeNull();
  });
  it("reads the whole command, not its first line", () => {
    expect(build([prompt("t1"), shell("t1", "npm test\necho finished")]).tests).toBeNull();
  });
});

describe("what a turn did to files", () => {
  it("is read only when every call was a read, a search or a fetch", () => {
    const read = call("t1", { type: "read", filePath: "a.ts" });
    expect(build([prompt("t1"), read, call("t1", { type: "search", query: "x" })])).toMatchObject({ readOnly: true, edits: 0 });
    for (const detail of [{ type: "shell", command: "ls" }, { type: "sub_agent" }, { type: "unknown" }, { type: "write", filePath: "a.ts" }]) expect(build([prompt("t1"), read, call("t1", detail)]).readOnly).toBe(false);
    expect(build([prompt("t1"), read], { ...idle, running: true, outcome: null }).readOnly).toBe(false);
    expect(build([]).edits).toBeNull();
  });
});

describe("evidence and plan files", () => {
  it("takes evidence from messages, never from command output", () => {
    const brief = build([prompt("t1", "see https://acme.grafana.net/d/1"), shell("t1", "cat log", "https://acme.grafana.net/d/2"), reply("t1", "found https://acme.grafana.net/d/3")]);
    expect(brief.evidence.map((item) => item.url)).toEqual(["https://acme.grafana.net/d/3", "https://acme.grafana.net/d/1"]);
  });
  it("marks a plan file as created only when the chat wrote it first", () => {
    const write = (filePath: string) => call("t1", { type: "write", filePath });
    const brief = build([prompt("t1"), write("/w/docs/x_plan.md"), write("/w/plans/next.md"), call("t1", { type: "read", filePath: "/w/old-plan.md" }), write("/w/old-plan.md"), write("/w/README.md"), write("/w/planet.md"), write("/w/plan.ts")]);
    expect(brief.files.map((file) => [file.name, file.created])).toEqual([["x_plan.md", true], ["next.md", true], ["old-plan.md", false]]);
  });
  it("knows a file by its relative and its full path", () => {
    const touch = (type: string, filePath: string) => call("t1", { type, filePath });
    const brief = build([prompt("t1"), touch("read", "docs/a_plan.md"), touch("write", "/w/docs/a_plan.md"), touch("read", "/w/docs/b_plan.md"), touch("write", "./docs/b_plan.md"), touch("write", "/w/other/a_plan.md")]);
    expect(brief.files.map((file) => [file.path, file.created])).toEqual([["docs/a_plan.md", false], ["/w/docs/b_plan.md", false], ["/w/other/a_plan.md", true]]);
  });
  it("keeps both once they leave the entries read, and what was first known about a file", () => {
    const first = build([prompt("t1", "https://acme.grafana.net/d/1"), call("t1", { type: "write", filePath: "/w/a_plan.md" }), call("t1", { type: "read", filePath: "/w/b_plan.md" })]);
    const later = build([prompt("t2"), call("t2", { type: "edit", filePath: "/w/a_plan.md" }), call("t2", { type: "write", filePath: "/w/b_plan.md" })], idle, first);
    expect(later.evidence).toHaveLength(1);
    expect(later.files.map((file) => [file.name, file.created])).toEqual([["a_plan.md", true], ["b_plan.md", false]]);
    expect(visibleBrief(later, new Set([later.files[0]!.id])).files).toHaveLength(1);
  });
});

it("reads a brief stored before these facts existed", () => {
  const { edits, readOnly, tests, evidence, files, ...old } = build([prompt("t1"), shell("t1", "make", "", "failed")]);
  void [edits, readOnly, tests, evidence, files];
  const { stepIndex, at: _at, note, ...failed } = old.failed[0]!;
  void [stepIndex, _at, note];
  expect(briefSchema.parse({ ...old, failed: [failed] })).toMatchObject({ edits: null, readOnly: false, tests: null, evidence: [], files: [], failed: [{ stepIndex: null, at: null, note: null }] });
});
