// Browser fixture for client/activities-panel.browser.test.ts: the Activities panel over a fake plugin client.
import type React from "react";
// react-dom is the host app's; the test bundles it from the Paseo checkout.
declare function require(name: "react-dom/client"): { createRoot(element: unknown): { render(node: unknown): void } };
const { createRoot } = require("react-dom/client");
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { createActivitiesPanel, createActivitiesSidebar } from "./activities-panel";
import { Finder } from "./chat-finder";
import { WorkspaceSessions } from "./workspace-sessions";
import type { Brief, BriefView, Turn } from "../shared/chat-brief";
import type { Swarm } from "../shared/swarm";

declare const window: Record<string, any>;
declare const document: { getElementById(id: string): unknown };

const colors = { surface0: "#141414", surface1: "#222222", surface2: "#333333", foreground: "#eeeeee", foregroundMuted: "#aaaaaa", border: "#555555", accent: "#4c8dff", accentForeground: "#ffffff", statusWarning: "#e0b040", statusDanger: "#e06060", statusSuccess: "#60b080" };
const at = "2026-12-25T09:00:00Z";
const turn = (given: Partial<Turn>): Turn => ({ turnId: "t1", at, outcome: "completed", text: "Fixed it", reply: null, request: "", edits: 0, finished: [], endedAt: null, asked: null, replyKept: false, ...given });
const base: Brief = { version: 1, whole: true, agentId: "chat", parentAgentId: null, title: "Fix login", state: "done", stateSince: at, goal: { text: "Fix the login bug", source: "model" }, labels: [], questions: [], permissions: [], steps: [], stepsSource: { at, turnId: "t1", requestAt: at, request: "Fix the login bug", requestId: "u1" }, latestRequestId: "u1", prs: [], failed: [], paste: [], source: { text: "Fix the login bug", at, link: null, messageId: "u1" }, activity: [turn({ reply: "Fixed it" })], edits: 0, readOnly: false, tests: null, evidence: [], worktrees: [], files: [], changed: [], helperRead: null, updatedAt: at };
const ref = { messageId: "a1", turnId: "t1" };
const failure = { ...ref, messageId: null, title: null, stepIndex: null, at, note: null };
const planFile = { id: "file:/w/docs/export_plan.md", name: "export_plan.md", path: "/w/docs/export_plan.md", created: true };
const unknown = { status: null };

