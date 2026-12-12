import { expect, it } from "vitest";
import { STATUS_DEFAULTS, STATUS_ITEMS, compactTokens, finishedToday, localDay, moveStatusItem, statusBarSchema } from "./status-bar";

it("defaults on with a complete ordered item inventory and honest unsupported readings hidden", () => {
  expect(STATUS_DEFAULTS.enabled).toBe(true);
  expect(STATUS_DEFAULTS.height).toBe(28);
  expect(STATUS_DEFAULTS.items.filter((item) => item.visible).map((item) => item.id)).toEqual(["usage", "running", "waiting", "workspaces", "connection", "doneToday", "tokensToday"]);
});
it("keeps a saved off, and gives a list saved before today's counts existed those items at its end", () => {
  const saved = { enabled: false, items: STATUS_ITEMS.slice(0, 7).map((id) => ({ id, visible: id === "running", group: "right", action: "details" })) };
  const parsed = statusBarSchema.parse(saved);
  expect(parsed.enabled).toBe(false);
  expect(parsed.items.map((item) => item.id)).toEqual([...STATUS_ITEMS]);
  expect(parsed.items.slice(7).map((item) => item.visible)).toEqual([true, true]);
  expect(parsed.items.find((item) => item.id === "usage")?.visible).toBe(false);
});
it("counts a workspace done today only when it finished after a prompt sent since local midnight", () => {
  const now = new Date(2026, 11, 12, 15, 0).getTime();
  const at = (hour: number, day = 12) => new Date(2026, 11, day, hour, 0).toISOString();
  expect(finishedToday({ status: "attention", statusEnteredAt: at(14), lastPromptAt: at(13) }, now)).toBe(true);
  expect(finishedToday({ status: "done", statusEnteredAt: at(14), lastPromptAt: at(13) }, now)).toBe(true);
  expect(finishedToday({ status: "done", statusEnteredAt: at(9), lastPromptAt: at(20, 11) }, now)).toBe(false);
  expect(finishedToday({ status: "running", statusEnteredAt: at(14), lastPromptAt: at(13) }, now)).toBe(false);
  expect(finishedToday({ status: "done", statusEnteredAt: at(14), lastPromptAt: null }, now)).toBe(false);
  expect(finishedToday({ status: "done", statusEnteredAt: at(13), lastPromptAt: at(14) }, now)).toBe(false);
  expect(localDay(now)).toEqual({ from: new Date(2026, 11, 12).getTime(), to: new Date(2026, 11, 13).getTime() });
});
it("writes token counts short", () => {
  expect([0, 950, 1234, 24_600, 240_000_000, 1_500_000_000].map(compactTokens)).toEqual(["0", "950", "1.2k", "24k", "240M", "1.5B"]);
});
it("rejects duplicate items, missing items and out-of-bounds appearance or refresh values", () => {
  for (const patch of [{ height: 0 }, { refreshSeconds: 1 }, { textSize: 99 }, { items: [] }, { items: STATUS_DEFAULTS.items.map(() => STATUS_DEFAULTS.items[0]) }]) expect(statusBarSchema.safeParse({ ...STATUS_DEFAULTS, ...patch }).success).toBe(false);
});
it("reorders without losing items or wrapping at the edges", () => {
  expect(moveStatusItem(STATUS_DEFAULTS.items, "usage", -1)).toEqual(STATUS_DEFAULTS.items);
  expect(moveStatusItem(STATUS_DEFAULTS.items, "usage", 1).slice(0, 2).map((item) => item.id)).toEqual(["running", "usage"]);
});
