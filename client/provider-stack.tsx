import { Platform, View } from "react-native";
import { ProviderIcon } from "@getpaseo/plugin/client/ui";
import type { Tokens } from "./ui/kit";
import { providerIconColor } from "./provider-icons";
import { PROVIDER_STACK_CHATS } from "../shared/status-dot";

export { PROVIDER_STACK_CHATS };

// A workspace's latest chats under its source tile: one very small provider icon per chat, most recent first, in brand
// colours and overlapping left to right, each ringed in the sidebar colour so the overlap reads. On an inactive row the icons
// are monochrome: only the status dot and source icon keep colour there.
const SIZE = 10;
export function ProviderStack({ providers, hostId, colors, testID, active = true }: { providers: readonly string[]; hostId: string; colors: Tokens["c"]; testID: string; active?: boolean }) {
  const shown = providers.slice(0, PROVIDER_STACK_CHATS);
  const label = shown.length === 1 ? `Provider: ${shown[0]}` : `Latest ${shown.length} chats: ${shown.join(", ")}`;
  const ring = Platform.OS === "web" ? `var(--colors-surface-sidebar, ${colors.surface0})` : colors.surface0;
  return <View testID={testID} accessibilityLabel={label} style={{ flexDirection: "row", alignItems: "center", height: SIZE + 2 }}>
    {shown.map((provider, index) => <View key={index} testID={`${testID}-${index}-${provider}`} style={{ marginLeft: index ? -3 : 0, width: SIZE + 2, height: SIZE + 2, borderRadius: (SIZE + 2) / 2, backgroundColor: ring, alignItems: "center", justifyContent: "center", zIndex: shown.length - index }}>
      <ProviderIcon provider={provider} hostId={hostId} size={SIZE} color={active ? providerIconColor(provider, colors.foregroundMuted) : colors.foregroundMuted} />
    </View>)}
  </View>;
}
