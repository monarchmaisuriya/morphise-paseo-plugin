import { View } from "react-native";
import { ProviderIcon } from "@getpaseo/plugin/client/ui";
import type { Tokens } from "./ui/kit";
import { providerIconColor } from "./provider-icons";
import { PROVIDER_STACK_CHATS } from "../shared/status-dot";

export { PROVIDER_STACK_CHATS };

// A workspace's latest chats under its source tile: one very small provider icon per chat, most recent first, in brand
// colours and overlapping left to right, with nothing behind them. Three overlap more than two, so the row stays compact.
const SIZE = 10;
export function ProviderStack({ providers, hostId, colors, testID }: { providers: readonly string[]; hostId: string; colors: Tokens["c"]; testID: string }) {
  const shown = providers.slice(0, PROVIDER_STACK_CHATS);
  const overlap = shown.length > 2 ? 5 : 3;
  const label = shown.length === 1 ? `Provider: ${shown[0]}` : `Latest ${shown.length} chats: ${shown.join(", ")}`;
  return <View testID={testID} accessibilityLabel={label} style={{ flexDirection: "row", alignItems: "center", height: SIZE + 2 }}>
    {shown.map((provider, index) => <View key={index} testID={`${testID}-${index}-${provider}`} style={{ marginLeft: index ? -overlap : 0, width: SIZE + 2, height: SIZE + 2, alignItems: "center", justifyContent: "center", zIndex: shown.length - index }}>
      <ProviderIcon provider={provider} hostId={hostId} size={SIZE} color={providerIconColor(provider, colors.foreground)} />
    </View>)}
  </View>;
}
