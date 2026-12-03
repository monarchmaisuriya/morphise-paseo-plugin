import { expect, it } from "vitest";
import { createBlockHistory } from "./block-history";

it("navigates visited blocks without duplicating reopened items and keeps a bounded history", () => {
  const history = createBlockHistory<{ id: string; text: string }>((item) => item.id, 2);
  history.open({ id: "a", text: "A" });
  history.open({ id: "b", text: "B" });
  history.move(-1);
  expect(history.get().entries[history.get().index]).toEqual({ id: "a", text: "A" });
  history.open({ id: "b", text: "Updated" });
  expect(history.get().entries).toEqual([{ id: "a", text: "A" }, { id: "b", text: "Updated" }]);
  history.open({ id: "c", text: "C" });
  expect(history.get().entries).toEqual([{ id: "b", text: "Updated" }, { id: "c", text: "C" }]);
  history.clear();
  expect(history.get()).toEqual({ entries: [], index: -1 });
});

it("keeps reading state with retained entries and removes it on eviction or clear", () => {
  const history = createBlockHistory<{ id: string }, { y: number }>((item) => item.id, 2);
  const a = { id: "a" }, b = { id: "b" }, c = { id: "c" };
  history.open(a);
  history.saveState(a, { y: 240 });
  history.open(b);
  history.saveState(b, { y: 80 });
  history.open({ id: "a" });
  expect(history.readState(a)).toEqual({ y: 240 });
  history.open(c);
  expect(history.readState(a)).toBeUndefined();
  history.saveState(a, { y: 500 });
  expect(history.readState(a)).toBeUndefined();
  expect(history.readState(b)).toEqual({ y: 80 });
  history.clear();
  expect(history.readState(b)).toBeUndefined();
});
