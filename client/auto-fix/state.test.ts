import { expect, it } from "vitest";
import { createAutoFixState } from "./state";
import type { WatchState } from "../../shared/auto-fix/types";
it("keeps connected installations isolated even when agent ids coincide", () => {
  const hostA = createAutoFixState(), hostB = createAutoFixState();
  hostA.put({ agentId: "same-id", enabled: true } as WatchState);
  expect(hostA.get("same-id")?.enabled).toBe(true); expect(hostB.get("same-id")).toBeNull();
  hostA.clear(); expect(hostA.get("same-id")).toBeNull();
});
