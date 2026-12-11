import type { Indicator } from "./profile";
import { type StatusSection, STATUS_SECTION_TITLES } from "./sidebar-sections";

const members: Record<StatusSection, readonly string[]> = { awaiting: ["status:needs_input", "status:failed"], ongoing: ["status:running"], completed: ["status:attention", "status:done"] };

export function statusLayoutKey(indicator: Indicator) {
  return `status-layout:${indicator === "needs_input" || indicator === "failed" ? "awaiting" : indicator === "running" ? "ongoing" : "completed"}`;
}

export function statusLayoutGroups<Ref extends { key: string }>(sections: readonly { key: string; items: readonly Ref[] }[], order: readonly StatusSection[]) {
  return order.map((id) => {
    const seen = new Set<string>();
    const items = sections.filter((section) => section.key === `status-layout:${id}` || members[id].includes(section.key)).flatMap((section) => section.items).filter((ref) => {
      if (seen.has(ref.key)) return false;
      seen.add(ref.key);
      return true;
    });
    return { key: `status-layout:${id}`, title: STATUS_SECTION_TITLES[id], items };
  }).filter((section) => section.items.length > 0);
}

export function statusLayoutSummary(states: readonly Indicator[]) {
  return { awaiting: states.filter((state) => state === "needs_input" || state === "failed").length, ongoing: states.filter((state) => state === "running").length, completed: states.filter((state) => state === "attention" || state === "done").length, total: states.length };
}
