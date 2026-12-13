import { useEffect, useState } from "react";
import { Platform, View } from "react-native";
import type { PluginClientContext } from "@getpaseo/plugin/client";
import { CHAT_SOURCE_ICONS, CHAT_SOURCE_LABELS, chatFirstMessage, chatSource, sourceFromText, type ChatSource } from "../shared/chat-source";
import { STATUS_DOT_LABELS, statusDot, type PullRequestState } from "../shared/status-dot";
import type { Indicator } from "../shared/profile";
import { statusTooltip } from "../shared/status-tooltip";
import { ProviderIcon } from "@getpaseo/plugin/client/ui";
import { Icon, type Tokens } from "./ui/kit";
import { providerIconColor } from "./provider-icons";
import { statusDotColor } from "./ui/hues";
import { useTooltip } from "./web";
import { STATUS_DOT_ATTRIBUTE, STATUS_PULSE_ATTRIBUTE } from "./polish/web/status-dots";

// The client the sidebar asks for a chat's first message; set once at start-up.
let firstMessageClient: Pick<PluginClientContext, "rpc"> | null = null;
export function setSourceClient(client: Pick<PluginClientContext, "rpc"> | null) { firstMessageClient = client; }

// First messages already asked for, by agent key, so a list re-render never asks twice; null while one is on its way.
const firstMessages = new Map<string, string | null>();
const waiting = new Map<string, Set<() => void>>();

function askFirstMessage(agentKey: string, agentId: string, changed: () => void) {
  if (firstMessages.has(agentKey) || !firstMessageClient) return;
  const listeners = waiting.get(agentKey);
  if (listeners) { listeners.add(changed); return; }
  waiting.set(agentKey, new Set([changed]));
  void firstMessageClient.rpc(chatFirstMessage, { agentId }).then((result) => result.text, () => null).then((text) => {
    firstMessages.set(agentKey, text);
    for (const listener of waiting.get(agentKey) ?? []) listener();
    waiting.delete(agentKey);
  });
}

/**
 * A chat's source: the title's clue when it has one; else the first message's, asked for once per chat; else a bot run, a
 * branch or repo task, or a plain chat. While the first message is on its way the title-only answer shows.
 */
export function useChatSource(agent: { key: string; id: string } | null, input: { title: string | null; bot: boolean; ownBranch: boolean }): ChatSource {
  const [, setVersion] = useState(0);
  const needsMessage = !!agent && !input.bot && !sourceFromText(input.title);
  useEffect(() => {
    if (needsMessage && agent) askFirstMessage(agent.key, agent.id, () => setVersion((value) => value + 1));
  }, [needsMessage, agent?.key]);
  const firstMessage = agent ? firstMessages.get(agent.key) ?? null : null;
  return chatSource({ bot: input.bot, title: input.title, firstMessage, ownBranch: input.ownBranch });
}

export const TILE_SIZE = 24;
// The ring around the corner dot: the sidebar's colour, so the dot reads as cut out of the tile's corner.
const tileRing = (colors: Tokens["c"]) => (Platform.OS === "web" ? `var(--colors-surface-sidebar, ${colors.surface0})` : colors.surface0);

/**
 * A row's source tile: its source icon on a soft square, and, for a workspace row, its status dot on the tile's lower-right
 * corner (the same dot, colours and pulse as everywhere else). A chat row inside a workspace also shows its provider on the
 * lower-left corner, ringed the same way. The source icon takes its status dot's colour (white on the row you are in), so the
 * whole tile reads as that status; without a status it stays muted. The provider keeps its brand colour only on the row you
 * are in; elsewhere it is monochrome.
 */
export function SourceTile({ source, status, provider, colors, size = TILE_SIZE }: { source: ChatSource; status?: { indicator: Indicator; pullRequest: PullRequestState | null; reason?: string | null; enteredAt?: string | null; now?: number; active?: boolean } | null; provider?: { provider: string; hostId: string } | null; colors: Tokens["c"]; size?: number }) {
  const dot = status ? statusDot(status.indicator, status.pullRequest) : null;
  const explanation = `${CHAT_SOURCE_LABELS[source]}${dot && status ? `. ${STATUS_DOT_LABELS[dot.dot]}. ${statusTooltip(status.indicator, status.reason, status.enteredAt, status.now ?? Date.now())}` : ""}`;
  const tooltip = useTooltip(explanation, colors);
  const dotSize = size < TILE_SIZE ? 6 : 8, ring = 2, providerSize = 9;
  return <View ref={tooltip} testID={`morphise-source-tile-${source}`} accessibilityLabel={explanation} style={{ width: size, height: size, borderRadius: 6, backgroundColor: colors.surface2, alignItems: "center", justifyContent: "center", flexShrink: 0 }}>
    <Icon name={CHAT_SOURCE_ICONS[source]} size={Math.round(size * 0.58)} color={dot ? statusDotColor(colors, dot.dot, status?.active) : colors.foregroundMuted} />
    {dot ? <View {...({ dataSet: { [STATUS_DOT_ATTRIBUTE]: dot.dot, [STATUS_PULSE_ATTRIBUTE]: dot.pulse ? "on" : "off" } } as object)} testID={`morphise-status-dot-${dot.dot}`} style={{ position: "absolute", right: -ring - 1, bottom: -ring - 1, width: dotSize + ring * 2, height: dotSize + ring * 2, borderRadius: (dotSize + ring * 2) / 2, borderWidth: ring, borderColor: tileRing(colors), backgroundColor: statusDotColor(colors, dot.dot, status?.active) }} /> : null}
    {provider ? <View testID={`morphise-source-provider-${provider.provider}`} accessibilityLabel={`Provider: ${provider.provider}`} style={{ position: "absolute", left: -ring - 1, bottom: -ring - 1, width: providerSize + ring * 2, height: providerSize + ring * 2, borderRadius: (providerSize + ring * 2) / 2, backgroundColor: tileRing(colors), alignItems: "center", justifyContent: "center" }}>
      <ProviderIcon provider={provider.provider} hostId={provider.hostId} size={providerSize} color={status?.active ? providerIconColor(provider.provider, colors.foregroundMuted) : colors.foregroundMuted} />
    </View> : null}
  </View>;
}
