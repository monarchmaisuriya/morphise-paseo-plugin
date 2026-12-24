import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { expect, it } from "vitest";
import { WorkStore } from "./work-store";

it("fills a missing turn-start title at completion without changing runtime", async () => {
  const root = await mkdtemp(join(tmpdir(), "work-title-"));
  try {
    let now = 1000;
    const store = new WorkStore(join(root, "records.json"), () => now);
    await store.start({ id: "agent", workspaceId: "workspace", provider: "fake", title: null }, "turn");
    now = 2000;
    await store.end("agent", "turn", "completed", "Resolved chat name");
    expect((await store.calendar(0, 3000)).intervals[0]).toMatchObject({ title: "Resolved chat name", startAt: 1000, endAt: 2000, uncertain: false });
  } finally { await rm(root, { recursive: true, force: true }); }
});

it("records duplicate turns once and marks unfinished intervals uncertain after restart", async () => {
  const root = await mkdtemp(join(tmpdir(), "work-calendar-"));
  try {
    let now = 1000; const file = join(root, "records.json"), store = new WorkStore(file, () => now);
    const actor = { id: "agent", workspaceId: "workspace", provider: "fake", title: "Test" };
    await store.start(actor, "turn"); await store.start(actor, "turn"); now = 2000;
    expect((await store.calendar(0, 3000)).intervals).toHaveLength(1);
    const record = (await new WorkStore(file, () => now).calendar(0, 3000)).intervals[0]!;
    expect(record).toMatchObject({ endAt: 1000, outcome: "interrupted", uncertain: true });
  } finally { await rm(root, { recursive: true, force: true }); }
});

it("ignores late mismatched ends and never invents a start for an orphan end", async () => {
  const root = await mkdtemp(join(tmpdir(), "work-events-"));
  try {
    let now = 1000; const store = new WorkStore(join(root, "records.json"), () => now);
    const actor = { id: "agent", workspaceId: "workspace", provider: "fake", title: "Task" };
    await store.end("agent", "orphan", "completed");
    expect((await store.calendar(0, 5000)).intervals).toHaveLength(0);
    await store.start(actor, "first"); now = 2000; await store.start(actor, "second");
    await store.end("agent", "first", "completed");
    expect((await store.calendar(0, 5000)).intervals[1]!.endAt).toBeNull();
    now = 3000; await store.end("agent", "second", "completed");
    expect((await store.calendar(0, 5000)).intervals[1]).toMatchObject({ startAt: 2000, endAt: 3000, uncertain: false });
  } finally { await rm(root, { recursive: true, force: true }); }
});

it("marks null-ID intervals uncertain and does not close a real-ID turn with a null end", async () => {
  const root = await mkdtemp(join(tmpdir(), "work-null-turn-"));
  try {
    let now = 1000; const store = new WorkStore(join(root, "records.json"), () => now);
    const actor = { id: "agent", workspaceId: "workspace", provider: "fake", title: "Task" };
    await store.start(actor, null); now = 2000; await store.end("agent", null, "completed");
    await store.start(actor, "real"); now = 3000; await store.end("agent", null, "completed");
    const values = (await store.calendar(0, 5000)).intervals;
    expect(values[0]).toMatchObject({ uncertain: true, startAt: 1000, endAt: 2000 });
    expect(values[1]).toMatchObject({ turnId: "real", endAt: null, uncertain: false });
  } finally { await rm(root, { recursive: true, force: true }); }
});

it("does not overwrite corrupt storage", async () => {
  const root = await mkdtemp(join(tmpdir(), "work-corrupt-"));
  try {
    const file = join(root, "records.json"); await writeFile(file, "not-json");
    await expect(new WorkStore(file).calendar(0, 1000)).rejects.toThrow("could not be loaded");
    expect(await readFile(file, "utf8")).toBe("not-json");
  } finally { await rm(root, { recursive: true, force: true }); }
});

it("prunes terminal history without dropping running intervals", async () => {
  const root = await mkdtemp(join(tmpdir(), "work-retention-"));
  try {
    let now = 1000; const store = new WorkStore(join(root, "records.json"), () => now);
    const actor = { id: "agent", workspaceId: "workspace", provider: "fake", title: "Task" };
    await store.start(actor, "old"); now = 2000; await store.end("agent", "old", "completed");
    now = 91 * 86400000; await store.start(actor, "new");
    expect(await store.calendar(0, now + 1)).toMatchObject({ pruned: 1, intervals: [{ turnId: "new", endAt: null }] });
  } finally { await rm(root, { recursive: true, force: true }); }
});

it("drops saved checkpoints and keeps calendar intervals", async () => {
  const root = await mkdtemp(join(tmpdir(), "work-legacy-"));
  try {
    const file = join(root, "records.json");
    const interval = { id: "i", agentId: "agent", workspaceId: "w", provider: "fake", title: "Task", turnId: "t", startAt: 100, endAt: 200, outcome: "completed", uncertain: false };
    await writeFile(file, JSON.stringify({ version: 1, recordingSince: 0, pruned: 0, checkpoints: { w: { workspaceId: "w", revision: 1, fields: { goal: "old" }, author: "user", updatedAt: null } }, intervals: [interval] }));
    expect((await new WorkStore(file, () => 300).calendar(0, 300)).intervals).toEqual([interval]);
    expect(JSON.parse(await readFile(file, "utf8")).checkpoints).toEqual({});
  } finally { await rm(root, { recursive: true, force: true }); }
});
