// Session stats in Activities: the chat's tokens, cache hit and pace at a glance. The Stats panel has every reading.
import type { PluginClientContext } from "@getpaseo/plugin/client";
import { Text, View } from "react-native";
import { cacheHitShare, totalTokens } from "../shared/stats";
import { formatShare, formatTokens, paceLine, timeLine } from "../shared/stats-format";
import { Fill } from "./activities-look";
import { ICON, Section, surface } from "./activities-parts";
import { hitColor, STATS_PANEL_ID, statsReader, useSessionStats } from "./stats/session-stats";
import { Icon, IconButton, type Tokens } from "./ui/kit";

function Reading({ t, value, label, color }: { t: Tokens; value: string; label: string; color?: string }) {
  return (
    <Text numberOfLines={1} style={[t.text.meta, { fontVariant: ["tabular-nums"] }]}>
      <Text style={{ color: color ?? t.c.foreground, fontSize: t.size("lg"), fontWeight: "600" }}>{value}</Text>{` ${label}`}
    </Text>
  );
}

/** Nothing for a chat that has no log to read, such as another provider's or one that has not started. */
export function StatsCard({ t, client, agentId, workspaceId }: { t: Tokens; client: PluginClientContext; agentId: string; workspaceId: string }) {
  const result = useSessionStats(statsReader(client), agentId);
  if (result?.status === "unavailable") return null;
  const stats = result?.status === "ready" ? result.stats : null;
  const hit = stats && cacheHitShare(stats);
  const lines: { icon: string; text: string | null }[] = stats
    ? [{ icon: "Zap", text: paceLine(stats) }, { icon: "Clock", text: timeLine(stats) }, { icon: "ScrollText", text: result?.status === "ready" && result.partial ? "Still reading a long log; the numbers grow as it goes." : null }]
    : [{ icon: "ScrollText", text: "Reading the chat's log…" }];
  return (
    <Section t={t} icon="Gauge" hue="output" title="Session stats" gap={t.space.sm}
      action={<IconButton t={t} size={t.compact ? "md" : "sm"} icon="PanelRight" label="Open the Stats panel" onPress={() => client.openPanel(STATS_PANEL_ID, { workspaceId, agentId })} />}>
      {result?.status === "error" ? <Text accessibilityRole="alert" style={t.text.danger}>This chat's log could not be read: {result.error}</Text> : (
        <>
          <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", alignItems: "baseline", columnGap: t.space.md }}>
            <Reading t={t} value={stats ? formatTokens(totalTokens(stats)) : "-"} label="tokens" />
            <Reading t={t} value={formatShare(hit)} label="cache hit" color={hitColor(t, hit)} />
          </View>
          <View style={{ height: 4, borderRadius: 2, backgroundColor: surface.mark(t), overflow: "hidden" }}>
            <Fill share={hit ?? 0} height={4} color={hitColor(t, hit)} />
          </View>
          <View style={{ gap: 2 }}>{lines.map(({ icon, text }) => (text ? (
            <View key={icon} style={{ flexDirection: "row", alignItems: "center", gap: t.space.xs + 2 }}>
              <Icon name={icon} size={ICON - 2} color={t.c.foregroundMuted} />
              <Text style={[t.text.meta, { flex: 1, fontVariant: ["tabular-nums"] }]}>{text}</Text>
            </View>
          ) : null))}</View>
        </>
      )}
    </Section>
  );
}
