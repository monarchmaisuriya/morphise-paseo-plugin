import { Platform, View } from "react-native";
import { ProviderIcon } from "@getpaseo/plugin/client/ui";
import type { Tokens } from "./ui/kit";
import { providerIconColor } from "./provider-icons";
import { PROVIDER_STACK_CHATS } from "../shared/status-dot";

export { PROVIDER_STACK_CHATS };

// A workspace's latest chats under its source tile: one very small provider icon per chat, most recent first, in brand
// colours and overlapping left to right, with nothing behind them. Three stack tighter than two: on the web each icon behind
// gets a round notch where the one in front sits, cut with a mask rather than painted in the row's colour, so it matches the row
// in every state (hovered, selected) and theme. Native has no mask and keeps the plain overlap.
export const PROVIDER_ICON_SIZE = 10;
const BOX = PROVIDER_ICON_SIZE + 2;
function notch(step: number) {
  const r = BOX / 2, gradient = `radial-gradient(circle ${r + 0.5}px at ${r - step}px ${r}px, transparent ${r}px, #000 ${r + 0.5}px)`;
  return { maskImage: gradient, WebkitMaskImage: gradient } as object;
}
export function ProviderStack({ providers, hostId, colors, testID }: { providers: readonly string[]; hostId: string; colors: Tokens["c"]; testID: string }) {
  const shown = providers.slice(0, PROVIDER_STACK_CHATS);
  const overlap = shown.length > 2 ? 5 : 3;
  const label = shown.length === 1 ? `Provider: ${shown[0]}` : `Latest ${shown.length} chats: ${shown.join(", ")}`;
  return <View testID={testID} accessibilityLabel={label} style={{ flexDirection: "row", alignItems: "center", height: BOX }}>
    {shown.map((provider, index) => <View key={index} testID={`${testID}-${index}-${provider}`} style={[{ marginLeft: index ? -overlap : 0, width: BOX, height: BOX, alignItems: "center", justifyContent: "center", zIndex: shown.length - index }, index > 0 && shown.length > 2 && Platform.OS === "web" ? notch(BOX - overlap) : null]}>
      <ProviderIcon provider={provider} hostId={hostId} size={PROVIDER_ICON_SIZE} color={providerIconColor(provider, colors.foreground)} />
    </View>)}
  </View>;
}
