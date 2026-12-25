// Browser fixture for client/activities-panel.browser.test.ts: the Activities panel over a fake plugin client.
import type React from "react";
// react-dom is the host app's; the test bundles it from the Paseo checkout.
declare function require(name: "react-dom/client"): { createRoot(element: unknown): { render(node: unknown): void } };
const { createRoot } = require("react-dom/client");
import { createActivitiesPanel } from "./activities-panel";
import type { Brief, BriefView } from "../shared/chat-brief";
import type { Swarm } from "../shared/swarm";

declare const window: Record<string, any>;
declare const document: { getElementById(id: string): unknown };

const colors = { surface0: "#141414", surface1: "#222222", surface2: "#333333", foreground: "#eeeeee", foregroundMuted: "#aaaaaa", border: "#555555", accent: "#4c8dff", accentForeground: "#ffffff", statusWarning: "#e0b040", statusDanger: "#e06060", statusSuccess: "#60b080" };
const at = "2026-12-25T09:00:00Z";
const base: Brief = { version: 1, agentId: "chat", parentAgentId: null, title: "Fix login", state: "done", stateSince: at, goal: { text: "Fix the login bug", source: "model" }, labels: ["No files changed"], questions: [], permissions: [], steps: [], prs: [], failed: [], paste: [], source: { text: "Fix the login bug", at, link: null, messageId: "u1" }, activity: [{ turnId: "t1", at, outcome: "completed", text: "Fixed it" }], helperRead: null, updatedAt: at };
const ref = { messageId: "a1", turnId: "t1" };

export const situations: Record<string, { brief: Brief | null; members?: BriefView["members"]; swarm?: Swarm }> = {
  slack: { brief: { ...base, labels: ["2 file changes", "1 of 3 steps done"], source: { ...base.source!, link: "https://acme.slack.com/archives/C1/p1" }, steps: [{ text: "Reproduce", status: "completed" }, { text: "Fix", status: "in_progress" }, { text: "Test", status: "pending" }], prs: [{ url: "https://github.com/acme/web/pull/42", number: 42, repo: "acme/web", at }], questions: [{ id: "q1", ...ref, text: "Remove worktrees after merge?", answers: ["Yes", "No"] }], paste: [{ id: "p1", ...ref, label: "Slack reply", text: "Fixed in #42." }] } },
  prompt: { brief: { ...base, steps: [{ text: "Fix", status: "completed" }] } },
  readonly: { brief: { ...base, labels: ["Read only"], steps: [{ text: "Read logs", status: "completed" }], paste: [{ id: "p2", ...ref, label: "RCA", text: "Root cause: a stale cache." }] } },
  quickfix: { brief: { ...base, prs: [{ url: "https://github.com/acme/web/pull/7", number: 7, repo: "acme/web", at }], failed: [{ id: "f1", ...ref, messageId: null, command: "npm run lint", exitCode: 2 }] } },
  question: { brief: { ...base, labels: ["Answered", "No files changed"], questions: [{ id: "q2", ...ref, text: "Want a write-up?", answers: ["Yes", "No"] }] } },
  working: { brief: { ...base, state: "working", steps: [{ text: "Build", status: "in_progress" }, { text: "Ship", status: "pending" }] } },
  sidebar: { brief: { ...base, state: "working", title: "Paseo Plugins", goal: { text: "1-a, 2-a, 3-a, 4-b", source: "prompt" }, labels: ["115 of 118 steps done"], steps: Array.from({ length: 118 }, (_, index) => ({ text: index === 115 ? "Fix leftover failed job rows" : `Step ${index + 1}`, status: index < 115 ? "completed" as const : index === 115 ? "in_progress" as const : "pending" as const })), prs: [{ url: "https://github.com/getpaseo/plugins/pull/6870", number: 6870, repo: "getpaseo/plugins", at }, { url: "https://github.com/monarchmaisuriya/morphise-paseo-plugin/pull/241", number: 241, repo: "monarchmaisuriya/morphise-paseo-plugin", at }], source: { text: "1-a, 2-a, 3-a, 4-b", at, link: null, messageId: "u1" }, activity: Array.from({ length: 8 }, (_, index) => ({ turnId: `t${index}`, at, outcome: "completed" as const, text: `Turn ${index}` })) } },
  empty: { brief: null },
  lead: { brief: base, members: [{ agentId: "kid-1", title: "API part", state: "working", goal: "Add the endpoint", needsYou: 0 }, { agentId: "kid-2", title: "UI part", state: "waiting", goal: "Add the button", needsYou: 1 }], swarm: { version: 1, leadId: "chat", status: "proposed", summary: "Add CSV export", parts: [{ title: "API", goal: "Add the endpoint", files: ["server/api.ts"], done: "tests pass" }, { title: "UI", goal: "Add the button", files: ["server/api.ts", "client/button.tsx"], done: "button shows" }], ownWorktrees: true, members: [], proposedAt: at, startedAt: null, resultsSentAt: null, error: null, model: "claude/opus-4", mode: "bypassPermissions" } },
};

window.fixture = { situation: "slack", sent: [] as string[], dismissed: [] as string[], started: [] as unknown[], opened: [] as string[], links: [] as string[] };
const client = {
  rpc: async (contract: { name: string }, input: Record<string, unknown>) => {
    const current = situations[window.fixture.situation]!;
    if (contract.name === "activities.rebuild") window.fixture.rebuilds = (window.fixture.rebuilds ?? 0) + 1;
    if (contract.name === "activities.read" || contract.name === "activities.rebuild") return { brief: current.brief && { ...current.brief, questions: current.brief.questions.filter((q) => !window.fixture.dismissed.includes(q.id)), failed: current.brief.failed.filter((f) => !window.fixture.dismissed.includes(f.id)) }, members: current.members ?? [], helper: true };
    if (contract.name === "activities.dismiss") { window.fixture.dismissed.push(input.itemId); return { ok: true }; }
    if (contract.name === "swarm.read") return current.swarm ?? null;
    if (contract.name === "swarm.start") { window.fixture.started.push(input); current.swarm = { ...current.swarm!, status: "running", members: [{ agentId: "kid-1", title: "API part", result: null, latest: null, gone: false }, { agentId: "kid-2", title: "UI part", result: "done", latest: null, gone: false }] }; return current.swarm; }
    if (contract.name === "swarm.finish") { window.fixture.finished = true; current.swarm = { ...current.swarm!, resultsSentAt: at }; return current.swarm; }
    if (contract.name === "swarm.discard") { current.swarm = { ...current.swarm!, status: "discarded" }; return current.swarm; }
    throw new Error(contract.name);
  },
  paseo: { agents: { ref: () => ({ send: async (text: string) => { window.fixture.sent.push(text); }, timeline: { subscribe: (handler: (update: unknown) => void) => { window.fixture.emit = handler; return () => { window.fixture.emit = null; }; } } }) } },
};
const Panel = createActivitiesPanel(client as never) as unknown as (props: Record<string, unknown>) => React.ReactNode;
const root = createRoot(document.getElementById("root") as never);
window.render = (situation: string, compact: boolean) => {
  window.fixture.situation = situation;
  root.render(<Panel key={situation} params={{ agentId: "chat" }} theme={{ colors } as never} layout={{ compact, platform: "web" }} tab={{ id: "tab", state: undefined, setModified: () => {}, setState: () => {}, setTitle: (title: string | null) => { window.fixture.title = title; } }} navigation={{ openAgent: ({ agentId }: { agentId: string }) => window.fixture.opened.push(agentId), openWorkspace: () => {} }} />);
};
