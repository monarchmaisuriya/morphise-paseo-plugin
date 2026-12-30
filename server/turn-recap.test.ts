import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { EMPTY_DOCUMENT, type ProfileDocument } from "../shared/document";
import { createTurnRecap, turnDetails } from "./turn-recap";

const documentWith = (recap: boolean): ProfileDocument => {
  const document = structuredClone(EMPTY_DOCUMENT);
  const layout = document.layouts.find((item) => item.id === document.activeLayout);
  if (layout) layout.profile.chat = { recap };
  return document;
};

const LS = { type: "shell", command: "ls", output: "a" };
const EDIT = { type: "edit", filePath: "src/a.ts", unifiedDiff: "@@ -1 +1,2 @@\n-a\n+b\n+c" };

function fakePaseo(detail: Record<string, unknown> = EDIT) {
  const append = vi.fn(async (_row: unknown) => undefined);
  const prompt = new Date(Date.now() - 5000).toISOString();
  const entries = [
    { item: { type: "user_message", text: "Go" }, timestamp: prompt, seqStart: 7, turnId: "t1" },
    { item: { type: "tool_call", callId: "c1", name: detail.type === "edit" ? "Edit" : "Bash", detail, status: "completed", error: null }, timestamp: prompt, seqStart: 8, turnId: "t1" },
  ];
  const refetch = vi.fn(async (_options: unknown) => ({ entries }));
  const paseo = { agents: { ref: () => ({ timeline: { refetch, append } }) } };
  return { paseo: paseo as never, append, entries, refetch };
}

const turn = (parentAgentId: string | null = null) => ({ agent: { id: "a1", parentAgentId }, turnId: "t1", outcome: { kind: "completed" as const } });