export const situations: Record<string, { brief: Brief | null; members?: BriefView["members"]; swarm?: Swarm; workspace?: Record<string, unknown> }> = {
  longHeader: { brief: { ...base, state: "working", title: "Finish the release: fix native tests, verify, commit, rebuild and sign, install with rollback, and publish after verification" } },
  shortHeader: { brief: { ...base, state: "done", title: "Morphise" } },
  partialsteps: { brief: { ...base, whole: false, steps: [], stepsSource: null } },
  oldsteps: { brief: { ...base, state: "working", latestRequestId: "new-request", stepsSource: { at, turnId: "old", requestAt: "2026-12-24T09:00:00Z", request: "Earlier project port", requestId: "old-request" }, steps: [{ text: "Earlier project port", status: "in_progress" }, { text: "Dropped branch", status: "cancelled" }], activity: [turn({ turnId: "new", request: "Fix current steps" })] } },
  unknownsteps: { brief: { ...base, stepsSource: { at: null, turnId: null, requestAt: null, request: "" }, steps: [{ text: "Saved task", status: "pending" }] } },
  slack: { brief: { ...base, edits: 2, source: { ...base.source!, link: "https://acme.slack.com/archives/C1/p1" }, steps: [{ text: "Reproduce", status: "completed" }, { text: "Fix", status: "in_progress" }, { text: "Test", status: "pending" }], prs: [{ url: "https://github.com/acme/web/pull/42", number: 42, repo: "acme/web", at, ...unknown }], questions: [{ id: "q1", ...ref, text: "Remove worktrees after merge?", answers: ["Yes", "No"] }], paste: [{ id: "p1", ...ref, label: "Slack reply", text: "Fixed in #42." }] } },
  prompt: { brief: { ...base, steps: [{ text: "Fix", status: "completed" }] } },
  readonly: { brief: { ...base, readOnly: true, steps: [{ text: "Read logs", status: "completed" }], paste: [{ id: "p2", ...ref, label: "RCA", text: "Root cause: a stale cache." }] } },
  quickfix: { brief: { ...base, prs: [{ url: "https://github.com/acme/web/pull/7", number: 7, repo: "acme/web", at, ...unknown }], failed: [{ id: "f1", ...failure, command: "npm run lint", exitCode: 2 }] } },
  // Two questions in one reply, in a chat Paseo titled with the cut start of its first message.
  questions: { brief: { ...base, title: "Please look at the export page because it hangs when a repor", source: { ...base.source!, text: "Please look at the export page because it hangs when a report has more than a thousand rows" }, goal: { text: "Fix the export of large reports", source: "model" }, questions: [{ id: "q3", ...ref, text: "Merge **#42**?", answers: ["Yes", "No"] }, { id: "q4", ...ref, text: "Which release should it go in?", answers: ["0.9", "1.0"] }, { id: "q5", ...ref, text: "What should the changelog say?", answers: [] }] } },
  question: { brief: { ...base, questions: [{ id: "q2", ...ref, text: "Want a write-up?", answers: ["Yes", "No"] }] } },
  longPr: { brief: { ...base, prs: [{ url: "https://github.com/acme/morphise-paseo-plugin-with-a-long-name/pull/12345", number: 12345, repo: "acme/morphise-paseo-plugin-with-a-long-name", at, status: { state: "merged", checks: "success", review: null, fetchedAt: at } }] } },
  merged: { brief: { ...base, prs: Array.from({ length: 6 }, (_, index) => ({ url: `https://github.com/acme/web/pull/${index + 1}`, number: index + 1, repo: "acme/web", at, status: { state: "merged" as const, checks: "success" as const, review: null, fetchedAt: at } })) } },
  crowdedHeaders: { brief: { ...base, prs: Array.from({ length: 17 }, (_, index) => ({ url: `https://github.com/acme/${index % 2 ? "api" : "web"}/pull/${index + 1}`, number: index + 1, repo: index % 2 ? "acme/api" : "acme/web", at, status: { state: "merged" as const, checks: "success" as const, review: null, fetchedAt: at } })) } },
  working: { brief: { ...base, state: "working", steps: [{ text: "Build", status: "in_progress" }, { text: "Ship", status: "pending" }] } },
  sidebar: { brief: { ...base, state: "working", title: "Paseo Plugins", goal: { text: "1-a, 2-a, 3-a, 4-b", source: "prompt" }, edits: null, steps: Array.from({ length: 118 }, (_, index) => ({ text: index === 115 ? "Fix leftover failed job rows" : `Step ${index + 1}`, status: index < 115 ? "completed" as const : index === 115 ? "in_progress" as const : "pending" as const })), prs: [{ url: "https://github.com/getpaseo/plugins/pull/6870", number: 6870, repo: "getpaseo/plugins", at, ...unknown }, { url: "https://github.com/monarchmaisuriya/morphise-paseo-plugin/pull/241", number: 241, repo: "monarchmaisuriya/morphise-paseo-plugin", at, ...unknown }], source: { text: "1-a, 2-a, 3-a, 4-b", at, link: null, messageId: "u1" }, activity: Array.from({ length: 8 }, (_, index) => turn({ turnId: `t${index}`, text: `Turn ${index}`, request: `Request ${index}` })) } },
  stages: { brief: { ...base, edits: 3, tests: { outcome: "passed", command: "npm test", at },
    steps: Array.from({ length: 12 }, (_, index) => ({ text: `Stage step ${index + 1}`, status: index < 10 ? "completed" as const : index === 10 ? "cancelled" as const : "pending" as const })),
    failed: [{ id: "f2", ...failure, command: "npm run migrate", exitCode: 1, stepIndex: 1, note: "Error: registry not loaded" }, { id: "f3", ...failure, command: "npm run lint", exitCode: null }],
    prs: [
      { url: "https://github.com/acme/web/pull/42", number: 42, repo: "acme/web", at, status: { state: "merged", checks: "success", review: "approved", fetchedAt: at } },
      { url: "https://github.com/acme/api/pull/9", number: 9, repo: "acme/api", at, status: { state: "open", checks: "failure", review: "changes_requested", fetchedAt: at } }],
    evidence: [{ id: "e1", url: "https://app.datadoghq.com/logs?query=x", label: "Queue depth before and after the fix", kind: "logs", at }, { id: "e2", url: "https://github.com/acme/web/actions/runs/1", label: "GitHub Actions run", kind: "run", at }] } },
  busy: { brief: { ...base, title: "Morphise", failed: ["npx vitest run --shard=1/3 --maxWorkers=3 2>&1 | tail -40", "git -C /w/morphise merge --ff-only origin/main", "wc -l docs/*.md", "npx tsc --noEmit"].map((command, index) => ({ ...failure, id: `old${index}`, turnId: "t0", command, exitCode: index % 2 ? 1 : null, note: "The command stopped with an error" })),
    prs: ([["getpaseo/plugins", 6870, "open"], ["acme/morphise", 241, "merged"], ["acme/morphise", 243, "merged"], ["acme/web", 42, "closed"], ["acme/web", 4, "merged"]] as const).map(([repo, number, state]) => ({ url: `https://github.com/${repo}/pull/${number}`, number, repo, at, status: { state, checks: "success" as const, review: null, fetchedAt: at } })),
    activity: Array.from({ length: 8 }, (_, index) => turn({ turnId: `t${index + 1}`, text: `Turn ${index}` })) } },
  // Replies, a prompt, a question and paste text written in Markdown, and commands with long beginnings.
  markdown: { brief: { ...base, title: "Morphise", goal: { text: "Make the **Activities** panel readable", source: "model" }, source: { ...base.source!, text: "Improve the rendering:\n\n- no raw `**` marks\n- clearer blocks" },
    failed: [["cd /Users/me/.claude/skills/orchestrator\ngrep -n colour craft.md", "grep: craft.md: No such file or directory", 2], ["git -C /Users/me/work/morphise merge --ff-only origin/main", "fatal: Not possible to fast-forward, aborting.", 128], ["rmdir /Users/me/work/morphise/.claude/worktrees", "rmdir: worktrees: Directory not empty", null]].map(([command, note, exitCode], index) => ({ ...failure, id: `long${index}`, command: command as string, note: note as string, exitCode: exitCode as number | null })),
    questions: [{ id: "q9", ...ref, text: "Merge **#244** and run `npm test`?", answers: ["Yes", "No"] }], paste: [{ id: "p9", ...ref, label: "Slack reply", text: "**Shipped.** The panel now:\n\n1. shows `code`\n2. opens replies" }],
    activity: [
      turn({ text: "**Bottom line:** All six items are done, and `0.209.0` is [released](https://example.com/r). Nothing else needs you **unless the revi…", reply: "**Bottom line:** All six items are done, and `0.209.0` is [released](https://example.com/r).\n\n## What changed\n\n| File | Why |\n| --- | --- |\n| `panel.tsx` | layout |\n\n- one\n- two\n\n```sh\nnpm test\n```" }),
      turn({ turnId: "t2", outcome: "failed", text: "## Implementation: a calmer panel **Bottom line:** the new layout is built" })] } },
  finished: { brief: { ...base, steps: [{ text: "Fix", status: "completed" }], files: [planFile] }, workspace: {} },
  uncommitted: { brief: { ...base, files: [planFile] }, workspace: { gitRuntime: { currentBranch: "fix-login", isDirty: true, aheadOfOrigin: 2 } } },
  detached: { brief: base, workspace: { gitRuntime: { currentBranch: null, isDirty: false } } },
  unread: { brief: base, workspace: { gitRuntime: null } },
  checkout: { brief: base, workspace: { workspaceKind: "local_checkout", gitRuntime: { isPaseoOwnedWorktree: false } } },
  // What a chat left in git: a worktree to remove, one that holds work, a merged branch and a main checkout behind.
  leftovers: { brief: { ...base, title: "Ship the export" } },
  child: { brief: { ...base, parentAgentId: "lead" }, workspace: {} },
  // A long chat at work: the running turn, turns with steps and edits, older ones whose reply is read on a press, many pull requests.
  chat: { brief: { ...base, state: "working", title: "Release the export", steps: [{ text: "Write the export", status: "completed" }, { text: "Release it", status: "in_progress" }],
    prs: Array.from({ length: 9 }, (_, index) => ({ url: `https://github.com/acme/web/pull/${index + 1}`, number: index + 1, repo: "acme/web", at, status: { state: index === 4 ? "open" as const : "merged" as const, checks: "success" as const, review: null, fetchedAt: at } })),
    changed: [{ path: "src/reports/page.tsx", name: "page.tsx", created: false, at: "2026-12-25T08:34:00Z" }, { path: "/Users/me/work/web/src/reports/export.ts", name: "export.ts", created: true, at: "2026-12-25T08:40:00Z" }],
    activity: [turn({ turnId: "t9", text: "", request: "Now **release** it", endedAt: "2026-12-25T09:02:00Z" }),
      turn({ turnId: "t8", at: "2026-12-25T08:30:00Z", text: "The export works.", request: "Add an export to the reports page", edits: 3, finished: ["Write the export"], endedAt: "2026-12-25T08:42:00Z", asked: "Should I release it now?" }),
      turn({ turnId: "t7", at: "2026-12-25T08:00:00Z", text: "Stopped halfway.", request: "Try the other library", outcome: "canceled", endedAt: "2026-12-25T08:05:00Z" }),
      ...Array.from({ length: 6 }, (_, index) => turn({ turnId: null, at: `2026-12-24T0${8 - index}:00:00Z`, text: `Answer ${6 - index}`, request: `Question ${6 - index}`, replyKept: true }))] } },
  team: { brief: base, members: ["verify", "memory", "desktop", "goals", "followup"].map(title => ({ agentId: title, title, state: title === "memory" ? "done" as const : "working" as const, goal: "You are " + title + ". Your brief from coordinator", needsYou: 0 })) },
  empty: { brief: null },
  native: { brief: base },
  successCalls: { brief: base },
  offlineCalls: { brief: base, members: [{ agentId: "missing", title: "Offline chat", state: "idle", goal: null, needsYou: 0 }] },
  permission: { brief: { ...base, permissions: [{ id: "permission", title: "Review command" }] } },
  lead: { brief: base, members: [{ agentId: "kid-1", title: "API part", state: "working", goal: "Add the endpoint", needsYou: 0 }, { agentId: "kid-2", title: "UI part", state: "waiting", goal: "Add the button", needsYou: 1 }], swarm: { version: 1, leadId: "chat", status: "proposed", summary: "Add CSV export", parts: [{ title: "API", goal: "Add the endpoint", files: ["server/api.ts"], done: "tests pass" }, { title: "UI", goal: "Add the button", files: ["server/api.ts", "client/button.tsx"], done: "button shows" }], ownWorktrees: true, members: [], proposedAt: at, startedAt: null, resultsSentAt: null, error: null, model: "claude/opus-4", mode: "bypassPermissions", autoAccept: false } },
};

