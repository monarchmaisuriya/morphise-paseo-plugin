import { expect, it } from "vitest";
import { checkedRemotePage, uniqueRemoteItems } from "./remote-pages";

it("appends unique items in source order and updates duplicates", () => {
  expect(uniqueRemoteItems([{ items: [{ id: "a", value: 1 }] }, { items: [{ id: "a", value: 2 }, { id: "b", value: 3 }] }], (item) => item.id)).toEqual([{ id: "a", value: 2 }, { id: "b", value: 3 }]);
});
it("rejects failure envelopes and repeated or cyclic cursors without inventing continuation", () => {
  expect(() => checkedRemotePage({ ok: false, error: "Permission denied" }, "a", [null])).toThrow("Permission denied");
  expect(() => checkedRemotePage({ ok: true, items: [], next: "a" }, "a", [null])).toThrow("repeated a pagination cursor");
  expect(() => checkedRemotePage({ ok: true, items: [], next: "a" }, "b", [null, "a"])).toThrow("repeated a pagination cursor");
  expect(checkedRemotePage({ ok: true, items: [], next: null }, "b", [null, "a"]).next).toBeNull();
});
