// Adapted from RoryDotGG/paseo-auto-fix, MIT, commit ad71f823b58ec1dc72511d9a0e7a4adf5d414c9a. See NOTICE.md.
import { type PluginSurfaceProps, useSettings } from "@getpaseo/plugin/client";
import { Loading, SettingsAction, SettingsCard, SettingsInput, type SettingsInputHandle, SettingsRow, SettingsSelect, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import { SettingsSection, SettingsExample } from "../settings-section";
import { useRef } from "react";
import { ScrollView, Text, View } from "react-native";
import { autofixSettings, type AutofixSettings } from "../../shared/auto-fix/settings";

type BooleanKey = { [K in keyof AutofixSettings]: AutofixSettings[K] extends boolean ? K : never }[keyof AutofixSettings];
const triggers: { key: keyof AutofixSettings["triggers"]; label: string; hint: string }[] = [
  { key: "ci", label: "Failing CI", hint: "Prompt after all checks settle and at least one fails." },
  { key: "changesRequested", label: "Changes requested", hint: "Evaluate reviews that request changes." },
  { key: "reviewComments", label: "Review comments", hint: "Handle unresolved review threads and new replies." },
  { key: "issueComments", label: "PR conversation comments", hint: "Also consider new general comments on the PR." },
  { key: "mergeConflicts", label: "Merge conflicts", hint: "Prepare conflict resolution under existing approval rules." },
];
const behavior: { key: BooleanKey; label: string; hint: string }[] = [
  { key: "replyToThreads", label: "Reply in threads", hint: "Ask for replies explaining changes, subject to approval." },
  { key: "resolveThreads", label: "Resolve threads", hint: "Ask to resolve addressed feedback, subject to approval." },
  { key: "reRequestReview", label: "Re-request review", hint: "Ask human reviewers to review again, subject to approval." },
  { key: "ignoreBotComments", label: "Ignore bot comments", hint: "Skip reviews and comments written by bots." },
  { key: "notify", label: "Notifications", hint: "Notify when paused, finished or requiring attention." },
  { key: "autoEnableOnPrDetected", label: "Automatic PR detection", hint: "Resume detection only for agents already explicitly opted in. Never enables a new agent." },
];
const options = (list: number[], current: number) => [...new Set([...list, current])].sort((a, b) => a - b).map((value) => ({ label: String(value), value: String(value) }));
export function AutofixSettingsScreen({ theme, layout }: PluginSurfaceProps) {
  const settings = useSettings(autofixSettings);
  const input = useRef<SettingsInputHandle>(null);
  if (settings.status === "loading") return <Loading />;
  if (settings.status !== "ready") return <SettingsSection title="Auto-fix"><SettingsCard><SettingsRow label="Settings unavailable" error={settings.status === "error" ? settings.error : "Saved values are invalid. Reset settings to resume Auto-fix."} /><SettingsAction label="Reset to defaults" actionLabel="Reset" onPress={() => void settings.reset()} /></SettingsCard></SettingsSection>;
  const { values, revision } = settings;
  const save = (patch: Partial<AutofixSettings>) => void settings.save({ ...values, ...patch }, revision);
  return (
    <ScrollView style={{ flex: 1, backgroundColor: theme.colors.surface0 }}><View style={{ padding: layout.compact ? 16 : 24 }}>
      {settings.saveError ? <Text accessibilityRole="alert" style={{ color: theme.colors.statusDanger }}>{settings.saveError}</Text> : null}
      <SettingsExample theme={theme} title="Auto-fix behavior preview">For an explicitly enabled agent, check every {values.pollIntervalSeconds} seconds. React to: {triggers.filter(({ key }) => values.triggers[key]).map(({ label }) => label).join(", ") || "no triggers"}. Pause after {values.maxAttemptsPerSignature} attempts for the same problem. {values.ignoreBotComments ? "Bot comments are ignored." : "Bot comments are included."} {values.notify ? "Attention notifications are enabled." : "Notifications are disabled."} A racing turn queues the follow-up; permissions and approvals still apply. This sample never watches a PR or sends a prompt.</SettingsExample>
      <SettingsSection title="Polling"><SettingsCard>
        <SettingsSelect label="Check interval (seconds)" hint="15 to 3600 seconds per watched pull request." value={String(values.pollIntervalSeconds)} options={options([15, 30, 60, 120, 300, 600, 3600], values.pollIntervalSeconds)} disabled={settings.saving} onValueChange={(value) => save({ pollIntervalSeconds: Number(value) })} />
        <SettingsSelect label="Attempts before pausing" hint="1 to 10 prompts for the same problem; default 3." value={String(values.maxAttemptsPerSignature)} options={options([1, 2, 3, 4, 5, 10], values.maxAttemptsPerSignature)} disabled={settings.saving} onValueChange={(value) => save({ maxAttemptsPerSignature: Number(value) })} />
      </SettingsCard></SettingsSection>
      <SettingsSection title="Triggers"><SettingsCard>{triggers.map(({ key, label, hint }) => <SettingsSwitch key={key} label={label} hint={hint} value={values.triggers[key]} disabled={settings.saving} onValueChange={(value) => save({ triggers: { ...values.triggers, [key]: value } })} />)}</SettingsCard></SettingsSection>
      <SettingsSection title="Behaviour"><SettingsCard>{behavior.map(({ key, label, hint }) => <SettingsSwitch key={key} label={label} hint={hint} value={values[key]} disabled={settings.saving} onValueChange={(value) => save({ [key]: value })} />)}</SettingsCard></SettingsSection>
      <SettingsSection title="Custom instructions"><SettingsCard>
        <SettingsInput key={revision} ref={input} label="Extra prompt text" hint="Up to 8000 characters. Does not override permissions or user approvals." placeholder="Run the relevant tests before requesting approval." initialValue={values.customInstructions} onChangeText={() => {}} />
        <SettingsAction label="Save instructions" actionLabel="Save" disabled={settings.saving} onPress={() => save({ customInstructions: input.current?.getText() ?? values.customInstructions })} />
      </SettingsCard></SettingsSection>
    </View></ScrollView>
  );
}