window.fixture = { situation: "slack", sent: [] as string[], dismissed: [] as string[], started: [] as unknown[], opened: [] as string[], links: [] as string[], fresh: [] as unknown[], trashed: [] as string[], archives: [] as unknown[], answer: null as unknown };
const workspace = { id: "w1", name: "fix-login", title: null, projectId: "p", projectDisplayName: "web", projectRootPath: "/web", projectKind: "git", workspaceKind: "worktree", workspaceDirectory: "/w", status: "done", archivingAt: null, gitRuntime: { currentBranch: "fix-login", isDirty: false, aheadOfOrigin: 2, isPaseoOwnedWorktree: true }, scripts: [] };
// What the host app gives the panel: this host's workspaces and chats.
window.host = { workspaces: () => { const given = situations[window.fixture.situation]!.workspace; return given ? [{ ...workspace, ...given, gitRuntime: given.gitRuntime === null ? null : { ...workspace.gitRuntime, ...(given.gitRuntime as object | undefined) } }] : []; }, agents: [{ id: "chat", workspaceId: "w1", parentAgentId: null }, { id: "other", workspaceId: "w1", parentAgentId: null }, { id: "kid", workspaceId: "w1", parentAgentId: "other" }] };
const leftovers = [
  { id: "wt-export", kind: "worktree", name: "export", blocked: null, notes: ["Branch feature/export stays; origin/main has all its commits.", "Files git ignores, such as .env, go with the folder."], running: false },
  { id: "wt-draft", kind: "worktree", name: "export-draft", blocked: "It has uncommitted files, and removing the folder deletes them: src/export.ts.", notes: [], running: false },
  { id: "br-old", kind: "branch", name: "feature/export-first-try", blocked: null, notes: ["origin/main has all its commits. Its copy on origin stays."], running: false },
  { id: "ff-web", kind: "forward", name: "web", blocked: null, notes: ["Its main is 7 commits behind origin/main, as of the last fetch."], running: false },
];
const counted = { turns: 15, steps: 245, inputTokens: 92_000_000, cachedTokens: 91_200_000, cacheWriteTokens: 957_100, outputTokens: 141_500, timedOutputTokens: 141_500, modelMs: 1_648_000, toolMs: 840_000, ttftMs: 5000, ttftSteps: 1 };
window.fixture.statsReady = { status: "ready", provider: "claude", partial: false, stats: counted, tools: {} };
Object.assign(window.fixture, { stats: window.fixture.statsReady, closed: [], panels: [] });
const client = {
  workspaceLayout: () => ({ get: () => ({ focusedTabId: "chat-tab", tabs: [{ id: "chat-tab", panelId: "paseo/agent", params: { agentId: "chat" }, paneId: "target" }] }) }),
  openPanel: (...given: unknown[]) => { window.fixture.panels.push(given); },
  rpc: async (contract: { name: string }, input: Record<string, unknown>) => {
    const current = situations[window.fixture.situation]!;
    if (contract.name === "steps.support") return window.fixture.stepsSupport ?? { status: "available", reason: "" };
    if (contract.name === "activities.rebuild") { window.fixture.lastRebuild = input; window.fixture.rebuilds = (window.fixture.rebuilds ?? 0) + 1; window.fixture.fresh.push(input.fresh ?? null); }
    if (contract.name === "activities.read" || contract.name === "activities.rebuild") return { brief: current.brief && { ...current.brief, title: window.fixture.named ?? current.brief.title, questions: current.brief.questions.filter((q) => !window.fixture.dismissed.includes(q.id)), failed: current.brief.failed.filter((f) => !window.fixture.dismissed.includes(f.id)), files: current.brief.files.filter((f) => !window.fixture.dismissed.includes(f.id) && !window.fixture.trashed.includes(f.id)) }, members: current.members ?? [], helper: true };
    if (contract.name === "activities.dismiss") { window.fixture.dismissed.push(input.itemId); return { ok: true }; }
    if (contract.name === "activities.trash-file") { window.fixture.trashed.push(input.itemId); return { ok: true }; }
    if (contract.name === "activities.close-out") { if (window.fixture.closeOutFails) throw new Error("Paseo is not connected yet"); return { items: window.fixture.situation === "leftovers" ? leftovers.filter((item) => !window.fixture.closed.includes(item.id) && !window.fixture.dismissed.includes(item.id)).map((item) => ({ ...item, running: window.fixture.slow === item.id })) : [] }; }
    if (contract.name === "activities.close-out-run") { if (window.fixture.closeOutError) throw new Error(window.fixture.closeOutError); if (window.fixture.slowNext) { window.fixture.slow = input.itemId; return { done: false }; } window.fixture.closed.push(input.itemId); return { done: true }; }
    if (contract.name === "morphise.stats.read") return window.fixture.stats;
    if (contract.name === "activities.reply") { if (window.fixture.replyFails) throw new Error("offline"); return { reply: input.at === "2026-12-24T03:00:00Z" ? null : `## Reply of ${input.at}` }; }
    if (contract.name === "titles.start") { window.fixture.naming = input.agentId; return { jobId: "job-1" }; }
    if (contract.name === "titles.status") { if (window.fixture.nameFails) return { state: "failed", error: "no answer" }; if (!window.fixture.nameReady) return { state: "running" }; window.fixture.named = "Export hangs"; return { state: "done", title: "Export hangs" }; }
    if (contract.name === "swarm.read") {
      if (window.fixture.legacyRunning && current.swarm?.status === "proposed") current.swarm = { ...current.swarm, status: "running", members: [{ agentId: "kid-1", title: "API part", result: null, latest: null, gone: false }, { agentId: "kid-2", title: "UI part", result: "done", latest: null, gone: false }] };
      return current.swarm ?? null;
    }
    if (contract.name === "swarm.start-board") { window.fixture.approved = input; return { started: true }; }
    if (contract.name === "swarm.start") { window.fixture.started.push(input); current.swarm = { ...current.swarm!, status: "running", members: [{ agentId: "kid-1", title: "API part", result: null, latest: null, gone: false }, { agentId: "kid-2", title: "UI part", result: "done", latest: null, gone: false }] }; return current.swarm; }
    if (contract.name === "swarm.finish") { window.fixture.finished = true; current.members = current.members?.filter(m => m.agentId !== "kid-1"); current.swarm = { ...current.swarm!, resultsSentAt: at }; return current.swarm; }
    if (contract.name === "swarm.discard") { current.swarm = { ...current.swarm!, status: "discarded" }; return current.swarm; }
    throw new Error(contract.name);
  },
  paseo: { workspaces: { ref: (id: string) => ({ archive: async (options?: unknown) => { window.fixture.archives.push([id, options ?? null]); return window.fixture.answer ?? { archivedAt: at, error: null }; } }) }, agents: { ref: () => ({ send: async (text: string) => { if (window.fixture.sendFails) throw new Error("offline"); window.fixture.sent.push(text); }, timeline: { subscribe: (handler: (update: unknown) => void) => { window.fixture.emit = handler; return () => { window.fixture.emit = null; }; }, refetch: async () => window.fixture.situation === "offlineCalls" ? Promise.reject(new Error("offline")) : window.fixture.situation === "native" ? new Promise(resolve => { window.fixture.history = resolve; }) : ({ entries: ["successCalls", "team"].includes(window.fixture.situation) ? completedCalls : window.fixture.situation === "chat" ? [{ item: { type: "tool_call", name: "Bash", status: "running", detail: { type: "shell", command: "npm run build" } } }] : [] }) } }) } },
};
// What the daemon answers for the project's artifacts; `fixture.artifacts` is the list.
const agentRef = client.paseo.agents.ref;
client.paseo.agents.ref = () => {
  const handle = agentRef(), refetch = handle.timeline.refetch;
  handle.timeline.refetch = async () => {
    if (window.fixture.delayActivity) return new Promise(resolve => { window.fixture.activityHistory = resolve; });
    if (window.fixture.activityEntries) return { entries: window.fixture.activityEntries };
    return refetch();
  };
  return handle;
};
const artifact = (id: string, given: Record<string, unknown>) => ({ id, title: id, description: null, filename: `${id}.md`, kind: "markdown", mime: "text/markdown", size: 2048, createdAt: at, updatedAt: at, agentId: "chat", agentTitle: "Fix login", provider: "claude", workspaceId: "w1", workspaceName: "fix-login", sourcePath: null, origin: "tool", ...given });
window.fixture.artifactSets = {
  none: [],
  mixed: [artifact("local", { title: "Workspace report" }), artifact("foreign", { title: "Other workspace report", workspaceId: "w2" }), artifact("unknown", { title: "Unknown workspace report", workspaceId: null })],
  some: [artifact("other-notes", { title: "Queue notes", agentId: "other", agentTitle: "Look into the queue", workspaceName: "queue" }), artifact("report", { title: "Export report", origin: "auto" }), ...Array.from({ length: 5 }, (_, index) => artifact(`old-${index}`, { title: `Old report ${index}`, agentId: "gone", agentTitle: null, kind: "image", filename: `old-${index}.png` }))],
};
window.fixture.artifacts = "none";
window.replacePreviousSteps = (requestId: string) => {
  const brief = situations.oldsteps!.brief!;
  situations.oldsteps!.brief = { ...brief, stepsSource: { ...brief.stepsSource!, requestId }, steps: brief.steps.map((step, index) => index === 0 ? { ...step, text: "Earlier project port" } : step) };
};
window.replaceStepContent = (unknown = false) => {
  const name = unknown ? "unknownsteps" : "oldsteps";
  const brief = situations[name]!.brief!;
  situations[name]!.brief = { ...brief, steps: brief.steps.map((step, index) => index === 0 ? { ...step, text: `${step.text} changed` } : step) };
};
const currentSteps = situations.working!.brief!.steps;
window.replaceCurrentSteps = (clear: boolean) => {
  situations.working!.brief = { ...situations.working!.brief!, steps: clear ? [] : currentSteps };
  window.fixture.emit({ event: { type: "rewind" } });
};
window.host.rpc = async (name: string, input: Record<string, unknown>) => {
  if (name === "activities.find-turns") return { matches: input.query === "missing" ? [] : [at] };
  if (name === "chat-finder.find") return { chatsRead: 1, limited: false, failed: 0, hits: [{ agentId: "chat", chat: "This chat", seq: 1, role: "user", text: "Matching chat prompt", before: "Earlier message", after: "Later reply" }] };
  if (name === "chat-finder.sessions") return { limited: false, sessions: [{ id: "chat", title: "Current session", status: "idle", archived: false }, { id: "old", title: "Old session", status: "closed", archived: true }] };
  if (name === "artifacts.list") { window.fixture.artifactsRequest = input; if (window.fixture.artifacts === "broken") throw new Error("The store is locked."); return { projectName: "web", storeDir: "/s", artifacts: window.fixture.artifactSets[window.fixture.artifacts].filter((record: { workspaceId: string }) => input.scope !== "workspace" || record.workspaceId === input.workspaceId) }; }
  if (name === "artifacts.preview") return { kind: "markdown", text: "# Export numbers", truncated: false };
  if (name === "artifacts.delete") { window.fixture.artifactSets.some = window.fixture.artifactSets.some.filter((entry: { id: string }) => entry.id !== input.id); return { deleted: true }; }
  if (name === "artifacts.open") { window.fixture.shown = input; return { path: "/s/report.md" }; }
  return null;
};
const completedCalls = ["Checkbrief", "Swarmplan", "Reviewprefer"].map(callId => ({
  item: { type: "tool_call", callId, status: "completed", detail: { type: "sub_agent", subAgentType: callId } },
}));

