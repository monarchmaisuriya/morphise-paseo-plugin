// The order and look of the counts are ported from the Bots header in Botwise (monarchmaisuriya/botwise-paseo-plugin, see
// NOTICE.md): client/bot-chats.tsx.
import { Text, View } from "react-native";
import { statusDot } from "../shared/status-dot";
import type { Indicator } from "../shared/profile";
import { statusDotColor, withAlpha } from "./ui/hues";
import type { Tokens } from "./ui/kit";
import { STATUS_DOT_SIZE } from "./sidebar-status-mark";
import { StatusSpinner } from "./status-spinner";

// Header counts sit in this order: a "N waiting" pill, a failed count, an unread count, and a working pill. Each count wears
// the same mini spinner as the workspace and chat rows, and its text and pill take that spinner's colour (statusDotColor):
// working blue, done-unread green, failed red, waiting on you yellow. So a state looks the same in a header and a row.
function Count({ indicator, text, pill, label, testID, colors }: { indicator: Indicator; text: string; pill: boolean; label: string; testID: string; colors: Tokens["c"] }) {
  const mark = statusDot(indicator)!;
  const color = statusDotColor(colors, mark.dot);
  return <View testID={testID} accessibilityLabel={label} style={{ flexDirection: "row", alignItems: "center", gap: 4, flexShrink: indicator === "needs_input" ? 1 : 0, minWidth: 0, ...(pill ? { paddingHorizontal: 6, height: 16, borderRadius: 8, backgroundColor: withAlpha(color, 0.13) ?? "transparent" } : null) }}>
    <View accessible={false} style={{ width: 10, height: 10, flexShrink: 0, alignItems: "center", justifyContent: "center" }}><StatusSpinner dot={mark.dot} spin={mark.spin} colors={colors} size={STATUS_DOT_SIZE} stroke={1.5} testID={`morphise-status-dot-${mark.dot}`} /></View>
    <Text numberOfLines={1} style={{ color, fontSize: 10, fontWeight: pill ? "600" : undefined }}>{text}</Text>
  </View>;
}

export type SectionCounts = { waiting: number; failed: number; unread: number; working: number };

/** The counts after a section title, as the Bots section shows them. */
export function SectionStatusCounts({ t, counts, testID }: { t: Tokens; counts: SectionCounts; testID: string }) {
  const c = t.c;
  return <>
    {counts.waiting ? <Count indicator="needs_input" text={`${counts.waiting} waiting`} pill label={`${counts.waiting} waiting for you`} testID={`${testID}-waiting`} colors={c} /> : null}
    {counts.failed ? <Count indicator="failed" text={`${counts.failed}`} pill={false} label={`${counts.failed} failed`} testID={`${testID}-failed`} colors={c} /> : null}
    {counts.unread ? <Count indicator="attention" text={`${counts.unread}`} pill={false} label={`${counts.unread} finished, not yet seen`} testID={`${testID}-unread`} colors={c} /> : null}
    {counts.working ? <Count indicator="running" text={`${counts.working}`} pill label={`${counts.working} working`} testID={`${testID}-working`} colors={c} /> : null}
  </>;
}
