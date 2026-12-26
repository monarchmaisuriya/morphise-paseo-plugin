import { expect, it, vi } from "vitest";
import { ActivityReader } from "../../server/team/activity";
import type { PaseoApi } from "../../server/team/sdk";
import type { Swarm } from "../../server/team/store";
import { setLiveSummary } from "../../server/team/swarm-engine";

vi.mock("../../server/team/swarm-engine", () => ({ setLiveSummary: vi.fn() }));

function fixture() {
  const reader = new ActivityReader();
  const swarm = { id: "board", running: true, members: { lead: { conversation_id: "chat", model: "test" } } } as unknown as Swarm;
  const rows = Array.from({ length: 25569 }, (_, i) => ({ seqStart: i * 3, item: { type: "user_message" } }));
  let epoch = "first";
  const refetch = vi.fn(async ({ limit, cursor }: { limit: number; cursor?: { seq: number } }) => {
    if (!limit) throw new Error("Transport not connected");
    const end = cursor ? cursor.seq / 3 : rows.length;
    const start = Math.max(0, end - limit);
    return { entries: rows.slice(start, end), epoch, hasOlder: start > 0, startCursor: { seq: start * 3, epoch } };
  });
  const handle = { refresh: async () => ({ agent: { provider: "test" } }), timeline: { refetch } };
  const paseo = { agents: { ref: () => handle } } as unknown as PaseoApi;
  return { refresh: (history: boolean) => reader.refresh(paseo, swarm, history), refetch, rows, reset: () => { epoch = "second"; } };
}

it("shares a bounded history scan across board and live polls and counts entries across sequence gaps", async () => {
  const { refresh, refetch, rows } = fixture();
  await Promise.all([refresh(false), refresh(true)]);
  expect(refetch.mock.calls.every(([q]) => q.limit > 0 && q.limit <= 256)).toBe(true);
  expect(refetch.mock.calls.filter(([q]) => !q.cursor)).toHaveLength(1);
  expect(setLiveSummary).toHaveBeenLastCalledWith("chat", expect.objectContaining({ steps: rows.length }));
});

it("extends a known count from the tail and recounts after replacement", async () => {
  const { refresh, refetch, rows, reset } = fixture();
  await refresh(false);
  refetch.mockClear();
  rows.push({ seqStart: rows.length * 3, item: { type: "user_message" } });
  await refresh(true);
  expect(refetch).toHaveBeenCalledTimes(1);
  expect(setLiveSummary).toHaveBeenLastCalledWith("chat", expect.objectContaining({ steps: rows.length }));
  reset();
  rows.length = 50;
  const clock = vi.spyOn(Date, "now").mockReturnValue(Date.now() + 3000);
  try { await refresh(false); } finally { clock.mockRestore(); }
  expect(setLiveSummary).toHaveBeenLastCalledWith("chat", expect.objectContaining({ steps: 50 }));
});
