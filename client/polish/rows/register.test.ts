import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ChatSettings } from "../../../shared/chat-view";
import { polishPrefs } from "../../../shared/polish/prefs";
import type { RowActions } from "../../chat-rows";
import { setPrefs } from "../prefs";
import { currentRowSetup } from "./look";
import { registerChatRows, registerRowRenderers } from "./register";
import { noteShownAgent } from "./steps";

// The transformers as Paseo would call them; the row components are not drawn here.
const platform = vi.hoisted(() => ({ OS: "web" }));
vi.mock("react-native", () => ({ Platform: platform }));
vi.mock("./tool-row", () => ({ ToolItem: () => null }));
vi.mock("./thought-row", () => ({ ThoughtItem: () => null }));
vi.mock("./steps-row", () => ({ StepsItem: () => null }));
vi.mock("./todo-row", () => ({ TodoItem: () => null }));
vi.mock("./plan-row", () => ({ PlanItem: () => null }));
vi.mock("./notice-row", () => ({ NoticeItem: () => null }));
vi.mock("../web/dom", () => ({ openAgentIds: () => [], subagentPaneShown: () => false, watchDom: () => () => {} }));
vi.mock("../../steps-card", () => ({ CHAT_STEPS_KIND: "steps-card", chatStepsSchema: {}, createChatStepsRow: () => () => null }));

type Transform = (input: { item: unknown; phase: "streaming" | "complete" }) => { items: { kind: string; data: Record<string, unknown> }[] } | undefined;

function fakeClient() {
  const transformers = new Map<string, Transform>();
  const renderers: string[] = [];
  const client = {
    addTimelineTransformer: (t: { query: { itemType: string }; transform: Transform }) => (transformers.set(t.query.itemType, t.transform), () => transformers.delete(t.query.itemType)),
    addTimelineRenderer: (r: { kind: string }) => (renderers.push(r.kind), () => renderers.splice(renderers.indexOf(r.kind), 1)),
    paseo: { agents: { ref: () => ({ timeline: { refetch: async () => ({ entries: [] }), subscribe: () => Object.assign(() => {}, { ready: new Promise(() => {}) }) } }) } },
  };
  return { client: client as unknown as Parameters<typeof registerChatRows>[0], transformers, renderers };
}

const actions = {} as RowActions;
const call = (detail: Record<string, unknown>, status = "completed", extra: Record<string, unknown> = {}) => ({ type: "tool_call", callId: "c1", name: "Bash", detail, status, error: null, ...extra });

function register(chat: ChatSettings | undefined, hidden: string[] = [], stepsInChat = false) {
  setPrefs(polishPrefs(chat));
  const fake = fakeClient();
  const stop = registerChatRows(fake.client, actions, { chat, hidden, stepsInChat });
  const run = (itemType: string, item: unknown, phase: "streaming" | "complete" = "complete") => fake.transformers.get(itemType)?.({ item, phase });
  return { ...fake, stop, run };
}

