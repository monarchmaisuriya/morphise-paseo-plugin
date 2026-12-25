// Session stats in Activities: the chat's tokens, pace, cache hit and time at a glance. The Stats panel has every reading.
import type { PluginClientContext } from "@getpaseo/plugin/client";
import { Text, View } from "react-native";
import { cacheHitShare, totalTokens } from "../shared/stats";
import { formatDuration, formatShare, formatTokens, paceRows, timeSplit } from "../shared/stats-format";
import { Fill, useCardHue } from "./activities-look";
import { Section, surface } from "./activities-parts";
import { hitColor, STATS_PANEL_ID, statsReader, useSessionStats } from "./stats/session-stats";
import { IconButton, type Tokens } from "./ui/kit";

const DIGITS = { fontVariant: ["tabular-nums" as const] };

// A share as a bar under its own words: what it measures on the left, the rest or the reading on the right.
// `rest`: what the empty part of the bar stands for, as a colour; its words on the right then carry a dot of it, and the
// words on the left a dot of the bar's.
function Meter({ t, left, right, share, color, rightColor, rest }: { t: Tokens; left: string; right: string; share: number; color?: string; rightColor?: string; rest?: string }) {
  const dot = (hue?: string) => (rest && hue ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: hue }} /> : null);
  const words = { flexDirection: "row" as const, alignItems: "center" as const, gap: 5 };
  return (
    <View style={{ gap: t.space.xs + 2 }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", columnGap: t.space.sm }}>
        <View style={words}>{dot(color)}<Text style={[t.text.meta, DIGITS]}>{left}</Text></View>
        <View style={words}>{dot(rest)}<Text style={[t.text.meta, DIGITS, rightColor ? { color: rightColor, fontWeight: "600" } : null]}>{right}</Text></View>
      </View>
      <View style={{ height: 4, borderRadius: 2, backgroundColor: rest ?? surface.mark(t), overflow: "hidden" }}>
        <Fill share={share} height={4} color={color} />
      </View>
    </View>
  );
}

/** Nothing for a chat that has no log to read, such as another provider's or one that has not started. */
export function StatsCard({ t, client, agentId, workspaceId }: { t: Tokens; client: PluginClientContext; agentId: string; workspaceId: string }) {
  const result = useSessionStats(statsReader(client), agentId);
  const modelColor = useCardHue(t, "work"), toolsColor = useCardHue(t, "tools");
  if (result?.status === "unavailable") return null;
  const stats = result?.status === "ready" ? result.stats : null;
  const hit = stats && cacheHitShare(stats);
  const split = stats && timeSplit(stats);
  const note = !stats ? "Reading the chat's log…" : result?.status === "ready" && result.partial ? "Still reading a long log; the numbers grow as it goes." : null;
  return (
    <Section t={t} icon="Gauge" title="Session stats" gap={t.space.md}
      action={<View style={{ flexDirection: "row", alignItems: "center", gap: t.space.sm }}>
        {stats ? <Text style={[t.text.meta, DIGITS]}><Text style={[t.text.heading, DIGITS]}>{formatTokens(totalTokens(stats))}</Text>{" tokens"}</Text> : null}
        <IconButton t={t} size={t.compact ? "md" : "sm"} icon="PanelRight" label="Open the Stats panel" onPress={() => client.openPanel(STATS_PANEL_ID, { workspaceId, agentId })} />
      </View>}>
      {result?.status === "error" ? <Text accessibilityRole="alert" style={t.text.danger}>This chat's log could not be read: {result.error}</Text> : (
        <>
          {stats ? (
            <>
              <View style={{ flexDirection: "row", flexWrap: "wrap", justifyContent: "space-between", gap: t.space.sm }}>
                {paceRows(stats).map(([label, value]) => (
                  <View key={label} accessible accessibilityLabel={`${label} ${value}`} style={{ gap: 2 }}>
                    <Text style={[t.text.row, DIGITS, { fontWeight: "600" }]}>{value}</Text>
                    <Text numberOfLines={1} style={t.text.meta}>{label}</Text>
                  </View>
                ))}
              </View>
              {hit === null ? null : <Meter t={t} left="Cache hit" right={formatShare(hit)} share={hit} color={hitColor(t, hit)} rightColor={hitColor(t, hit)} />}
              {split ? <Meter t={t} left={`Model ${formatDuration(stats.modelMs || null)}`} right={`Tools ${formatDuration(stats.toolMs || null)}`} share={split.modelShare} color={modelColor} rest={toolsColor} /> : null}
            </>
          ) : null}
          {note ? <Text style={t.text.meta}>{note}</Text> : null}
        </>
      )}
    </Section>
  );
}
