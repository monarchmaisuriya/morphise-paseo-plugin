import { useState, type ReactNode } from "react";
import { Pressable, Text, View } from "react-native";
import { ProviderIcon } from "@getpaseo/plugin/client/ui";
import { useAgent, type AgentRef } from "@getpaseo/plugin/client";
import { statusDot } from "../shared/status-dot";
import type { Indicator } from "../shared/profile";
import { chatIndicator } from "../shared/chat-status";
import { withPermission, type AttentionList } from "./attention";
import { Icon, type Tokens } from "./ui/kit";
import { statusDotColor } from "./ui/hues";
import { providerIconColor } from "./provider-icons";
import { STATUS_DOT_ATTRIBUTE, STATUS_PULSE_ATTRIBUTE } from "./polish/web/status-dots";

// Chats shown as marks in a folded card; the rest are counted ("+3").
export const CARD_MARKS = 4;
const MARK = 22, RING = 2, OVERLAP = 6;

/**
 * The chats under a workspace as one card: folded, a row of overlapping marks (each chat's provider icon inside a ring in its
 * status colour, the ring pulsing as its status dot does) and a chevron; unfolded, the card holds the chat rows. Click or
 * press the card's head to fold or unfold it.
 */
export function ChatsCard({ workspaceKey, chats, open, onToggle, attention, colors, children }: { workspaceKey: string; chats: readonly AgentRef[]; open: boolean; onToggle(): void; attention: AttentionList; colors: Tokens["c"]; children: ReactNode }) {
  const [hovered, setHovered] = useState(false);
  const shown = chats.slice(0, CARD_MARKS), more = chats.length - shown.length;
  const label = `${open ? "Hide" : "Show"} ${chats.length} ${chats.length === 1 ? "chat" : "chats"}`;
  return <View testID={`morphise-chats-card-${workspaceKey}`} style={{ marginTop: 4, marginBottom: 4, borderRadius: 10, borderWidth: 1, borderColor: colors.border, backgroundColor: hovered && !open ? colors.surface1 : "transparent", overflow: "hidden" }}>
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: open }} {...({ "aria-expanded": open } as object)} onPress={onToggle} onHoverIn={() => setHovered(true)} onHoverOut={() => setHovered(false)} testID={`morphise-chats-card-head-${workspaceKey}`} style={{ flexDirection: "row", alignItems: "center", minHeight: 36, paddingLeft: 8, paddingRight: 10 }}>
      <View style={{ flex: 1, flexDirection: "row", alignItems: "center" }}>
        {shown.map((chat, index) => <ChatMark key={chat.key} chat={chat} attention={attention} colors={colors} first={index === 0} />)}
        {more > 0 ? <Text style={{ marginLeft: 6, color: colors.foregroundMuted, fontSize: 12, fontVariant: ["tabular-nums"] }}>+{more}</Text> : null}
      </View>
      <Icon name={open ? "ChevronDown" : "ChevronRight"} size={14} color={colors.foregroundMuted} />
    </Pressable>
    {open ? <View testID={`morphise-chats-card-body-${workspaceKey}`} style={{ paddingBottom: 4 }}>{children}</View> : null}
  </View>;
}

function ChatMark({ chat, attention, colors, first }: { chat: AgentRef; attention: AttentionList; colors: Tokens["c"]; first: boolean }) {
  const agent = useAgent(chat, (item) => ({ provider: item.provider, indicator: chatIndicator(item) })) ?? null;
  const provider = agent?.provider ?? null;
  // A pending permission or error turns the chat's own status, as the chat rows read it.
  const indicator: Indicator | null = agent ? withPermission(agent.indicator, attention, chat.id) : null;
  const dot = indicator ? statusDot(indicator, null) : null;
  const ring = dot ? statusDotColor(colors, dot.dot) : colors.border;
  return <View testID={`morphise-chats-card-mark-${chat.key}`} style={{ marginLeft: first ? 0 : -OVERLAP, width: MARK, height: MARK }}>
    <View {...({ dataSet: dot ? { [STATUS_DOT_ATTRIBUTE]: dot.dot, [STATUS_PULSE_ATTRIBUTE]: dot.pulse ? "on" : "off" } : {} } as object)} style={{ position: "absolute", inset: 0, borderRadius: MARK / 2, borderWidth: RING, borderColor: ring }} />
    <View style={{ position: "absolute", top: RING, left: RING, right: RING, bottom: RING, borderRadius: MARK / 2, backgroundColor: colors.surface2, alignItems: "center", justifyContent: "center" }}>
      {provider ? <ProviderIcon provider={provider} size={12} color={providerIconColor(provider, colors.foregroundMuted)} /> : <Icon name="MessageCircle" size={11} color={colors.foregroundMuted} />}
    </View>
  </View>;
}