describe("turn recap hook", () => {
  beforeEach(() => {
    vi.spyOn(Date, "now").mockReturnValue(Date.parse("2026-12-09T10:00:10.000Z"));
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("keeps an ended turn's recap when a newer prompt predates the delayed hook", async () => {
    const { paseo, append, entries } = fakePaseo();
    entries.push(
      { item: { type: "user_message", text: "Next" }, timestamp: "2026-12-09T10:00:08.000Z", seqStart: 9, turnId: "t2" },
      { item: { type: "tool_call", callId: "c2", name: "Edit", detail: { ...EDIT, filePath: "src/newer.ts" }, status: "completed", error: null }, timestamp: "2026-12-09T10:00:09.000Z", seqStart: 10, turnId: "t2" },
    );
    await createTurnRecap({ read: async () => ({ status: "ready", revision: "1", values: documentWith(true) }) })(turn(), { paseo });
    expect(append).toHaveBeenCalledTimes(1);
    expect(append.mock.calls[0]?.[0]).toMatchObject({ id: "turn-recap:7@2026-12-09T10:00:05.000Z:t1", data: { calls: 1, outcome: "completed", files: [{ path: "src/a.ts", added: 2, removed: 1 }] } });
  });

  it("appends one recap row after a top-level turn when the setting is on", async () => {
    const { paseo, append, refetch } = fakePaseo();
    await createTurnRecap({ read: async () => ({ status: "ready", revision: "1", values: documentWith(true) }) })(turn(), { paseo });
    expect(append).toHaveBeenCalledTimes(1);
    expect(refetch).toHaveBeenCalledWith({ direction: "tail", limit: 200, wholeTurns: true });
    expect(append.mock.calls[0]?.[0]).toMatchObject({ type: "plugin", id: expect.stringMatching(/^turn-recap:7@.+:t1$/), kind: "turn-recap", version: 1, data: { calls: 1, outcome: "completed", files: [{ path: "src/a.ts", added: 2, removed: 1 }] } });
  });

  it("leaves background helpers alone, without reading them: they may be deleted already", async () => {
    const { paseo, append, refetch } = fakePaseo();
    const ended = turn();
    await createTurnRecap({ read: async () => ({ status: "ready", revision: "1", values: documentWith(true) }) })({ ...ended, agent: { ...ended.agent, background: true } }, { paseo });
    expect(refetch).not.toHaveBeenCalled();
    expect(append).not.toHaveBeenCalled();
  });

  it("adds nothing after a finished turn that changed no file and had no failure", async () => {
    const { paseo, append } = fakePaseo(LS);
    await createTurnRecap({ read: async () => ({ status: "ready", revision: "1", values: documentWith(true) }) })(turn(), { paseo });
    expect(append).not.toHaveBeenCalled();
  });

  it("reads only exact-turn model metrics without inventing structured usage from formatted values", async () => {
    const entries = [
      { turnId: "t1", turnMetrics: [{ label: "Model", value: "ended-model" }, { label: "Tokens", value: "12.4K ↑ · 3.2K ↓" }, { label: "Cost", value: "<$0.001" }] },
      { turnId: "t2", turnMetrics: [{ label: "Model", value: "newer-model" }] },
    ];
    expect(await turnDetails(entries, "t1")).toEqual({ model: "ended-model", thinking: null, usage: null });
  });

  it("preserves the exact turn's provider model label regardless of case", () => {
    expect(turnDetails([{ turnId: "t1", turnMetrics: [{ label: "MODEL", value: "ended-model" }] }], "t1")).toEqual({ model: "ended-model", thinking: null, usage: null });
  });

  it("does not copy newer agent state into an ended turn's details", async () => {
    const { append, entries } = fakePaseo();
    const handle = {
      timeline: { refetch: async () => ({ entries: [...entries, { turnId: "t1", turnMetrics: [{ label: "Model", value: "ended-model" }], item: { type: "assistant_message", text: "Done" }, timestamp: "2026-12-09T10:00:06.000Z", seqStart: 9 }] }), append },
      refresh: async () => undefined,
      current: () => ({ model: "newer-model", effectiveThinkingOptionId: "high", lastUsage: { inputTokens: 999, outputTokens: 888, totalCostUsd: 2 } }),
    };
    const paseo = { agents: { ref: () => handle } } as never;
    await createTurnRecap({ read: async () => ({ status: "ready", revision: "1", values: documentWith(true) }) })(turn(), { paseo });
    expect(append.mock.calls[0]?.[0]).toMatchObject({ data: { details: { model: "ended-model", thinking: null, usage: null } } });
  });

  it("adds nothing when the hook has no turn identity", async () => {
    const { paseo, append } = fakePaseo();
    await createTurnRecap({ read: async () => ({ status: "ready", revision: "1", values: documentWith(true) }) })({ ...turn(), turnId: null }, { paseo });
    expect(append).not.toHaveBeenCalled();
  });

  it("does not substitute the latest turn when the ended turn is absent", async () => {
    const { paseo, append } = fakePaseo();
    await createTurnRecap({ read: async () => ({ status: "ready", revision: "1", values: documentWith(true) }) })({ ...turn(), turnId: "absent" }, { paseo });
    expect(append).not.toHaveBeenCalled();
  });

  it("does not infer turn ownership from timestamps when entries have no IDs", async () => {
    const { append, entries } = fakePaseo();
    const paseo = { agents: { ref: () => ({ timeline: { refetch: async () => ({ entries: entries.map(({ turnId, ...entry }) => entry) }), append } }) } } as never;
    await createTurnRecap({ read: async () => ({ status: "ready", revision: "1", values: documentWith(true) }) })(turn(), { paseo });
    expect(append).not.toHaveBeenCalled();
  });

  it("leaves optional details empty when exact-turn metrics are unavailable", () => {
    expect(turnDetails([{ turnId: "t2", turnMetrics: [{ label: "Model", value: "newer-model" }] }], "t1")).toBeNull();
    expect(turnDetails([{ turnId: "t1" }], "t1")).toBeNull();
    expect(turnDetails([{ turnMetrics: [{ label: "Model", value: "unbound-model" }] }], null)).toBeNull();
  });

  it("preserves a failed turn's outcome and error without file changes", async () => {
    const { paseo, append } = fakePaseo(LS);
    await createTurnRecap({ read: async () => ({ status: "ready", revision: "1", values: documentWith(true) }) })({ ...turn(), outcome: { kind: "failed", error: { message: "provider failed" } } }, { paseo });
    expect(append.mock.calls[0]?.[0]).toMatchObject({ data: { outcome: "failed", error: "provider failed", calls: 1, files: [], details: null } });
  });

  it("preserves a canceled turn's reason without file changes", async () => {
    const { paseo, append } = fakePaseo(LS);
    await createTurnRecap({ read: async () => ({ status: "ready", revision: "1", values: documentWith(true) }) })({ ...turn(), outcome: { kind: "canceled", reason: "stopped" } }, { paseo });
    expect(append.mock.calls[0]?.[0]).toMatchObject({ data: { outcome: "canceled", error: "stopped", calls: 1, files: [] } });
  });

  it("adds nothing when the setting is off, or for a sub-agent", async () => {
    const off = fakePaseo();
    await createTurnRecap({ read: async () => ({ status: "ready", revision: "1", values: documentWith(false) }) })(turn(), { paseo: off.paseo });
    expect(off.append).not.toHaveBeenCalled();
    const sub = fakePaseo();
    await createTurnRecap({ read: async () => ({ status: "ready", revision: "1", values: documentWith(true) }) })(turn("parent"), { paseo: sub.paseo });
    expect(sub.append).not.toHaveBeenCalled();
  });
});
