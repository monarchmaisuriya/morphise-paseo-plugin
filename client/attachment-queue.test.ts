import { expect, it } from "vitest";
import { loadAttachment } from "./attachment-queue";

it("runs at most three reads and never starts a cancelled queued image", async () => {
  const releases: (() => void)[] = [];
  let started = 0;
  const read = () => { started++; return new Promise<void>((resolve) => releases.push(resolve)); };
  const first = loadAttachment(new AbortController().signal, read);
  const second = loadAttachment(new AbortController().signal, read);
  const third = loadAttachment(new AbortController().signal, read);
  const controller = new AbortController();
  const cancelled = loadAttachment(controller.signal, read);
  const rejected = expect(cancelled).rejects.toThrow("Attachment load cancelled");
  await Promise.resolve();
  expect(started).toBe(3);
  controller.abort();
  await rejected;
  releases[0](); releases[1](); releases[2]();
  await Promise.all([first, second, third]);
  expect(started).toBe(3);
});

it("releases capacity after failure so a queued image can complete", async () => {
  const releases: (() => void)[] = [];
  const block = () => new Promise<void>((resolve) => releases.push(resolve));
  const first = loadAttachment(new AbortController().signal, block);
  const second = loadAttachment(new AbortController().signal, block);
  const third = loadAttachment(new AbortController().signal, async () => { throw new Error("Synthetic image failure"); });
  const fourth = loadAttachment(new AbortController().signal, async () => "loaded");
  await expect(third).rejects.toThrow("Synthetic image failure");
  await expect(fourth).resolves.toBe("loaded");
  releases[0](); releases[1]();
  await Promise.all([first, second]);
});

it("starts a clicked original before waiting automatic thumbnails", async () => {
  const releases: (() => void)[] = [];
  const block = () => new Promise<void>((resolve) => releases.push(resolve));
  const first = loadAttachment(new AbortController().signal, block);
  const second = loadAttachment(new AbortController().signal, block);
  const third = loadAttachment(new AbortController().signal, block);
  const order: string[] = [];
  const thumbnail = loadAttachment(new AbortController().signal, async () => { order.push("thumbnail"); });
  const original = loadAttachment(new AbortController().signal, async () => { order.push("original"); }, true);
  await Promise.resolve();
  releases[0]();
  await original;
  expect(order[0]).toBe("original");
  releases[1](); releases[2]();
  await Promise.all([first, second, third, thumbnail]);
  expect(order).toEqual(["original", "thumbnail"]);
});
