import { expect, it } from "vitest";
import { STATUS_DEFAULTS, STATUS_ITEMS, changesText, compactTokens, finishedToday, localDay, moveStatusItem, statusBarSchema } from "./status-bar";

it("defaults on with a complete ordered item inventory and honest unsupported readings hidden", () => {
  expect(STATUS_DEFAULTS.enabled).toBe(true);
  expect(STATUS_DEFAULTS.height).toBe(28);
  expect(STATUS_DEFAULTS.items.filter((item) => item.visible).map((item) => item.id)).toEqual(["usage", "focus", "branch", "changes", "ports", "connection", "tokensToday"]);
});
it("keeps a saved off, and gives a list saved before today's counts existed those items at its end", () => {
  const old = ["usage", "running", "waiting", "workspaces", "connection", "memory", "cliUpdates"];
  const saved = { enabled: false, items: old.map((id) => ({ id, visible: id === "running", group: id === "running" ? "centre" : "right", action: "details" })) };
  const parsed = statusBarSchema.parse(saved);
  expect(parsed.enabled).toBe(false);
  expect(parsed.items.map((item) => item.id)).toEqual(["usage", "focus", "branch", "changes", "ports", "connection", "memory", "cliUpdates", "tokensToday"]);
  expect(parsed.items.find((item) => item.id === "focus")).toMatchObject({ visible: true, group: "centre" });
  expect(parsed.items.find((item) => item.id === "tokensToday")?.visible).toBe(true);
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
  expect(moveStatusItem(STATUS_DEFAULTS.items, "usage", 1).slice(0, 2).map((item) => item.id)).toEqual(["focus", "usage"]);
});
it("spreads the items across both ends, and gives an unarranged saved list that layout", () => {
  const left = STATUS_DEFAULTS.items.filter((item) => item.visible && item.group === "left").map((item) => item.id);
  const right = STATUS_DEFAULTS.items.filter((item) => item.visible && item.group === "right").map((item) => item.id);
  expect(left).toEqual(["usage", "focus", "branch", "changes", "tokensToday"]);
  expect(right).toEqual(["ports", "connection"]);
  const oldDefault = { items: STATUS_ITEMS.map((id) => ({ id, visible: true, group: id === "usage" ? "left" : "right", action: "details" })) };
  expect(statusBarSchema.parse(oldDefault).items.find((item) => item.id === "focus")?.group).toBe("left");
  const arranged = { items: STATUS_ITEMS.map((id) => ({ id, visible: true, group: id === "focus" ? "centre" : "right", action: "details" })) };
  expect(statusBarSchema.parse(arranged).items.find((item) => item.id === "focus")?.group).toBe("centre");
  expect(statusBarSchema.parse(arranged).items.find((item) => item.id === "changes")?.group).toBe("right");
});
it("matches Paseo's chrome by default: the sidebar colour, no separators", () => {
  expect(STATUS_DEFAULTS.background).toBe("sidebar");
  expect(statusBarSchema.parse({ background: "surface2" }).background).toBe("sidebar");
  expect(STATUS_DEFAULTS.separator).toBe("none");
});
it("carries a saved Workspaces item over to Ports in the same place, visibility and end", () => {
  const items = STATUS_DEFAULTS.items.map((value) => (value.id === "ports" ? { ...value, id: "workspaces", visible: false, group: "left" } : value));
  const parsed = statusBarSchema.parse({ items });
  expect(parsed.items.findIndex((value) => value.id === "ports")).toBe(STATUS_DEFAULTS.items.findIndex((value) => value.id === "ports"));
  expect(parsed.items.find((value) => value.id === "ports")).toMatchObject({ visible: false, group: "left" });
});
it("turns a saved Running, Waiting and Done today into Focus mode, Branch and Uncommitted changes, in that order where Running was", () => {
  const saved = ["usage", "running", "waiting", "workspaces", "connection", "memory", "cliUpdates", "doneToday", "tokensToday"].map((id) => ({ id, visible: id !== "memory" && id !== "cliUpdates", group: id === "workspaces" || id === "connection" ? "right" : "left", action: "details" }));
  const parsed = statusBarSchema.parse({ items: saved });
  expect(parsed.items.map((item) => item.id)).toEqual(["usage", "focus", "branch", "changes", "ports", "connection", "memory", "cliUpdates", "tokensToday"]);
  expect(parsed.items.filter((item) => ["focus", "branch", "changes"].includes(item.id)).every((item) => item.visible && item.group === "left")).toBe(true);
});
it("writes uncommitted changes short", () => {
  expect([null, { additions: 0, deletions: 0 }, { additions: 6, deletions: 4 }, { additions: 2140, deletions: 110 }, { additions: 12000, deletions: 3 }].map(changesText)).toEqual(["No changes", "No changes", "+6 \u22124", "+2.1k \u2212110", "+12k \u22123"]);
});
