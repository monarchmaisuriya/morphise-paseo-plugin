import { useEffect } from "react";
import { useSettings, type PluginSurfaceProps } from "@getpaseo/plugin/client";
import {
  Loading,
  ScrollView,
  SettingsAction,
  SettingsCard,
  SettingsRow,
  SettingsSection,
  SettingsSelect,
  SettingsSwitch,
  useToast,
} from "@getpaseo/plugin/client/ui";
import { StyleSheet, Text } from "react-native";
import {
  DEFAULT_SWARM_SETTINGS,
  SWARM_POLL_INTERVAL_OPTIONS,
  SWARM_SETTINGS,
  type SwarmPanelLocation,
  type SwarmSettings,
} from "../../shared/team/settings";
import { updateCachedSwarmSettings } from "./chrome";
import { useI18n } from "./i18n";

export function SettingsScreen({ theme }: PluginSurfaceProps) {
  const { t } = useI18n();
  const settings = useSettings(SWARM_SETTINGS);
  const toast = useToast();

  const readyValues = settings.status === "ready" ? settings.values : null;

  useEffect(() => {
    if (readyValues) {
      updateCachedSwarmSettings(readyValues);
    }
  }, [readyValues]);

  if (settings.status === "loading") {
    return <Loading />;
  }

  if (settings.status === "error") {
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={[styles.errorText, { color: theme.colors.statusDanger }]}>
          {settings.error}
        </Text>
        <SettingsCard>
          <SettingsAction
            label={t("settings.loadFailed")}
            hint={t("settings.loadFailedHint")}
            actionLabel={t("retry")}
            onPress={() => {
              void settings.reload();
            }}
          />
        </SettingsCard>
      </ScrollView>
    );
  }

  if (settings.status === "invalid") {
    return (
      <ScrollView contentContainerStyle={styles.container}>
        <Text style={[styles.errorText, { color: theme.colors.statusDanger }]}>
          {settings.error}
        </Text>
        <SettingsCard>
          <SettingsAction
            label={t("settings.invalid")}
            hint={t("settings.invalidHint")}
            actionLabel={t("settings.resetDefaults")}
            disabled={settings.saving}
            onPress={() => {
              void settings.reset().then((ok) => {
                if (ok) {
                  updateCachedSwarmSettings(DEFAULT_SWARM_SETTINGS);
                  toast.show(t("settings.resetDone"), { variant: "success" });
                }
              });
            }}
          />
        </SettingsCard>
      </ScrollView>
    );
  }

  const values = settings.values;
  const locations: { label: string; value: SwarmPanelLocation }[] = [
    { value: "explorer", label: t("settings.locationExplorer") },
    { value: "workspace", label: t("settings.locationWorkspace") },
  ];
  const pollIntervals = SWARM_POLL_INTERVAL_OPTIONS.map((value) => ({ value, label: t(`settings.poll${value}`) }));

  const savePatch = (patch: Partial<SwarmSettings>) => {
    const next: SwarmSettings = { ...values, ...patch };
    void settings.save(next, settings.revision).then((ok) => {
      if (!ok) {
        toast.error(t("settings.saveFailed"));
      }
    });
  };

  return (
    <ScrollView contentContainerStyle={styles.container}>
      <SettingsSection title={t("settings.accessSection")}>
        <SettingsCard>
          <SettingsSwitch
            label={t("settings.mixedProviders")}
            hint={t("settings.mixedProvidersHint")}
            value={values.mixedProviders}
            disabled={settings.saving}
            onValueChange={(value) => savePatch({ mixedProviders: value })}
          />
          <SettingsSwitch
            label={t("settings.externalHistory")}
            hint={t("settings.externalHistoryHint")}
            value={values.externalHistory}
            disabled={settings.saving}
            onValueChange={(value) => savePatch({ externalHistory: value })}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title={t("settings.panelSection")}>
        <SettingsCard>
          <SettingsSelect
            label={t("settings.location")}
            hint={t("settings.locationHint")}
            value={values.defaultPanelLocation}
            options={locations}
            disabled={settings.saving}
            error={settings.saveError}
            onValueChange={(value) => savePatch({ defaultPanelLocation: value })}
          />
          <SettingsSelect
            label={t("settings.poll")}
            hint={t("settings.pollHint")}
            value={values.pollIntervalMs}
            options={pollIntervals}
            disabled={settings.saving}
            onValueChange={(value) => savePatch({ pollIntervalMs: value })}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title={t("settings.chromeSection")}>
        <SettingsCard>
          <SettingsSwitch
            label={t("settings.headerButton")}
            hint={t("settings.headerButtonHint")}
            value={values.showHeaderButton}
            disabled={settings.saving}
            onValueChange={(value) => savePatch({ showHeaderButton: value })}
          />
          <SettingsSwitch
            label={t("settings.pill")}
            hint={t("settings.pillHint")}
            value={values.showComposerPill}
            disabled={settings.saving}
            onValueChange={(value) => savePatch({ showComposerPill: value })}
          />
          <SettingsSwitch
            label={t("settings.badge")}
            hint={t("settings.badgeHint")}
            value={values.showWorkspaceBadge}
            disabled={settings.saving}
            onValueChange={(value) => savePatch({ showWorkspaceBadge: value })}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title={t("settings.tabsSection")}>
        <SettingsCard>
          <SettingsSwitch
            label={t("settings.graphTab")}
            hint={t("settings.graphTabHint")}
            value={values.showGraphTab}
            disabled={settings.saving}
            onValueChange={(value) => savePatch({ showGraphTab: value })}
          />
          <SettingsSwitch
            label={t("settings.rawTab")}
            hint={t("settings.rawTabHint")}
            value={values.showRawTab}
            disabled={settings.saving}
            onValueChange={(value) => savePatch({ showRawTab: value })}
          />
        </SettingsCard>
      </SettingsSection>

      <SettingsSection title={t("settings.helpSection")}>
        <SettingsCard>
          <SettingsRow
            label={t("settings.help")}
            hint={t("settings.helpHint")}
          />
          <SettingsAction
            label={t("settings.reset")}
            hint={t("settings.resetHint")}
            actionLabel={t("settings.resetAction")}
            disabled={settings.saving}
            onPress={() => {
              void settings.reset().then((ok) => {
                if (ok) {
                  updateCachedSwarmSettings(DEFAULT_SWARM_SETTINGS);
                  toast.show(t("settings.resetDone"), { variant: "success" });
                }
              });
            }}
          />
        </SettingsCard>
      </SettingsSection>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    width: "100%",
    padding: 16,
    gap: 16,
  },
  errorText: {
    fontSize: 13,
    lineHeight: 18,
  },
});
