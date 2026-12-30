import { expect, it } from "vitest";
import { pagedTimeline } from "./test-paged-timeline";
import { newestTurnWhole, readBack, readTurn, turnRead } from "./timeline-back";

const rows = (turnId: string, count: number) => Array.from({ length: count }, (_, index) => ({ turnId, item: { type: "tool_call", callId: `${turnId}-${index}` } }));

it("reads all of a turn longer than one page, and stops at the turn before it", async () => {
  const chat = pagedTimeline([...rows("old", 900), ...rows("long", 450)]);
  const turn = await readTurn(chat, "long");
  expect(turn.map((entry) => entry.item.callId)).toEqual(rows("long", 450).map((entry) => entry.item.callId));
  expect(chat.reads).toHaveLength(3);
});

it("finds a turn that newer ones already follow, and gives up on one that is not there", async () => {
  const chat = pagedTimeline([...rows("first", 5), ...rows("ended", 250), ...rows("newer", 230)]);
  expect(await readTurn(chat, "ended")).toHaveLength(250);
  const other = pagedTimeline(rows("old", 5000));
  expect(await readTurn(other, "gone")).toEqual([]);
  expect(other.reads).toHaveLength(3);
});

it("stops when there is enough, and refuses a history that changed between pages", async () => {
  const chat = pagedTimeline(rows("t", 1000));
  const read = await readBack(chat, (entries) => entries.length >= 300);
  expect(read.entries).toHaveLength(400);
  expect(read).toMatchObject({ hasOlder: true, startCursor: { seq: 600 } });
  const { refetch } = pagedTimeline(rows("t", 1000));
  await expect(readBack({ refetch: async (options) => ({ ...(await refetch(options)), staleCursor: options.direction === "before" }) }, () => false)).rejects.toThrow("changed");
});

it("stops at imported history, which has no turn ids, but not at a plugin's row inside the turn", async () => {
  const imported = Array.from({ length: 9000 }, () => ({ item: { type: "assistant_message" } })) as { turnId?: string; item: { type: string } }[];
  const turn = [{ turnId: "t", item: { type: "user_message" } }, ...rows("t", 9)];
  const chat = pagedTimeline([...imported, ...turn]);
  expect(await readTurn(chat, "t")).toHaveLength(10);
  expect(chat.reads).toHaveLength(1);
  expect(newestTurnWhole([...imported.slice(0, 50), ...turn], (row: { item: { type: string } }) => row.item.type === "user_message")).toBe(true);
  const plugin = { item: { type: "plugin" } } as { turnId?: string; item: { type: string } };
  const split = pagedTimeline([...rows("old", 100), ...rows("t", 150), plugin, ...rows("t", 199)]);
  expect(await readTurn(split, "t")).toHaveLength(349);
});

it("knows when an active turn has nothing further back", () => {
  expect(turnRead([...rows("old", 1), ...rows("t", 3)], "t")).toBe(true);
  expect(turnRead(rows("t", 3), "t")).toBe(false);
  expect(turnRead(rows("other", 600), "t")).toBe(true);
});
