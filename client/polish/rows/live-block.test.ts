import { expect, it } from "vitest";
import { liveBlock } from "./live-block";

const slider = { type: "range", id: "n", label: "Seats", min: 1, max: 8, step: 1, value: 3 };
const bars = { type: "bars", id: "b", label: "Cost", input: "n", series: [{ label: "Basic", rate: 4 }] };
const start = "Before\n```morphise-live\n";
const lines = (...items: unknown[]) => items.map(item => JSON.stringify(item)).join("\n");
const block = (...items: unknown[]) => start + lines(...items) + "\n```\nAfter";

it("uses only complete rows, falls back for incomplete completed blocks and ignores nested examples", () => {
  const pending = start + lines(slider) + '\n{"type":"b';
  expect(liveBlock(pending, true)?.rows).toEqual([slider]);
  expect(liveBlock(pending, false)).toBeUndefined();
  expect(liveBlock(block(slider, bars), false)).toMatchObject({ before: "Before", after: "After", rows: [slider, bars] });
  expect(liveBlock("````md\n" + block(slider) + "\n````", false)).toBeUndefined();
  expect(liveBlock(block(slider) + "\n" + block(slider), false)).toBeUndefined();
});

it("rejects duplicate IDs, forward references, invalid values, extra fields and oversized input", () => {
  for (const items of [[slider, slider], [bars, slider], [slider, { ...bars, input: "missing" }], [{ ...slider, value: 10 }], [{ ...slider, step: 0 }],
    [{ ...slider, code: "alert()" }], [{ ...slider, label: "a".repeat(4096) }], Array.from({ length: 33 }, (_, i) => ({ ...slider, id: "n" + i }))]) {
    expect(liveBlock(block(...items), false)).toBeUndefined();
  }
  expect(liveBlock(start + "oops\n```", false)).toBeUndefined();
});