const teamStatus = { hasSwarm: true, title: "Release checks", activeCount: 4, waitingCount: 2, state: "running" } as const;
const stoppedTeam = { ...teamStatus, state: "stopped" } as const;
const Panel = createActivitiesPanel(client as never, { artifacts: true, stats: true, team: {
  subscribe: () => () => {},
  read: (id) => id === "chat" && window.fixture.situation === "team" ? teamStatus : window.fixture.situation === "offlineCalls" ? stoppedTeam : null,
  open: (_, target) => { window.fixture.teamOpened = target; },
} }) as unknown as (props: Record<string, unknown>) => React.ReactNode;
const PanelWithoutArtifacts = createActivitiesPanel(client as never) as unknown as (props: Record<string, unknown>) => React.ReactNode;
const Sidebar = createActivitiesSidebar(client as never, { artifacts: true, stats: true }) as unknown as (props: Record<string, unknown>) => React.ReactNode;
const root = createRoot(document.getElementById("root") as never);
const light = { surface0: "#ffffff", surface1: "#f4f4f5", surface2: "#e4e4e7", foreground: "#18181b", foregroundMuted: "#66666e", border: "#dcdce0", accent: "#1f5fd0", accentForeground: "#ffffff", statusWarning: "#9a6700", statusDanger: "#c0362c", statusSuccess: "#1a7f45" };
window.render = (situation: string, compact: boolean, scheme: "dark" | "light" = "dark", artifacts = "none") => {
  window.fixture.situation = situation === "closed" ? "empty" : situation;
  window.fixture.artifacts = artifacts;
  const Shown = (situation === "finder" ? Finder : situation === "sessions" ? WorkspaceSessions : situation === "closed" ? Sidebar : artifacts === "off" ? PanelWithoutArtifacts : Panel) as (props: Record<string, unknown>) => React.ReactNode;
  root.render(
    <QueryClientProvider key={`${situation}:${artifacts}`} client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <Shown params={{ agentId: "chat" }} workspaceId="w1" host={{ id: "local", label: "This Mac" }} theme={{ colors: scheme === "light" ? light : colors } as never} layout={{ compact, platform: "web" }} tab={{ id: "tab", state: undefined, setModified: () => {}, setState: () => {}, setTitle: (title: string | null) => { window.fixture.title = title; } }} navigation={situation === "offlineCalls" ? undefined : { openAgent: ({ agentId }: { agentId: string }) => window.fixture.opened.push(agentId), openWorkspace: () => {} }} />
    </QueryClientProvider>,
  );
};
