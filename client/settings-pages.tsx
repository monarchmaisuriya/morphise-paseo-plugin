import type { PluginClientContext, PluginSurfaceProps } from "@getpaseo/plugin/client";
import { Loading } from "@getpaseo/plugin/client/ui";
import { View } from "react-native";
import { SETTINGS_DIRECTORY, SETTINGS_TABS } from "../shared/settings-directory";
import { useValue } from "./profile-store";
import { SettingsDirectory } from "./settings-directory";
import { openSettingsPage, selectedPages, selectSettingsPage, settingsPages } from "./settings-navigation";
import { SettingsPresentation } from "./settings-section";
import { Segmented, useTokens } from "./ui/kit";
import type { DraftStore } from "./draft";
import { AppearancePreview } from "./forms/previews/appearance-preview";

type Tab = (typeof SETTINGS_TABS)[number];

const titleOf = (pageId: string) => SETTINGS_DIRECTORY.find((entry) => entry.id === pageId)?.title ?? pageId;

function TabScreen({ tab, client, drafts, ...props }: PluginSurfaceProps & { tab: Tab; client: Pick<PluginClientContext, "openSettings">; drafts?: DraftStore }) {
  const pages = useValue(settingsPages);
  const selected = useValue(selectedPages);
  const t = useTokens(props.theme, props.layout.compact);
  const available = tab.pages.filter((id) => pages.has(id));
  const pageId = available.find((id) => id === selected.get(tab.id)) ?? available[0];
  const Page = pageId ? pages.get(pageId) : undefined;
  return (
    <SettingsPresentation value={props.theme}>
      <View style={{ gap: t.space.lg }}>
        {available.length > 1 ? <Segmented t={t} label={`${tab.title} settings pages`} value={pageId!} options={available.map((id) => ({ value: id, label: titleOf(id) }))} onChange={(id) => selectSettingsPage(id)} /> : null}
        {drafts ? <AppearancePreview theme={props.theme} compact={props.layout.compact} drafts={drafts} /> : null}
        {tab.id === "general" && pageId === "general" ? <SettingsDirectory theme={props.theme} open={(id) => openSettingsPage(client, id)} /> : null}
        {Page ? <Page key={pageId} {...props} /> : <Loading />}
      </View>
    </SettingsPresentation>
  );
}

/** Registers Morphise's settings tabs. Pages come from `provideSettingsPage`, so a tab draws whatever its pages are. */
export function registerSettingsTabs(client: PluginClientContext, drafts?: DraftStore) {
  const removers = SETTINGS_TABS.map((tab) => client.addSettingsScreen({ id: tab.id, title: tab.title, icon: tab.icon, Component: (props) => <TabScreen {...props} tab={tab} client={client} drafts={drafts} /> }));
  return () => removers.forEach((remove) => remove());
}
