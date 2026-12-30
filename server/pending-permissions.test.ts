import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { createPendingPermissions } from "./pending-permissions";

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

function setup() {
  const listed: { id: string }[] = [];
  const refresh = vi.fn(async () => ({ agent: { pendingPermissions: listed } }));
  const pending = createPendingPermissions(() => ({ agents: { ref: () => ({ refresh }) } }));
  return { listed, refresh, pending };
}

it("tells once when a request really waits, however late Paseo lists it", async () => {
  const { listed, pending } = setup();
  const told = vi.fn();
  pending.watch("a", "r", told);
  await vi.advanceTimersByTimeAsync(45_000);
  expect(told).not.toHaveBeenCalled();
  listed.push({ id: "r" });
  await vi.advanceTimersByTimeAsync(300_000);
  expect(told).toHaveBeenCalledTimes(1);
});

it("never tells of a request a plugin answered, and stops looking", async () => {
  const { refresh, pending } = setup();
  const told = vi.fn();
  pending.watch("a", "r", told);
  await vi.advanceTimersByTimeAsync(300_000);
  const looks = refresh.mock.calls.length;
  await vi.advanceTimersByTimeAsync(300_000);
  expect(told).not.toHaveBeenCalled();
  expect(refresh).toHaveBeenCalledTimes(looks);
});

it("stops when the request is answered or the plugin unloads", async () => {
  const { listed, pending } = setup();
  const told = vi.fn();
  listed.push({ id: "r" }, { id: "s" });
  pending.watch("a", "r", told);
  pending.settled("a", "r");
  pending.watch("a", "s", told);
  pending.stop();
  await vi.advanceTimersByTimeAsync(300_000);
  expect(told).not.toHaveBeenCalled();
});
