import { expect, it } from "vitest";
import { STATUS_DEFAULTS, moveStatusItem, statusBarSchema } from "./status-bar";

it("defaults off with a complete ordered item inventory and honest unsupported readings hidden", () => {
  expect(STATUS_DEFAULTS.enabled).toBe(false);
  expect(STATUS_DEFAULTS.height).toBe(28);
  expect(STATUS_DEFAULTS.items.filter((item) => item.visible).map((item) => item.id)).toEqual(["usage", "running", "waiting", "workspaces", "connection"]);
});
it("rejects duplicate items, missing items and out-of-bounds appearance or refresh values", () => {
  for (const patch of [{ height: 0 }, { refreshSeconds: 1 }, { textSize: 99 }, { items: [] }, { items: STATUS_DEFAULTS.items.map(() => STATUS_DEFAULTS.items[0]) }]) expect(statusBarSchema.safeParse({ ...STATUS_DEFAULTS, ...patch }).success).toBe(false);
});
it("reorders without losing items or wrapping at the edges", () => {
  expect(moveStatusItem(STATUS_DEFAULTS.items, "usage", -1)).toEqual(STATUS_DEFAULTS.items);
  expect(moveStatusItem(STATUS_DEFAULTS.items, "usage", 1).slice(0, 2).map((item) => item.id)).toEqual(["running", "usage"]);
});
