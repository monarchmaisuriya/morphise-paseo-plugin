import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

// The status bar's Keep awake item, for a Mac daemon. Caffeine keeps the screen and the Mac awake while the lid is open (`caffeinate`,
// no password). Cocaine also keeps it awake with the lid closed: macOS sleeps on lid close whatever any assertion says, so this also
// turns system sleep off (`pmset -a disablesleep 1`, root, so macOS asks for an administrator password) under a guard that turns it
// back on when Cocaine ends, when Morphise's process ends for any reason, or when the battery runs low.

export const AWAKE_MODES = ["off", "caffeine", "cocaine"] as const;
export type AwakeMode = typeof AWAKE_MODES[number];
// Below this battery level, on battery power, Cocaine turns itself off so a closed Mac never runs flat.
export const BATTERY_FLOOR = 10;

const state = z.object({
  mode: z.enum(AWAKE_MODES),
  // False on a daemon that is not a Mac: the item is then not shown.
  supported: z.boolean(),
  // Set when Cocaine ended on its own (the battery floor) or a change failed.
  note: z.string().optional(),
});
export type AwakeState = z.infer<typeof state>;

export const awakeState = defineRpc({ name: "morphise.awake.state", input: z.object({}), output: state });
export const awakeSet = defineRpc({ name: "morphise.awake.set", input: z.object({ mode: z.enum(AWAKE_MODES) }), output: state });

export const AWAKE_LABELS: Record<AwakeMode, string> = { off: "Sleep normally", caffeine: "Caffeine", cocaine: "Cocaine" };
export const AWAKE_DETAILS: Record<AwakeMode, string> = {
  off: "The Mac sleeps as its settings say.",
  caffeine: "Keeps the screen and the Mac awake while the lid is open.",
  cocaine: `Keeps the Mac awake even with the lid closed. Asks for your Mac password, and turns itself off below ${BATTERY_FLOOR}% battery.`,
};
