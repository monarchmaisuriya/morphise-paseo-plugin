// The order and look of the counts are ported from the Bots header in Botwise (monarchmaisuriya/botwise-paseo-plugin, see
// NOTICE.md): client/bot-chats.tsx.
import { Text, View } from "react-native";
import { statusDot } from "../shared/status-dot";
import type { Indicator } from "../shared/profile";
import { statusColor } from "./ui/hues";
import type { Tokens } from "./ui/kit";
import { STATUS_DOT_SIZE } from "./sidebar-status-mark";
import { StatusSpinner } from "./status-spinner";

// Header counts sit in this order: an amber "N waiting" pill, a red failed count, a green unread count, and a blue working
// pill. Each count wears the same mini spinner as the workspace and chat rows, so a state looks the same in a header and a row.
function CountMark({ indicator, colors }: { indicator: Indicator; colors: Tokens["c"] }) {
  const mark = statusDot(indicator)!;
  return <View accessible={false} style={{ width: 10, height: 10, flexShrink: 0, alignItems: "center", justifyContent: "center" }}><StatusSpinner dot={mark.dot} spin={mark.spin} colors={colors} size={STATUS_DOT_SIZE} stroke={1.5} testID={`morphise-status-dot-${mark.dot}`} /></View>;
}

export type SectionCounts = { waiting: number; failed: number; unread: number; working: number };

/** The counts after a section title, as the Bots section shows them. */
export function SectionStatusCounts({ t, counts, testID }: { t: Tokens; counts: SectionCounts; testID: string }) {
  const c = t.c;
  const plain = (state: "failed" | "attention", count: number, kind: string, label: string) => <View testID={`${testID}-${kind}`} accessibilityLabel={label} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
    <CountMark indicator={state} colors={c} />
    <Text style={{ color: statusColor(c, state), fontSize: 10 }}>{count}</Text>
  </View>;
  return <>
    {counts.waiting ? <View testID={`${testID}-waiting`} accessibilityLabel={`${counts.waiting} waiting for you`} style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 6, height: 16, borderRadius: 8, flexShrink: 1, minWidth: 0, backgroundColor: `${c.statusWarning}22` }}>
      <CountMark indicator="needs_input" colors={c} />
      <Text numberOfLines={1} style={{ color: c.statusWarning, fontSize: 10, fontWeight: "600" }}>{counts.waiting} waiting</Text>
    </View> : null}
    {counts.failed ? plain("failed", counts.failed, "failed", `${counts.failed} failed`) : null}
    {counts.unread ? plain("attention", counts.unread, "unread", `${counts.unread} finished, not yet seen`) : null}
    {counts.working ? <View testID={`${testID}-working`} accessibilityLabel={`${counts.working} working`} style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 6, height: 16, borderRadius: 8, flexShrink: 0, backgroundColor: `${c.accent}22` }}>
      <CountMark indicator="running" colors={c} />
      <Text numberOfLines={1} style={{ color: c.accent, fontSize: 10, fontWeight: "600" }}>{counts.working}</Text>
    </View> : null}
  </>;
}
