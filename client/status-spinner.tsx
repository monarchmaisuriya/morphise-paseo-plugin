import { View } from "react-native";
import type { StatusDot, StatusSpin } from "../shared/status-dot";
import { statusDotColor, withAlpha } from "./ui/hues";
import type { Tokens } from "./ui/kit";
import { STATUS_DOT_ATTRIBUTE, STATUS_SPIN_ATTRIBUTE } from "./polish/web/status-dots";

// A status as a mini spinner: a faint ring in the status colour with one bright quarter turning round it, fast while working
// and slow otherwise (the turning is the shared status stylesheet, so sidebar rows and agent tabs turn alike and reduced
// motion stills both). With `halo`, it sits in a disc of that colour so it reads as cut out of what it overlaps.
export function StatusSpinner({ dot, spin, colors, size, stroke, halo, testID }: { dot: StatusDot; spin: StatusSpin; colors: Tokens["c"]; size: number; stroke: number; halo?: { width: number; color: string }; testID?: string }) {
  const color = statusDotColor(colors, dot);
  const ring = <View {...({ dataSet: { [STATUS_DOT_ATTRIBUTE]: dot, [STATUS_SPIN_ATTRIBUTE]: spin } } as object)} testID={testID} style={{ width: size, height: size, borderRadius: size / 2, borderWidth: stroke, borderColor: withAlpha(color, 0.3) ?? color, borderTopColor: color }} />;
  if (!halo) return ring;
  const box = size + halo.width * 2;
  return <View style={{ width: box, height: box, borderRadius: box / 2, backgroundColor: halo.color, alignItems: "center", justifyContent: "center" }}>{ring}</View>;
}