describe("chat rows in the timeline", () => {
  beforeEach(() => {
    platform.OS = "web";
  });

  it("draws nothing with the master switch off, but still hides whole row types", () => {
    const { run, transformers, stop } = register({ enabled: false }, ["error"]);
    expect([...transformers.keys()]).toEqual(["error"]);
    expect(run("error", { type: "error", message: "x" })).toEqual({ items: [] });
    stop();
  });


  it("draws tool calls as Morphise's compact rows, merged between replies", () => {
    const { run, stop } = register(undefined);
    const row = run("tool_call", call({ type: "shell", command: "npm test", output: "ok" }, "completed", { callId: "solo" }));
    expect(row?.items[0]).toMatchObject({ kind: "polish-steps", data: { head: "t:solo" } });
    expect(currentRowSetup().look.style).toBe("compact");
    stop();
  });


  it("asks Paseo to keep a page an agent drew in view when it folds a turn, but lets its steps fold", () => {
    const { run, stop } = register(undefined);
    const page = run("tool_call", { ...call({ type: "unknown", input: { title: "Radar", html: "<p>hi</p>" }, output: null }), name: "mcp__morphise_pages__html_render" });
    expect(page?.items[0]).toMatchObject({ kind: "polish-html", staysVisibleWhenCollapsed: true });
    const step = run("tool_call", call({ type: "shell", command: "ls", output: "a" }));
    expect(step?.items[0]?.kind).toBe("polish-steps");
    expect(step?.items[0]).not.toHaveProperty("staysVisibleWhenCollapsed");
    stop();
  });


  it("folds steps into one merged row", () => {
    const { run, stop } = register(undefined);
    // A step the followed timelines don't have yet leads a run of one, which the merged row draws as itself.
    expect(run("tool_call", call({ type: "shell", command: "ls" }, "completed", { callId: "m1" }))?.items[0]).toMatchObject({ kind: "polish-steps", data: { head: "t:m1" } });
    expect(run("reasoning", { type: "reasoning", text: "Let me look" })?.items[0]?.kind).toBe("polish-steps");
    stop();
  });


  it("leaves thinking to Paseo while chat rows are off", () => {
    const off = register({ enabled: false });
    expect(off.run("reasoning", { type: "reasoning", text: "why" })).toBeUndefined();
    off.stop();
  });


  it("draws plans, notices and the steps card", () => {
    const { run, stop } = register(undefined);
    expect(run("tool_call", call({ type: "plan", text: "1. Do it" }, "running"))?.items[0]).toMatchObject({ kind: "polish-plan", data: { text: "1. Do it" } });
    expect(run("compaction", { type: "compaction", status: "loading" })?.items[0]).toMatchObject({ kind: "polish-notice", data: { variant: "divider", pulsing: true } });
    expect(run("notification", { type: "notification", level: "error", message: "boom" })?.items[0]).toMatchObject({ kind: "polish-notice", data: { tone: "danger", text: "boom" } });
    stop();
    const card = register(undefined, [], true);
    expect(card.run("todo", { type: "todo", items: [{ text: "a", completed: true }] })?.items[0]).toMatchObject({ kind: "steps-card", data: { steps: [{ text: "a", status: "completed" }] } });
    card.stop();
  });


  it("registers no renderers itself, so a Chat setting change never leaves a drawn row without one", () => {
    for (const stepsInChat of [false, true]) {
      const { renderers, stop } = register(undefined, [], stepsInChat);
      expect(renderers).toEqual([]);
      stop();
    }
  });

  it("registers every chat row renderer at once, whatever the settings (registerRowRenderers)", () => {
    const fake = fakeClient();
    const stop = registerRowRenderers(fake.client, () => ({}) as never);
    expect([...fake.renderers].sort()).toEqual(["polish-notice", "polish-plan", "polish-steps", "polish-thought", "polish-todo", "polish-tool", "steps-card"]);
    stop();
    expect(fake.renderers).toEqual([]);
  });

  it("projects live controls before completion and keeps normal and native streaming replies unchanged", () => {
    const { run, stop } = register(undefined);
    const start = 'Hello\n```morphise-live\n{"type":"range","id":"n","label":"Seats","min":1,"max":8,"step":1,"value":3}';
    const reply = (text: string) => ({ type: "assistant_message", messageId: "one", text });
    expect(run("assistant_message", reply(start), "streaming")).toBeUndefined();
    const live = reply(start + "\n");
    expect(run("assistant_message", live, "streaming")?.items[0]).toMatchObject({ kind: "polish-answer", data: { messageId: "one", streaming: true } });
    expect(run("assistant_message", reply(start + "\n```"), "complete")?.items[0]).toMatchObject({ kind: "polish-answer", data: { messageId: "one" } });
    platform.OS = "ios";
    expect(run("assistant_message", live, "streaming")).toBeUndefined();
    stop();
  });

  it("never redraws prompts, and replies only as image rows", () => {
    const { run, transformers, stop } = register(undefined);
    expect(transformers.has("user_message")).toBe(false);
    expect(run("assistant_message", { type: "assistant_message", text: "Here you go" })?.items[0]).toMatchObject({ kind: "polish-answer", data: { text: "Here you go" } });
    expect(run("assistant_message", { type: "assistant_message", text: "![shot](file:///a.png)" })?.items[0]).toMatchObject({ kind: "polish-answer", staysVisibleWhenCollapsed: true });
    expect(run("assistant_message", { type: "assistant_message", text: "Still writing" }, "streaming")).toBeUndefined();
    stop();
  });

  it("draws the same rows on phones", () => {
    platform.OS = "ios";
    const { transformers, stop } = register(undefined);
    expect(transformers.has("tool_call")).toBe(true);
    stop();
  });


  it("with more chats on screen than it follows, following one never re-shows another (no follow loop)", async () => {
    vi.useFakeTimers();
    try {
      setPrefs(polishPrefs(undefined));
      // Four chats is one more than the three recently shown agents followed; twelve also passes the frozen limit (3 shown + 8 frozen).
      const agents = Array.from({ length: 12 }, (_, i) => `loop-${i}`);
      const steps = new Map(agents.map((id) => [id, [1, 2].map((n) => call({ type: "shell", command: "ls" }, "completed", { callId: `${id}-${n}` }))]));
      let follows = 0;
      const transformers = new Map<string, Transform>();
      const client = {
        addTimelineTransformer: (t: { query: { itemType: string }; transform: Transform }) => (transformers.set(t.query.itemType, t.transform), () => transformers.delete(t.query.itemType)),
        addTimelineRenderer: () => () => {},
        paseo: {
          agents: {
            ref: (id: string) => ({
              timeline: {
                refetch: async () => ({ entries: [{ type: "user_message", text: "go" }, ...steps.get(id)!].map((item, i) => ({ item, timestamp: new Date(i).toISOString() })), endCursor: { seq: 3 } }),
                subscribe: () => (follows++, Object.assign(() => {}, { ready: Promise.resolve() })),
              },
            }),
          },
        },
      } as unknown as Parameters<typeof registerChatRows>[0];
      const stop = registerChatRows(client, actions, { chat: undefined, hidden: [], stepsInChat: false });
      // Each tick Paseo draws every mounted chat; a merged row that wasn't drawn before mounts, and after the pass its effect notes its
      // agent (StepsItem's useEffect), as React runs effects after the commit.
      const drawn = new Map<string, Set<string>>();
      const draw = (id: string) => {
        const before = drawn.get(id) ?? new Set<string>();
        const now = new Set<string>();
        for (const item of steps.get(id)!) {
          const row = transformers.get("tool_call")?.({ item, phase: "complete" })?.items[0];
          if (row?.kind === "polish-steps") now.add(row.data.head as string);
        }
        drawn.set(id, now);
        return [...now].some((head) => !before.has(head));
      };
      const ticks = async (mounted: string[]) => {
        for (let i = 0; i < 20; i++) {
          const mounts = mounted.filter(draw);
          await vi.advanceTimersByTimeAsync(0);
          mounts.forEach((id) => noteShownAgent(id));
          await vi.advanceTimersByTimeAsync(60);
        }
      };
      // The chats open one by one.
      for (let n = 1; n <= agents.length; n++) await ticks(agents.slice(0, n));
      const settled = follows;
      await ticks(agents);
      expect(follows - settled, "no agent is followed again while nothing new happens").toBe(0);
      expect(settled).toBeLessThanOrEqual(agents.length);
      stop();
      await vi.advanceTimersByTimeAsync(0);
    } finally {
      vi.useRealTimers();
    }
  });

  it("hands rows the Morphise options they draw with, and the file actions", () => {
    const { stop } = register(undefined);
    const { look, actions: given } = currentRowSetup();
    expect([look.fold, look.outputLines, look.codeLines, look.paths, look.accent, look.textSize, look.timestamps, look.images]).toEqual(["finished", 12, 30, "relative", null, "medium", true, true]);
    expect(given).toBe(actions);
    stop();
  });

});
