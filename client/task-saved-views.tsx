import { useSettings } from "@getpaseo/plugin/client";
import { useState } from "react";
import { Text, View } from "react-native";
import { taskViewsSettings, type TaskCriteria, type RemoteItem, sameRemoteItem } from "../shared/task-views";
import { Button, Field, IconButton, type Tokens } from "./ui/kit";

export function useTaskViews(scope: string) {
  const stored = useSettings(taskViewsSettings);
  const [error, setError] = useState<string | null>(null);
  const values = stored.status === "ready" ? stored.values : { filters: [], favourites: [] };
  const save = async (next: typeof values) => {
    if (stored.status !== "ready") { setError("Saved views are not loaded"); return; }
    try { const checked = taskViewsSettings.schema.parse(next); if (!await stored.save(checked, stored.revision)) throw new Error("Saved views changed elsewhere. Reload before saving again."); setError(null); }
    catch (error) { setError(error instanceof Error ? error.message : String(error)); }
  };
  return {
    error,
    filters: values.filters.filter((value) => value.scope === scope),
    favourites: values.favourites.filter((value) => value.scope === scope).map((value) => value.item),
    addFilter: (name: string, criteria: TaskCriteria) => save({ ...values, filters: [...values.filters, { id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, scope, name, criteria }] }),
    removeFilter: (id: string) => save({ ...values, filters: values.filters.filter((value) => value.id !== id) }),
    toggle: (item: RemoteItem) => save({ ...values, favourites: values.favourites.some((value) => value.scope === scope && sameRemoteItem(value.item, item)) ? values.favourites.filter((value) => value.scope !== scope || !sameRemoteItem(value.item, item)) : [...values.favourites, { scope, item }] }),
  };
}

export function SavedViews({ t, criteria, views, apply, open }: { t: Tokens; criteria: TaskCriteria; views: ReturnType<typeof useTaskViews>; apply(value: TaskCriteria): void; open(item: RemoteItem): void }) {
  const [panel, setPanel] = useState(false);
  const [name, setName] = useState("");
  return <View style={{ paddingHorizontal: 16, paddingBottom: 8, gap: 8 }}>
    <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}><Button t={t} icon="Star" label={`Saved views & favourites (${views.filters.length}/${views.favourites.length})`} onPress={() => setPanel(!panel)} /></View>
    {views.error ? <Text style={t.text.danger}>{views.error}</Text> : null}
    {panel ? <View style={{ gap: 8, padding: 12, backgroundColor: t.c.surface1, borderRadius: t.radius.card }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}><Field t={t} grow label="Filter name" value={name} onChangeText={setName} maxLength={80} /><Button t={t} icon="BookmarkPlus" label="Save current filter" disabled={!name.trim()} onPress={() => { void views.addFilter(name.trim(), criteria); setName(""); }} /></View>
      {!views.filters.length ? <Text style={t.text.meta}>No saved filters for this source/account.</Text> : null}
      {views.filters.map((filter) => <View key={filter.id} style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><Button t={t} label={filter.name} onPress={() => apply(filter.criteria)} /><IconButton t={t} icon="X" label={`Remove filter ${filter.name}`} onPress={() => void views.removeFilter(filter.id)} /></View>)}
      <Text style={t.text.heading}>Favourites</Text>{!views.favourites.length ? <Text style={t.text.meta}>Star a remote item to keep it here on this device.</Text> : null}
      {views.favourites.map((item) => <View key={item.url} style={{ flexDirection: "row", gap: 8, alignItems: "center" }}><View style={{ flex: 1 }}><Button t={t} label={item.title} onPress={() => open(item)} /></View><IconButton t={t} icon="StarOff" label={`Remove favourite ${item.title}`} onPress={() => void views.toggle(item)} /></View>)}
    </View> : null}
  </View>;
}
