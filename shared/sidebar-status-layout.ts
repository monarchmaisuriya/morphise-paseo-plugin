import type { Indicator } from "./profile";
import { formatDuration } from "./time-text";
import { type StatusSection, STATUS_SECTION_TITLES } from "./sidebar-sections";

/** The states each Status section holds, for its rows and for the chats listed under them. */
export const STATUS_SECTION_STATES: Record<StatusSection, readonly Indicator[]> = { awaiting: ["needs_input", "failed", "attention"], ongoing: ["running", "waiting"], completed: ["done"] };

export function statusLayoutKey(indicator: Indicator) {
  // Awaiting holds everything that needs you: a permission request, a failure, or a finished result you have not read.
  return `status-layout:${indicator === "needs_input" || indicator === "failed" || indicator === "attention" ? "awaiting" : indicator === "running" || indicator === "waiting" ? "ongoing" : "completed"}`;
}

export function statusLayoutGroups<Ref extends { key: string }>(sections: readonly { key: string; items: readonly Ref[] }[], order: readonly StatusSection[]) {
  return order.map((id) => {
    const seen = new Set<string>();
    const items = sections.filter((section) => section.key === `status-layout:${id}` || STATUS_SECTION_STATES[id].some((state) => section.key === `status:${state}`)).flatMap((section) => section.items).filter((ref) => {
      if (seen.has(ref.key)) return false;
      seen.add(ref.key);
      return true;
    });
    return { key: `status-layout:${id}`, title: STATUS_SECTION_TITLES[id], items };
  }).filter((section) => section.items.length > 0);
}

export function statusLayoutSummary(states: readonly Indicator[]) {
  return { awaiting: states.filter((state) => state === "needs_input" || state === "failed" || state === "attention").length, ongoing: states.filter((state) => state === "running" || state === "waiting").length, completed: states.filter((state) => state === "done").length, total: states.length };
}

// The summary beside a Status section's count. Awaiting says why its items wait ("2 permission · 1 failed · 1 unread"),
// Ongoing how long the longest run has gone ("longest 1h 55m"), Completed how recently the latest finished ("latest 3m").
// Times are when each item entered its state; an item with no time is left out, and null means there is nothing to say.
export function statusSectionDetail(section: StatusSection, items: readonly { indicator: Indicator; since: string | null }[], now: Date): string | null {
  if (section === "awaiting") {
    const parts = ([["needs_input", "permission"], ["failed", "failed"], ["attention", "unread"]] as const).flatMap(([state, label]) => {
      const count = items.filter((item) => item.indicator === state).length;
      return count ? [`${count} ${label}`] : [];
    });
    return parts.length ? parts.join(" \u00b7 ") : null;
  }
  const times = items.flatMap((item) => (item.since !== null && Number.isFinite(Date.parse(item.since)) ? [Date.parse(item.since)] : []));
  if (!times.length) return null;
  const at = section === "ongoing" ? Math.min(...times) : Math.max(...times);
  return `${section === "ongoing" ? "longest" : "latest"} ${formatDuration(new Date(at).toISOString(), now)}`;
}
