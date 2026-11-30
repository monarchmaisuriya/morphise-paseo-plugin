import { z } from "zod";
import { dispatchQuota } from "./dispatch-quota";

const providersSchema = z.object({ providers: z.array(z.object({ providerId: z.string(), displayName: z.string() })).max(100) });
export function statusBarUsage(report: unknown, now: number, precision: 0 | 1) {
  const parsed = providersSchema.safeParse(report);
  if (!parsed.success) return { text: "", detail: "The host returned an unsupported usage report." };
  const quotas = parsed.data.providers.map((provider) => ({ name: provider.displayName, quota: dispatchQuota(report, provider.providerId, now) }));
  return {
    text: quotas.flatMap(({ name, quota }) => quota.kind === "available" ? quota.windows.map((window) => `${name} ${window.label} ${window.used.toFixed(precision)}% used`) : []).join(" · "),
    detail: quotas.map(({ name, quota }) => quota.kind === "available" ? `${name}: ${quota.windows.map((window) => `${window.label}${window.resetsAt ? ` resets ${window.resetsAt}` : ""}`).join(", ")}. Source timestamp ${new Date(quota.fetchedAt).toISOString()}.` : `${name}: ${quota.reason}`).join(" "),
  };
}
