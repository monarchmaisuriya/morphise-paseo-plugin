import assert from "node:assert/strict";
import { test } from "vitest";
import { clipText, wrapTitle } from "../../client/team/format";

test("hive titles wrap and clip by width, in Latin and Chinese", () => {
  assert.deepEqual(wrapTitle("Text toolkit", 12), ["Text toolkit"]);
  assert.deepEqual(wrapTitle("Command line and docs", 12), ["Command line", "and docs"]);
  assert.deepEqual(wrapTitle("One two three four five six", 9), ["One two", "thre…"]);
  assert.deepEqual(wrapTitle("原文核验与精读总结", 12), ["原文核验与精读", "总结"]);
  assert.deepEqual(wrapTitle("前序筛选与大组摸底（已完成）", 12), ["前序筛选与大组", "摸底（已完成）"]);
  assert.deepEqual(wrapTitle("Opus medium 代表作全文精读（已完成）", 12), ["Opus medium", "代表作全文精…"]);
  assert.deepEqual(wrapTitle("", 12), []);
  assert.equal(clipText("Text toolkit", 12), "Text toolkit");
  assert.equal(clipText("Command line", 9), "Command…");
  assert.equal(clipText("前序筛选与大组摸底", 9), "前序筛选与…");
});
