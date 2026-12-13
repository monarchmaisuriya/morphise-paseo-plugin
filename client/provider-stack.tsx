import { Platform, Text, View } from "react-native";
import { ProviderIcon } from "@getpaseo/plugin/client/ui";
import type { Tokens } from "./ui/kit";
import { providerIconColor } from "./provider-icons";

// A workspace's providers under its source tile: very small icons in their brand colours, overlapping left to right (four,
// then the rest counted), each ringed in the sidebar colour so the overlap reads.
const SIZE = 10, SHOWN = 4;
export function ProviderStack({ providers, hostId, colors, testID }: { providers: readonly string[]; hostId: string; colors: Tokens["c"]; testID: string }) {
  const shown = providers.slice(0, SHOWN), more = providers.length - shown.length;
  const label = `${providers.length === 1 ? "Provider" : "Providers"}: ${providers.join(", ")}`;
  const ring = Platform.OS === "web" ? `var(--colors-surface-sidebar, ${colors.surface0})` : colors.surface0;
  return <View testID={testID} accessibilityLabel={label} style={{ flexDirection: "row", alignItems: "center", height: SIZE + 2 }}>
    {shown.map((provider, index) => <View key={provider} testID={`${testID}-${provider}`} style={{ marginLeft: index ? -3 : 0, width: SIZE + 2, height: SIZE + 2, borderRadius: (SIZE + 2) / 2, backgroundColor: ring, alignItems: "center", justifyContent: "center", zIndex: shown.length - index }}>
      <ProviderIcon provider={provider} hostId={hostId} size={SIZE} color={providerIconColor(provider, colors.foregroundMuted)} />
    </View>)}
    {more > 0 ? <Text style={{ marginLeft: 2, color: colors.foregroundMuted, fontSize: 8 }}>+{more}</Text> : null}
  </View>;
}
