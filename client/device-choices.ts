import { defineSettings } from "@getpaseo/plugin";
import type { SettingsState } from "@getpaseo/plugin/client";
import { useEffect, useRef, useState } from "react";
import { z, type ZodType } from "zod";
import { VIEW_LAYOUTS } from "../shared/agents-board";

// On this device: the Workbench rail folded to icons, which view was open last (boardTab, named for the tabs
// they once were; older versions read "bookmarks" as Agents), and the Agents and Tasks views as a list or
// lanes. Kept under the Workbench's settings id, so earlier choices carry over.
const workbenchSchema = z.object({
  railFolded: z.boolean().default(false),
  boardTab: z.enum(["tasks", "agents", "bookmarks", "activity", "calendar"]).catch("agents").default("agents"),
  agentsLayout: z.enum(VIEW_LAYOUTS).catch("list").default("list"),
  tasksLayout: z.enum(VIEW_LAYOUTS).catch("list").default("list"),
  // The Workbench's tabs in the order the user dragged them to (shared/workbench-tabs.ts reads it); empty keeps the default.
  tabOrder: z.array(z.string().max(40)).max(20).catch([]).default([]),
});
// The Workbench lists its views as tabs along the top and opens on the view used last; when something is due, Tasks opens
// on its open cards.
export const WORKBENCH_NAVIGATION: { workbenchNav: "tabs" | "rail"; openOn: "last" | "needs"; dueOpensOn: "board" | "today" } = { workbenchNav: "tabs", openOn: "last", dueOpensOn: "board" };
type WorkbenchValues = z.output<typeof workbenchSchema>;
const WORKBENCH_DEFAULTS: WorkbenchValues = workbenchSchema.parse({});
export const workbenchSettings = defineSettings({ id: "workbench", scope: "device", version: 1, schema: workbenchSchema });

// One of those choices: what the user picked here applies at once and waits to be saved, so a press before
// the settings load is not lost. A save is tried once per stored revision: one refused for an old revision is
// tried again on the new one, one refused otherwise is not retried in a loop. Once stored, the pick is released,
// so a later change from another screen shows here instead of being overwritten.
// The third value is true while the stored choices load, so a view can wait instead of drawing the default first.
// The fourth is why the last pick was not saved, until it saves or another pick is made.
export function useDeviceChoice<Key extends keyof WorkbenchValues>(stored: SettingsState<typeof workbenchSchema>, key: Key): [WorkbenchValues[Key], (value: WorkbenchValues[Key]) => void, boolean, string | null] {
  return useDeviceValue(stored, key, WORKBENCH_DEFAULTS[key]);
}

// The same for any device settings: `fallback` shows until the stored values load (the Sidebar's look, kept on this device).
// The pick is held as `{ value }`, so a setting whose value can be null (Text size's Auto) can be chosen too.
export function useDeviceValue<Schema extends ZodType, Key extends keyof z.output<Schema>>(stored: SettingsState<Schema>, key: Key, fallback: z.output<Schema>[Key]): [z.output<Schema>[Key], (value: z.output<Schema>[Key]) => void, boolean, string | null] {
  const [chosen, choose] = useState<{ value: z.output<Schema>[Key] } | null>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const tried = useRef<unknown>(undefined);
  const choiceRevision = useRef(0);
  useEffect(() => {
    if (chosen === null || stored.status !== "ready" || stored.saving) return;
    if (JSON.stringify(stored.values[key]) === JSON.stringify(chosen.value)) {
      setFailed(null);
      return choose(null);
    }
    if (tried.current === stored.revision) return;
    tried.current = stored.revision;
    const attempt = choiceRevision.current;
    void stored.save({ ...(stored.values as Record<string, unknown>), [key]: chosen.value } as z.output<Schema>, stored.revision).then((ok) => { if (attempt === choiceRevision.current) setFailed(ok ? null : (stored.saveError ?? "Not saved: another app saved these settings at the same moment.")); });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosen, stored.status, stored.saving, stored.status === "ready" ? stored.revision : null]);
  return [
    chosen ? chosen.value : stored.status === "ready" ? stored.values[key] : fallback,
    (value) => {
      setFailed(null);
      choiceRevision.current += 1;
      tried.current = undefined;
      choose({ value });
    },
    stored.status === "loading",
    failed,
  ];
}
