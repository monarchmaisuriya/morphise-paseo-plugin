import { afterEach, expect, it, vi } from "vitest";
import { polishPrefs } from "../../../shared/polish/prefs";
import { setPrefs } from "../prefs";
import { bindImageNames } from "./image-paste";

afterEach(() => { setPrefs(polishPrefs(undefined)); vi.useRealTimers(); });

it("adds only raster filenames to the owning composer and leaves a changed draft alone", () => {
  vi.useFakeTimers();
  setPrefs(polishPrefs({ polish: { pasteImageNames: true } }));
  const root = { addEventListener: vi.fn(), removeEventListener: vi.fn() };
  const insert = vi.fn();
  const stop = bindImageNames({ closest: () => root }, insert)!;
  const paste = root.addEventListener.mock.calls[0]![1];
  const field = { value: "Look", selectionStart: 4, selectionEnd: 4, matches: () => true };
  const event = { target: field, isTrusted: true, clipboardData: { files: [{ type: "image/png", name: "folder/picture.png" }, { type: "image/svg+xml", name: "other.svg" }] } };
  paste({ ...event, isTrusted: false });
  paste(event);
  vi.runAllTimers();
  expect(insert).toHaveBeenCalledExactlyOnceWith(" [picture.png] ");
  paste(event);
  field.value = "New draft";
  vi.runAllTimers();
  stop();
  expect(insert).toHaveBeenCalledTimes(1);
  expect(root.removeEventListener).toHaveBeenCalledWith("paste", paste, true);
});
