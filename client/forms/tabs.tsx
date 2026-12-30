import { useRpc, useSettings } from "@getpaseo/plugin/client";
import { useQuery } from "@tanstack/react-query";
import { toolPolicyLines, toolPolicyRead } from "../../shared/tool-policy";
import { statsSettings } from "../../shared/stats";
import { activitySettings } from "../../shared/activity";
import { groupOrderSettings } from "../../shared/project-groups";
import { showEnabled, showSettings } from "../../shared/show";
import { activityCardSettings } from "../../shared/activities-cards";
import { activitiesSettings } from "../../shared/chat-brief";
import { SettingsAction, SettingsCard, SettingsRow } from "@getpaseo/plugin/client/ui";
import { EXTRAS, extraOn } from "../../shared/extras";
import { phoneNotifyTest } from "../../shared/phone-notify";
import { SettingsSection } from "../settings-section";
import { type ReactNode, useState } from "react";
import { Text, View } from "react-native";
import type { Action } from "../../shared/actions";
import { Icon, IconButton, tokens } from "../ui/kit";
import { statusColor } from "../ui/hues";
import { STATUS_TITLES } from "../../shared/arrange";
import { VIEW_SECTIONS } from "./view-sections";
import { stepsOptions } from "../../shared/steps";
import { useDeviceValue } from "../device-choices";
import type { Prompt } from "../../shared/document";
import { type ChatSettings, recapOn } from "../../shared/chat-view";
import type { Profile } from "../../shared/profile";
import { useValue } from "../profile-store";
import { viewPresence } from "../view-presence";
import { showMorphiseSidebar, sidebarViewControl, useMorphiseSidebarActive } from "../sidebar-view-choice";
import { viewStateSettings } from "../../shared/view-state";
import { bottomSectionSettings } from "../../shared/sidebar-sections";
import { SidebarSectionsSetting } from "./sidebar-sections";
import { ActionFields, type Form, ICON_HINT, ListEditor, multiline, SelectField, StoredSettingStatus, SwitchField, TextField } from "./fields";
import { parseMetadataText, uniqueId } from "./form-values";
import { polishEditor, UpdateSection } from "./polish-tabs";
import { THEME_STYLES } from "../../shared/polish/theme";
import { fontSize, radius } from "../../shared/design/tokens";
import { SidebarPreview } from "./previews/settings-preview";

type ViewConfig = Profile["sidebar"]["view"];
type Row = Profile["sidebar"]["headerRows"][number];
type Button = Profile["header"]["buttons"][number];
type MenuEntry = Extract<Button, { menu: unknown }>["menu"][number];
type Control = Profile["composer"]["controls"][number];
type SlashCommand = Profile["slashCommands"][number];
type CommandItem = Profile["commandCenter"][number];
type Preset = Profile["newWorkspace"]["presets"][number];

// ---------- Sidebar ----------

function StatusOrder({ form }: { form: Form }) {
  const order = form.profile.sidebar.view.statusOrder;
  const move = (index: number, by: number) =>
    form.updateProfile((profile) => {
      const next = profile.sidebar.view.statusOrder;
      [next[index], next[index + by]] = [next[index + by], next[index]];
    });
  const { theme } = form;
  const t = tokens(theme, form.compact);
  return (
    <View style={{ paddingVertical: 10, paddingHorizontal: 16, gap: 6 }}>
      <View style={{ gap: 2 }}>
        <Text style={{ color: t.c.foreground, fontSize: fontSize.base }}>Status order</Text>
        <Text style={t.text.small}>Used to sort by status and to order status groups.</Text>
      </View>
      <View style={{ borderRadius: t.radius.row, borderWidth: 1, borderColor: t.c.border, overflow: "hidden" }}>
        {order.map((indicator, index) => (
          <View key={indicator} style={{ flexDirection: "row", alignItems: "center", gap: 10, minHeight: 36, paddingLeft: 12, paddingRight: 4, borderTopWidth: index === 0 ? 0 : 1, borderTopColor: t.c.border, backgroundColor: t.c.surface1 }}>
            <Text style={[t.text.small, { width: 14 }]}>{index + 1}</Text>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: statusColor(t.c, indicator) }} />
            <Text style={{ color: t.c.foreground, fontSize: fontSize.base, flex: 1 }}>{STATUS_TITLES[indicator]}</Text>
            <IconButton t={t} size="sm" icon="ChevronUp" label={`Move ${STATUS_TITLES[indicator]} up`} disabled={index === 0} onPress={() => move(index, -1)} />
            <IconButton t={t} size="sm" icon="ChevronDown" label={`Move ${STATUS_TITLES[indicator]} down`} disabled={index === order.length - 1} onPress={() => move(index, 1)} />
          </View>
        ))}
      </View>
    </View>
  );
}

// One entry per view setting; the type makes a new setting, optional or not, fail to compile until
// it has a field.
function viewFields(form: Form): { [Key in keyof ViewConfig]-?: ReactNode } {
  const view = form.profile.sidebar.view;
  const set = <Key extends keyof ViewConfig>(key: Key, value: ViewConfig[Key]) => form.updateProfile((profile) => void (profile.sidebar.view[key] = value));
  // Keys added after 0.6 are saved only when they differ from their default, so documents nobody
  // changed stay readable by older versions, which reject keys they do not know.
  const setOptional = <Key extends keyof ViewConfig>(key: Key, value: ViewConfig[Key], fallback: ViewConfig[Key]) =>
    form.updateProfile((profile) => {
      if (JSON.stringify(value) === JSON.stringify(fallback)) delete profile.sidebar.view[key];
      else profile.sidebar.view[key] = value;
    });
  return {
    enabled: (
      <SwitchField
        label="Use the Morphise sidebar view"
        hint="Then pick Morphise in Paseo's Settings, Sidebar, Sidebar view."
        value={view.enabled}
        onChange={(value) => set("enabled", value)}
      />
    ),
    list: (
      <SelectField
        label="List"
        hint="Chats shows every chat as its own row, with the same filters."
        value={view.list}
        options={[
          { value: "workspaces", label: "Workspaces" },
          { value: "chats", label: "Chats" },
        ]}
        onChange={(value) => set("list", value)}
      />
    ),
    groupBy: (
      <SelectField
        label="Group by"
        value={view.groupBy}
        options={[
          { value: "project", label: "Project" },
          { value: "custom", label: "Your groups" },
          { value: "status", label: "Status" },
          { value: "label", label: "Label" },
          { value: "activity", label: "Last used (Today, Yesterday…)" },
          { value: "none", label: "No groups" },
        ]}
        onChange={(value) => set("groupBy", value)}
      />
    ),
    orderBy: (
      <SelectField
        label="Sort by"
        value={view.orderBy}
        options={[
          { value: "status", label: "Status" },
          { value: "activity", label: "Last prompt" },
          { value: "name", label: "Name" },
          { value: "created", label: "Newest workspace" },
          { value: "statusChanged", label: "Latest status change" },
          { value: "changes", label: "Most changed lines" },
        ]}
        onChange={(value) => set("orderBy", value)}
      />
    ),
    thenBy: (
      <SelectField
        label="Then by"
        value={view.thenBy}
        options={[
          { value: "activity", label: "Last prompt" },
          { value: "name", label: "Name" },
        ]}
        onChange={(value) => set("thenBy", value)}
      />
    ),
    statusOrder: <StatusOrder form={form} />,
    autoArchive: (
      <SelectField
        label="Archive workspaces marked done"
        hint="Never archives a worktree with uncommitted, unpushed or unknown changes. Merged pull requests follow Paseo's own setting."
        value={view.autoArchive ? String(view.autoArchive.days) : "off"}
        options={[{ value: "off", label: "Never" }, ...[1, 3, 7, 14, 30].map((days) => ({ value: String(days), label: days === 1 ? "After 1 day" : `After ${days} days` }))]}
        onChange={(value) => setOptional("autoArchive", value === "off" ? undefined : { days: Number(value) }, undefined)}
      />
    ),
    stepsCard: <SwitchField label="Show the steps card" hint="A chat's plan where you choose below, and each update to it as a row in the chat. Activities lists the steps either way." value={view.stepsCard !== false} onChange={(value) => setOptional("stepsCard", value, true)} />,
    steps:
      view.stepsCard !== false ? (
        <SelectField
          label="Where"
          value={stepsOptions(view.steps).position}
          options={[
            { value: "footer", label: "In Activities, beside the chat" },
            { value: "chat", label: "In the chat, where the agent posts its plan" },
            { value: "bottom", label: "Bottom of the sidebar" },
            { value: "top", label: "Top of the sidebar" },
          ]}
          onChange={(position) => setOptional("steps", position === "footer" ? undefined : { position }, undefined)}
        />
      ) : null,
  };
}

function reminderFields(form: Form): { [Key in keyof Profile["reminders"]]: ReactNode } {
  const reminders = form.profile.reminders;
  return {
    sound: <SwitchField label="Play a chime when a reminder is due" value={reminders.sound} onChange={(value) => form.updateProfile((profile) => void (profile.reminders.sound = value))} />,
    desktopNotification: (
      <SwitchField
        label="Desktop notification when a reminder is due"
        hint="Desktop and browser apps; Paseo asks once."
        value={reminders.desktopNotification}
        onChange={(value) => form.updateProfile((profile) => void (profile.reminders.desktopNotification = value))}
      />
    ),
  };
}

// Paseo shows one sidebar view at a time and plugins cannot pick it, so say plainly when the
// Morphise view is on but not the one Paseo is showing.
// Paseo 0.21 and later: picks the sidebar view in this window from here, following Paseo's own choice.
function SidebarViewSwitch() {
  const control = useValue(sidebarViewControl);
  const active = useMorphiseSidebarActive(control);
  const [failed, setFailed] = useState<string | null>(null);
  if (!control) return null;
  const set = (on: boolean) => {
    setFailed(null);
    showMorphiseSidebar(control, on).catch((error: unknown) => setFailed(error instanceof Error ? error.message : String(error)));
  };
  return <SwitchField label="Use Morphise's sidebar" hint="Shows the Morphise sidebar view in this window; off shows Paseo's own sidebar." value={active} onChange={set} error={failed} />;
}

function ViewCallout({ form }: { form: Form }) {
  const shownNow = useValue(viewPresence);
  const device = useSettings(viewStateSettings);
  // Shown this session, or ever on this device; while the device setting loads, no note (rather than a false one).
  const shown = shownNow || device.status !== "ready" || device.values.viewShown;
  if (!form.profile.sidebar.view.enabled || shown) return null;
  const { theme } = form;
  return (
    <View style={{ flexDirection: "row", gap: 10, padding: 12, borderRadius: radius.lg, borderWidth: 1, borderColor: theme.colors.statusWarning, backgroundColor: theme.colors.surface1 }}>
      <Icon name="TriangleAlert" size={16} color={theme.colors.statusWarning} />
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={{ color: theme.colors.foreground, fontSize: fontSize.base, fontWeight: "600" }}>Paseo is still showing its own sidebar</Text>
        <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontSize.sm }}>
          These settings change the Morphise sidebar view. To see it, open Paseo's Settings, then Sidebar, then Sidebar view, and pick
          Morphise. This note goes away once the view is showing in this window.
        </Text>
      </View>
    </View>
  );
}

// ---------- Chat ----------

// Whether Morphise draws chat rows, and the chat features that are not about drawing them. How the rows look and fold is
// fixed. Every choice here uses Paseo's timeline API, so it works on phones too; prompts and replies are never redrawn,
// so Paseo's Fork and Copy on them always stay.
export function ChatTab(form: Form): ReactNode {
  const chat = form.profile.chat ?? {};
  // Written only when it differs from the default, so older versions can still read an unchanged profile.
  const setChat = <Key extends keyof ChatSettings>(key: Key, value: ChatSettings[Key] | undefined) =>
    form.updateProfile((profile) => {
      const next: ChatSettings = { ...(profile.chat ?? {}) };
      if (value === undefined) delete next[key];
      else next[key] = value;
      if (Object.keys(next).length) profile.chat = next;
      else delete profile.chat;
    });
  const on = chat.enabled !== false;
  return (
    <>
      <SettingsSection title="Chat rows" info="Morphise draws tool calls as compact rows, thinking as a folded row, steps between replies merged into one row, and notices as rows. Prompts and replies are never redrawn.">
        <SettingsCard>
          <SwitchField label="Let Morphise draw chat rows" hint="When this is off, every row stays as Paseo draws it." value={on} onChange={(value) => setChat("enabled", value ? undefined : false)} />
        </SettingsCard>
      </SettingsSection>
      {on ? (
        <SettingsSection title="Turn recap" info="After a turn that changed files or had a command fail, one row that sums it up: the files changed (+ and − lines) and the commands that failed. It opens to an Edited row per file and a Ran row per failed command. Turns that changed nothing get none; Paseo already shows how long each turn took.">
          <SettingsCard>
            <SwitchField label="Add a recap after each turn" hint="Written into the chat by this host's daemon, so every app sees it." value={recapOn(chat)} onChange={(value) => setChat("recap", value ? undefined : false)} />
          </SettingsCard>
        </SettingsSection>
      ) : null}
      {/* Not about drawing rows, so they stay when Morphise's chat rows are off. */}
      <ShowInPaseoSetting theme={form.theme} />
      <ActivitiesHelperSetting />
      <ActivitiesLookSetting />
      <SessionStatsSetting />
    </>
  );
}

// ---------- General ----------

// Settings that reach both the chat and the sidebar.
export function GeneralTab(form: Form): ReactNode {
  const view = viewFields(form);
  return (
    <>
      <UpdateSection form={form} />
      <ThemeSection form={form} />
      <ExtrasSection form={form} />
      <ActivityTabSetting />
      <SettingsSection title="Steps card" info="A chat's plan, in Activities unless you pick another place here. While it is on, Claude agents start with Claude Code's task-list tools, and each new Claude chat is asked to keep its task list with them, so it publishes a plan.">
        <SettingsCard>{VIEW_SECTIONS.steps.map((key) => view[key])}</SettingsCard>
      </SettingsSection>
      <CreditsSection form={form} />
    </>
  );
}

// The colours of Morphise's theme in Paseo's Appearance list (THEME_STYLES).
function ThemeSection({ form }: { form: Form }) {
  const { prefs, set } = polishEditor(form);
  return (
    <SettingsSection title="Theme" info="The look of the Morphise theme. Choose Morphise in Paseo's Settings, Appearance, for it to show. Morphise Glass floats the sidebar as a pane of glass over a softly lit page, with the message box and menus as glass too; the chat stays solid. Desktop and web.">
      <SettingsCard>
        <SelectField label="Colours" value={prefs.theme} options={THEME_STYLES} onChange={(value) => set("theme", value)} />
      </SettingsCard>
    </SettingsSection>
  );
}

// Features ported from other plugins, each with its own switch (shared/extras.ts).
function ExtrasSection({ form }: { form: Form }) {
  const { prefs, set } = polishEditor(form);
  const prefsOn = (key: "phoneNotifySubagents" | "phoneNotifyCanceled") => form.profile.chat?.polish?.[key] === true;
  const test = useRpc(phoneNotifyTest);
  const [result, setResult] = useState<{ busy: boolean; text?: string; error?: string }>({ busy: false });
  const sendTest = () => {
    setResult({ busy: true });
    void test({}).then(
      ({ phones, error }) => setResult(error ? { busy: false, error } : { busy: false, text: phones ? `Sent to ${phones} phone${phones === 1 ? "" : "s"}.` : undefined, error: phones ? undefined : "No phone can be notified. Connect the Paseo phone app to this host, signed in without a project limit." }),
      (reason: unknown) => setResult({ busy: false, error: String(reason) }),
    );
  };
  return (
    <SettingsSection title="Extras" info="Features from other Paseo plugins, built into Morphise. Each one can be turned off.">
      <SettingsCard>
        <SelectField
          label="Mute browser audio"
          hint="Paseo Desktop only. Keep playback running. Choose whether to mute other workspaces or also inactive tabs in each pane."
          value={prefs.browserAudio}
          options={[{ value: "never", label: "Never" }, { value: "workspaces", label: "Workspaces only" }, { value: "workspaces-and-tabs", label: "Workspaces and tabs" }]}
          onChange={(value) => set("browserAudio", value)}
        />
        {EXTRAS.map((extra) => <SwitchField key={extra.key} label={extra.title} hint={extra.info} value={extraOn(form.profile.chat, extra.key)} onChange={(value) => set(extra.key, value)} />)}
        {extraOn(form.profile.chat, "phoneNotify") ? (
          <>
            <SwitchField label="Include subagents" hint="Subagents' finished turns, failures and permission requests push too." value={prefsOn("phoneNotifySubagents")} onChange={(value) => set("phoneNotifySubagents", value)} />
            <SwitchField label="Canceled turns" hint="A turn you stop pushes too." value={prefsOn("phoneNotifyCanceled")} onChange={(value) => set("phoneNotifyCanceled", value)} />
          </>
        ) : null}
        {extraOn(form.profile.chat, "phoneNotify") ? <SettingsAction label="Test phone notification" hint={result.text ?? "Sends one fixed sentence to each registered phone."} error={result.error} actionLabel={result.busy ? "Sending" : "Send"} disabled={result.busy} onPress={sendTest} /> : null}
      </SettingsCard>
    </SettingsSection>
  );
}

// Plugins Morphise ports code from (each file names its source; NOTICE.md holds the licences).
const CREDITS: readonly { name: string; author: string; uses: string }[] = [
  { name: "Smooth Scroll", author: "joonheeu", uses: "following replies and keeping your reading position" },
  { name: "Mute inactive browsers", author: "kueronya", uses: "browser audio in inactive workspaces and tabs" },
  { name: "Chat Polish", author: "Hieu Le", uses: "chat rows, merged steps, pictures, pages, diagrams and the restyle" },
  { name: "Shell Yeah", author: "Steve Castaneda", uses: "the command runner behind /run and the Run buttons" },
  { name: "Quote", author: "Chechulin Serhii", uses: "the bar over selected text" },
  { name: "Better Paseo", author: "ABorakati", uses: "generated titles and conversation search" },
  { name: "Project Groups", author: "topar12", uses: "your own groups of projects in the sidebar" },
  { name: "Harness Stats", author: "kogekiplay", uses: "session stats from each chat's log" },
  { name: "Activity", author: "koinzhang", uses: "the Activity tab and the Tools counts in Stats" },
  { name: "Project artifacts", author: "Wojciech Lecki", uses: "the project's artifacts in Activities and their agent tools" },
  { name: "Folder", author: "jjayjackie", uses: "the Folder file explorer" },
  { name: "Floating Islands", author: "Jeroen Frenken", uses: "the floating layout and the New workspace dialog" },
  { name: "A2UI", author: "Joe Hutchinson", uses: "agent UI cards (Apache-2.0)" },
  { name: "Contextualise", author: "monarchmaisuriya", uses: "the tabbed composer pill the Notes pill follows, as an idea; no code is copied" },
  { name: "Phone notify", author: "opennavo", uses: "phone notifications and their subagent and canceled-turn options, as ideas; no code is copied" },
];

// One row per plugin, as Paseo draws its settings rows, so the card's padding matches every other card.
function CreditsSection(_props: { form: Form }) {
  return (
    <SettingsSection title="Credits" info="Morphise includes code or ideas from these Paseo plugins. Their licences (MIT, and Apache-2.0 for A2UI) are in NOTICE.md in Morphise's repository.">
      <SettingsCard>
        {CREDITS.map((credit) => (
          <SettingsRow key={credit.name} label={credit.name} hint={`By ${credit.author}: ${credit.uses}.`} />
        ))}
      </SettingsCard>
    </SettingsSection>
  );
}

// "Show in Paseo": whether agents get the tool. Its own host-wide document (shared/show.ts), not a
// layout setting; missing means on.
// Session stats (their own document, so older Morphise versions ignore it): the card in Activities for each
// Claude Code or Codex chat, the Stats panel, the details pane's Session section, and an optional strip under the message box.
function SessionStatsSetting() {
  const stored = useSettings(statsSettings);
  const [failed, setFailed] = useState<string | null>(null);
  if (stored.status !== "ready") return <StoredSettingStatus title="Session stats" label="Show session stats" stored={stored} />;
  const set = (patch: Partial<typeof stored.values>) => {
    setFailed(null);
    void stored.save({ ...stored.values, ...patch }, stored.revision).then((ok) => {
      if (!ok) setFailed(stored.saveError ?? "Another app saved this setting at the same moment; try again");
    });
  };
  return (
    <SettingsSection title="Session stats" info="Turns, model steps, model and tool time, time to first token, output speed, tokens, cache hit, and the tools used (prompts, skills, MCP, shell, file reads and writes) for each Claude Code or Codex chat, read from the chat's own log on the daemon's computer (counts only; nothing is stored or sent). Times come from the log's timestamps, so they are estimates.">
      <SettingsCard>
        <SwitchField label="Show session stats" hint="The Session stats card in Activities, the Stats panel, and Session in the Agents view's details." value={stored.values.enabled} onChange={(enabled) => set({ enabled })} error={failed} />
        <SwitchField label="Strip under the message box (desktop and web)" hint="The same readings in a line under the message box. It reads Paseo's page, so a Paseo update can hide it." value={stored.values.desktopStrip} onChange={(desktopStrip) => set({ desktopStrip })} />
      </SettingsCard>
    </SettingsSection>
  );
}

// How "Your groups" are ordered (its own host-wide document, so older Morphise versions ignore it); missing means on.
function GroupOrderSetting() {
  const stored = useSettings(groupOrderSettings);
  const [failed, setFailed] = useState<string | null>(null);
  if (stored.status !== "ready") return <StoredSettingStatus title="Your groups" label="Your groups order" stored={stored} />;
  const save = (change: Partial<typeof stored.values>) => {
    setFailed(null);
    void stored.save({ ...stored.values, ...change }, stored.revision).then((ok) => {
      if (!ok) setFailed(stored.saveError ?? "Another app saved this setting at the same moment; try again");
    });
  };
  return (
    <SettingsSection title="Your groups" info="When the sidebar view is grouped by Your groups (Display, Group by).">
      <SettingsCard>
        <SwitchField
          label="Most recently used group first"
          hint="The group whose workspace you used last goes to the top; Ungrouped stays last. Turn off to order groups yourself by dragging or Move up and Move down."
          value={stored.values.lastUsedFirst}
          onChange={(lastUsedFirst) => save({ lastUsedFirst })}
          error={failed}
        />
        <SwitchField
          label="Most recently used project first in each group"
          hint="Inside each of your groups, the project whose workspace you used last goes to the top; Ungrouped follows Display. While on, dragging a project only moves it to another group. Turn off to order projects yourself by dragging."
          value={stored.values.projectsLastUsedFirst}
          onChange={(projectsLastUsedFirst) => save({ projectsLastUsedFirst })}
        />
      </SettingsCard>
    </SettingsSection>
  );
}

// The Activity tab in the Workbench (its own host-wide document, so older Morphise versions ignore it); missing means on.
function ActivityTabSetting() {
  const stored = useSettings(activitySettings);
  const [failed, setFailed] = useState<string | null>(null);
  if (stored.status !== "ready") return <StoredSettingStatus title="Activity" label="Show the Activity tab" stored={stored} />;
  return (
    <SettingsSection title="Activity" info="A Workbench tab with how agents were used: sessions, prompts, skills, MCP tools and models over time, by provider and project. It counts Claude Code and Codex chats from their own logs on the daemon's computer and keeps the counts (numbers and tool names, no conversation text) in Paseo's plugin cache. Tool calls inside sub-agents are not counted.">
      <SettingsCard>
        <SwitchField
          label="Show the Activity tab"
          hint="The first tab in the Workbench."
          value={stored.values.enabled}
          onChange={(enabled) => {
            setFailed(null);
            void stored.save({ ...stored.values, enabled }, stored.revision).then((ok) => {
              if (!ok) setFailed(stored.saveError ?? "Another app saved this setting at the same moment; try again");
            });
          }}
          error={failed}
        />
      </SettingsCard>
    </SettingsSection>
  );
}

// Morphise's agent tools that a provider's Paseo tool policy blocks, as the daemon saw on the latest chat it opened for that provider.
function ToolPolicyNote({ theme }: { theme: Form["theme"] }) {
  const read = useRpc(toolPolicyRead);
  const policy = useQuery({ queryKey: ["morphise", "tool-policy"], queryFn: () => read({}), retry: false, refetchOnWindowFocus: false });
  const lines = policy.data ? toolPolicyLines(policy.data) : [];
  if (!lines.length) return null;
  return <View style={{ paddingHorizontal: 12, gap: 2 }}>{lines.map((line) => <Text key={line} style={{ color: theme.colors.foregroundMuted, fontSize: fontSize.sm }}>{line}</Text>)}</View>;
}

function ActivitiesHelperSetting() {
  const stored = useSettings(activitiesSettings);
  const [failed, setFailed] = useState<string | null>(null);
  if (stored.status !== "ready") return <StoredSettingStatus title="Activities helper" label="Read questions and text to paste from replies (off until it loads)" stored={stored} />;
  const set = (helper: boolean) => {
    setFailed(null);
    void stored.save({ helper }, stored.revision).then((ok) => { if (!ok) setFailed(stored.saveError ?? "Another app saved this setting at the same moment; try again"); });
  };
  return (
    <SettingsSection title="Activities helper" info="The Activities tab beside each chat shows its state, steps, pull requests, failed commands, where it started and every turn, all read from the chat itself. With this on, after each turn of a top-level chat a hidden helper agent, on that chat's own provider and model, also reads its latest reply for the chat's goal, the questions it asks you (with answer buttons) and text written for you to send someone. It costs one short model call per new reply. The helper is sent the chat's first message (up to 2,000 characters) and its latest reply (up to 8,000), with key-shaped text hidden first.">
      <SettingsCard>
        <SwitchField label="Read questions and text to paste from replies" error={failed} hint="Off by default. Answer buttons send a normal message to the chat; nothing is sent outside Paseo." value={stored.values.helper} onChange={set} />
      </SettingsCard>
    </SettingsSection>
  );
}

function ActivitiesLookSetting() {
  const stored = useSettings(activityCardSettings);
  const [on, setOn, , failed] = useDeviceValue(stored, "colorAndMotion", true);
  if (stored.status !== "ready") return <StoredSettingStatus title="Activities look" label="Colour and motion in Activities" stored={stored} />;
  return (
    <SettingsSection title="Activities look" info="Kept on this device only. Card icons are always gray; colour marks a state, a merged pull request and the model's bar.">
      <SettingsCard>
        <SwitchField label="Colour and motion in Activities" hint="On by default. Off: merged pull requests and the model's bar are gray, and nothing turns, grows or fades. States such as failed keep their colour. Your device's reduced motion setting stills the movements by itself." value={on} onChange={setOn} error={failed} />
      </SettingsCard>
    </SettingsSection>
  );
}

function ShowInPaseoSetting({ theme }: { theme: Form["theme"] }) {
  const stored = useSettings(showSettings);
  const [failed, setFailed] = useState<string | null>(null);
  if (stored.status !== "ready") {
    // The daemon treats a document it cannot read as off; Reset is the way back to the default (on).
    return <StoredSettingStatus title="Show in Paseo" label={stored.status === "invalid" ? "Let agents open things in Paseo (off until fixed)" : "Let agents open things in Paseo (refused until it loads)"} stored={stored} />;
  }
  const set = (on: boolean) => {
    setFailed(null);
    void stored.save(on ? {} : { enabled: false }, stored.revision).then((ok) => {
      if (!ok) setFailed(stored.saveError ?? "Another app saved this setting at the same moment; try again");
    });
  };
  return (
    <SettingsSection title="Show in Paseo" info="Agents in your chats can bring a chat, terminal, workspace or Morphise screen to the front of the Paseo window you used last, put text in an empty message box for you to read and send, and pin workspaces. They never send or press anything, and sub-agents and background helpers cannot use it.">
      <SettingsCard>
        <SwitchField
          label="Let agents open things in Paseo"
          error={failed}
          hint={"Turning it off stops it at once. Turning it on reaches new chats; reopen a chat (or restart the daemon) for one that is already open. Terminals and workspaces need Morphise's sidebar view selected in Paseo."}
          value={showEnabled(stored.values)}
          onChange={set}
        />
      </SettingsCard>
      <ToolPolicyNote theme={theme} />
    </SettingsSection>
  );
}

// The sidebar's design on this device: Status sections (Awaiting, Ongoing, Completed), or Classic groups with the status
// toolbar above them.
function SidebarDesignSetting() {
  const stored = useSettings(bottomSectionSettings);
  const [design, setDesign, , failed] = useDeviceValue(stored, "design", "status");
  if (stored.status !== "ready") return <StoredSettingStatus title="Sidebar design" label="Sidebar design on this device" stored={stored} />;
  return (
    <SettingsSection title="Sidebar design" info="Saved on this device. Status groups work by attention, activity and completion; Classic keeps your grouping under a status toolbar.">
      <SettingsCard>
        <SelectField label="Design" value={design} options={[{ value: "status", label: "Status" }, { value: "classic", label: "Classic" }]} onChange={setDesign} error={failed} />
      </SettingsCard>
    </SettingsSection>
  );
}

// The app rail's look (RAIL_DESIGNS).
function RailDesignSetting({ form }: { form: Form }) {
  const { prefs, set } = polishEditor(form);
  return (
    <SettingsSection title="App rail" info="The column of icons at the sidebar's left edge, on desktop and web. Bordered draws each button as a card; Minimal has no borders, a narrower column and the same small space on every side. Rows has no column: every icon sits in one centred row above the list.">
      <SettingsCard>
        <SelectField label="Rail design" value={prefs.sidebarRailFill === "minimal" || prefs.sidebarRailFill === "rows" ? prefs.sidebarRailFill : "bordered"} options={[{ value: "bordered", label: "Bordered" }, { value: "minimal", label: "Minimal" }, { value: "rows", label: "Rows" }]} onChange={(value) => set("railDesign", value)} />
        {prefs.sidebarRailFill === "minimal" || prefs.sidebarRailFill === "rows" ? <SelectField label="Icons" value={prefs.sidebarRailIcons} options={[{ value: "outlined", label: "Outlined" }, { value: "filled", label: "Filled" }]} onChange={(value) => set("railIcons", value)} /> : null}
      </SettingsCard>
    </SettingsSection>
  );
}

// Muting inactive rows and showing background workspaces, kept on this device (the values the sidebar reads). The sidebar's
// other looks are fixed.
function SidebarLookSetting() {
  const stored = useSettings(viewStateSettings);
  const [muteInactive, setMuteInactive, , muteInactiveFailed] = useDeviceValue(stored, "muteInactive", true);
  const [mutedMonochrome, setMutedMonochrome, , mutedMonochromeFailed] = useDeviceValue(stored, "mutedMonochrome", true);
  const [showBackground, setShowBackground, , showBackgroundFailed] = useDeviceValue(stored, "showBackground", false);
  if (stored.status !== "ready") return <StoredSettingStatus title="On this device" label="Sidebar on this device" stored={stored} />;
  return (
    <SettingsSection title="On this device" info="Kept on this device only, so each app can have its own.">
      <SettingsCard>
        <SwitchField label="Mute inactive rows" hint="Only the workspace or chat selected on screen stays emphasized. Background running and unread rows are muted too. Hover or keyboard focus temporarily restores them." value={muteInactive} onChange={setMuteInactive} error={muteInactiveFailed} />
        {muteInactive ? <SwitchField label="Monochrome muted rows" hint="Muted rows also turn grey, including branch, diff and provider colours. Off: they only fade. Status marks keep their colour either way. Web and desktop only." value={mutedMonochrome} onChange={setMutedMonochrome} error={mutedMonochromeFailed} /> : null}
        <SwitchField label="Show background workspaces" hint="Workspaces an agent runs without a tab, as Paseo's Show background." value={showBackground} onChange={setShowBackground} error={showBackgroundFailed} />
      </SettingsCard>
    </SettingsSection>
  );
}

export function SidebarTab(form: Form): ReactNode {
  const view = viewFields(form);
  const reminders = reminderFields(form);
  return (
    <>
      <ViewCallout form={form} />
      <SidebarPreview theme={form.theme} profile={form.profile} />
      <SettingsSection title="Morphise sidebar view" info="These settings apply inside the Morphise sidebar view only.">
        <SettingsCard>
          {form.profile.sidebar.view.enabled ? <SidebarViewSwitch /> : null}
          {VIEW_SECTIONS.general.map((key) => view[key])}
        </SettingsCard>
      </SettingsSection>
      <SidebarDesignSetting />
      <SidebarSectionsSetting theme={form.theme} compact={form.compact} />
      <RailDesignSetting form={form} />
      <SidebarLookSetting />
      <GroupOrderSetting />
      <SettingsSection title="Auto-archive" info="Archives a workspace once it has been marked done for the time below; pinned ones stay. Any open Paseo app with Morphise does it.">
        <SettingsCard>{VIEW_SECTIONS.archive.map((key) => view[key])}</SettingsCard>
      </SettingsSection>
      <SettingsSection title="Reminders" info="Reminders set with Remind me: how you hear that one is due.">
        <SettingsCard>
          {reminders.sound}
          {reminders.desktopNotification}
        </SettingsCard>
      </SettingsSection>
    </>
  );
}

// ---------- Buttons ----------

const newAction = (): Action => ({ kind: "insert-text", text: "" });

function rowEditor(form: Form, title: string, which: "headerRows" | "footerRows"): ReactNode {
  const rows = form.profile.sidebar[which];
  const path = `sidebar.${which}`;
  return (
    <ListEditor<Row>
      form={form}
      title={title}
      itemName={which === "headerRows" ? "sidebar header row" : "sidebar footer row"}
      info={`Rows at the ${which === "headerRows" ? "top" : "bottom"} of Paseo's sidebar. Each does one thing when pressed.`}
      items={rows}
      path={path}
      onChange={(items) => form.updateProfile((profile) => void (profile.sidebar[which] = items))}
      itemLabel={(row) => row.label || "(no label)"}
      create={() => ({ id: uniqueId("row", rows.map((row) => row.id)), label: "New row", icon: "Star", action: newAction() })}
      renderItem={(row, index, update) => (
        <>
          <TextField form={form} label="Label" value={row.label} onChange={(label) => update((item) => void (item.label = label))} error={form.profileError(`${path}.${index}.label`)} />
          <TextField form={form} label="Icon" hint={ICON_HINT} value={row.icon} onChange={(icon) => update((item) => void (item.icon = icon.trim()))} error={form.profileError(`${path}.${index}.icon`)} />
          <TextField form={form} label="Id" value={row.id} onChange={(id) => update((item) => void (item.id = id.trim()))} error={form.profileError(`${path}.${index}.id`)} />
          <ActionFields form={form} action={row.action} onChange={(action) => update((item) => void (item.action = action))} errorAt={(field) => form.profileError(`${path}.${index}.action.${field}`)} />
        </>
      )}
    />
  );
}

function buttonEditor(form: Form, title: string, itemName: string, info: string, items: readonly Button[], path: string, write: (profile: Profile, items: Button[]) => void): ReactNode {
  return (
    <ListEditor<Button>
      form={form}
      title={title}
      itemName={itemName}
      info={info}
      items={items}
      path={path}
      onChange={(next) => form.updateProfile((profile) => write(profile, next))}
      itemLabel={(button) => button.title || "(no title)"}
      create={() => ({ id: uniqueId("button", items.map((button) => button.id)), title: "New button", icon: "Star", action: newAction() })}
      renderItem={(button, index, update) => {
        const at = (field: string) => form.profileError(`${path}.${index}.${field}`);
        return (
          <>
            <TextField form={form} label="Title" value={button.title} onChange={(text) => update((item) => void (item.title = text))} error={at("title")} />
            <TextField form={form} label="Short label (optional)" value={button.label ?? ""} onChange={(text) => update((item) => (text.trim() ? void (item.label = text) : void delete item.label))} error={at("label")} />
            <TextField form={form} label="Icon" hint={ICON_HINT} value={button.icon} onChange={(icon) => update((item) => void (item.icon = icon.trim()))} error={at("icon")} />
            <TextField form={form} label="Id" value={button.id} onChange={(id) => update((item) => void (item.id = id.trim()))} error={at("id")} />
            <SelectField
              label="Pressing it"
              value={"menu" in button ? "menu" : "action"}
              options={[
                { value: "action", label: "Does one thing" },
                { value: "menu", label: "Opens a menu" },
              ]}
              onChange={(value) =>
                update((item) => {
                  const target = item as Record<string, unknown>;
                  if (value === "menu" && !("menu" in item)) {
                    delete target.action;
                    target.menu = [{ id: "first", title: "First choice", action: newAction() }];
                  } else if (value === "action" && "menu" in item) {
                    delete target.menu;
                    target.action = newAction();
                  }
                })
              }
            />
            {"menu" in button ? (
              <ListEditor<MenuEntry>
                form={form}
                title="Menu choices"
                itemName="menu choice"
                items={button.menu}
                path={`${path}.${index}.menu`}
                onChange={(menu) => update((item) => void ((item as { menu: MenuEntry[] }).menu = menu))}
                itemLabel={(entry) => entry.title || "(no title)"}
                create={() => ({ id: uniqueId("choice", button.menu.map((entry) => entry.id)), title: "New choice", action: newAction() })}
                renderItem={(entry, entryIndex, updateEntry) => (
                  <>
                    <TextField form={form} label="Title" value={entry.title} onChange={(text) => updateEntry((item) => void (item.title = text))} error={at(`menu.${entryIndex}.title`)} />
                    <TextField form={form} label="Id" value={entry.id} onChange={(id) => updateEntry((item) => void (item.id = id.trim()))} error={at(`menu.${entryIndex}.id`)} />
                    <ActionFields form={form} action={entry.action} onChange={(action) => updateEntry((item) => void (item.action = action))} errorAt={(field) => at(`menu.${entryIndex}.action.${field}`)} />
                  </>
                )}
              />
            ) : (
              <ActionFields form={form} action={button.action} onChange={(action) => update((item) => void ((item as { action: Action }).action = action))} errorAt={(field) => at(`action.${field}`)} />
            )}
          </>
        );
      }}
    />
  );
}

function controlEditor(form: Form): ReactNode {
  const controls = form.profile.composer.controls;
  const path = "composer.controls";
  return (
    <ListEditor<Control>
      form={form}
      title="Message box controls"
      itemName="message box control"
      info="Buttons, switches and pickers in every message box."
      items={controls}
      path={path}
      onChange={(items) => form.updateProfile((profile) => void (profile.composer.controls = items))}
      itemLabel={(control) => control.title || "(no title)"}
      create={() => ({ kind: "action", id: uniqueId("control", controls.map((control) => control.id)), title: "New control", icon: "Star", action: newAction() })}
      renderItem={(control, index, update) => {
        const at = (field: string) => form.profileError(`${path}.${index}.${field}`);
        const base = { id: control.id, title: control.title, icon: control.icon };
        return (
          <>
            <SelectField
              label="Kind"
              value={control.kind}
              options={[
                { value: "action", label: "Button" },
                { value: "toggle", label: "On/off switch saved on the chat" },
                { value: "select", label: "Picker for model, mode or thinking" },
              ]}
              onChange={(kind) =>
                kind !== control.kind &&
                form.updateProfile((profile) => {
                  profile.composer.controls[index] =
                    kind === "action"
                      ? { kind, ...base, action: newAction() }
                      : kind === "toggle"
                        ? { kind, ...base, metadataKey: "morphise.flag" }
                        : { kind, ...base, target: "model", options: [{ label: "Default", value: "default" }] };
                })
              }
            />
            <TextField form={form} label="Title" value={control.title} onChange={(text) => update((item) => void (item.title = text))} error={at("title")} />
            <TextField form={form} label="Icon" hint={ICON_HINT} value={control.icon} onChange={(icon) => update((item) => void (item.icon = icon.trim()))} error={at("icon")} />
            <TextField form={form} label="Id" value={control.id} onChange={(id) => update((item) => void (item.id = id.trim()))} error={at("id")} />
            {control.kind === "action" ? (
              <ActionFields form={form} action={control.action} onChange={(action) => update((item) => void ((item as { action: Action }).action = action))} errorAt={(field) => at(`action.${field}`)} />
            ) : null}
            {control.kind === "toggle" ? (
              <TextField form={form} label="Saved as chat metadata key" value={control.metadataKey} onChange={(key) => update((item) => void ((item as { metadataKey: string }).metadataKey = key.trim()))} error={at("metadataKey")} />
            ) : null}
            {control.kind === "select" ? (
              <>
                <SelectField
                  label="Changes"
                  value={control.target}
                  options={[
                    { value: "model", label: "Model" },
                    { value: "mode", label: "Mode" },
                    { value: "thinking", label: "Thinking level" },
                  ]}
                  onChange={(target) => update((item) => void ((item as { target: typeof target }).target = target))}
                />
                <ListEditor<{ label: string; value: string }>
                  form={form}
                  title="Choices"
                  itemName="choice"
                  items={control.options}
                  path={`${path}.${index}.options`}
                  onChange={(options) => update((item) => void ((item as { options: typeof options }).options = options))}
                  itemLabel={(option) => option.label || "(no label)"}
                  create={() => ({ label: "New choice", value: "" })}
                  renderItem={(option, optionIndex, updateOption) => (
                    <>
                      <TextField form={form} label="Label" value={option.label} onChange={(text) => updateOption((item) => void (item.label = text))} error={at(`options.${optionIndex}.label`)} />
                      <TextField form={form} label="Value" value={option.value} onChange={(text) => updateOption((item) => void (item.value = text.trim()))} error={at(`options.${optionIndex}.value`)} />
                    </>
                  )}
                />
              </>
            ) : null}
          </>
        );
      }}
    />
  );
}

export function ButtonsTab(form: Form): ReactNode {
  return (
    <>
      {rowEditor(form, "Sidebar header rows", "headerRows")}
      {rowEditor(form, "Sidebar footer rows", "footerRows")}
      {buttonEditor(form, "Workspace header buttons", "workspace header button", "Shown in every workspace's header.", form.profile.header.buttons, "header.buttons", (profile, items) => void (profile.header.buttons = items))}
      {buttonEditor(form, "Message box pills", "message box pill", "Shown above every chat's message box.", form.profile.composer.pills, "composer.pills", (profile, items) => void (profile.composer.pills = items))}
      {controlEditor(form)}
    </>
  );
}

// ---------- Commands ----------

function metadataText(metadata: Preset["metadata"]): string {
  return Object.entries(metadata ?? {})
    .map(([key, value]) => `${key}=${typeof value === "string" ? value : JSON.stringify(value)}`)
    .join("\n");
}

export function CommandsTab(form: Form): ReactNode {
  const { slashCommands, commandCenter, newWorkspace } = form.profile;
  return (
    <>
      <ListEditor<SlashCommand>
        form={form}
        title="Slash commands"
        itemName="slash command"
        info="Typed as /name in a chat's message box."
        items={slashCommands}
        path="slashCommands"
        onChange={(items) => form.updateProfile((profile) => void (profile.slashCommands = items))}
        itemLabel={(command) => `/${command.name}`}
        create={() => ({ name: uniqueId("command", slashCommands.map((command) => command.name)), description: "New command", argumentHint: "", action: newAction() })}
        renderItem={(command, index, update) => {
          const at = (field: string) => form.profileError(`slashCommands.${index}.${field}`);
          return (
            <>
              <TextField form={form} label="Name" value={command.name} onChange={(name) => update((item) => void (item.name = name.trim()))} error={at("name")} />
              <TextField form={form} label="Description" value={command.description} onChange={(text) => update((item) => void (item.description = text))} error={at("description")} />
              <TextField form={form} label="Argument hint" value={command.argumentHint} onChange={(text) => update((item) => void (item.argumentHint = text))} error={at("argumentHint")} />
              <ActionFields form={form} action={command.action} onChange={(action) => update((item) => void (item.action = action))} errorAt={(field) => at(`action.${field}`)} />
            </>
          );
        }}
      />
      <ListEditor<CommandItem>
        form={form}
        title="Command Center items"
        itemName="Command Center item"
        info="Extra entries in Paseo's Command Center. Each does one thing when chosen."
        items={commandCenter}
        path="commandCenter"
        onChange={(items) => form.updateProfile((profile) => void (profile.commandCenter = items))}
        itemLabel={(item) => item.title || "(no title)"}
        create={() => ({ id: uniqueId("item", commandCenter.map((item) => item.id)), title: "New item", icon: "Star", action: newAction() })}
        renderItem={(item, index, update) => {
          const at = (field: string) => form.profileError(`commandCenter.${index}.${field}`);
          return (
            <>
              <TextField form={form} label="Title" value={item.title} onChange={(text) => update((next) => void (next.title = text))} error={at("title")} />
              <TextField form={form} label="Icon" hint={ICON_HINT} value={item.icon} onChange={(icon) => update((next) => void (next.icon = icon.trim()))} error={at("icon")} />
              <TextField form={form} label="Id" value={item.id} onChange={(id) => update((next) => void (next.id = id.trim()))} error={at("id")} />
              <TextField
                form={form}
                label="Search words (comma-separated)"
                value={(item.keywords ?? []).join(", ")}
                onChange={(text) =>
                  update((next) => {
                    const words = text.split(",").map((word) => word.trim()).filter(Boolean);
                    if (words.length) next.keywords = words;
                    else delete next.keywords;
                  })
                }
                error={at("keywords")}
              />
              <ActionFields form={form} action={item.action} onChange={(action) => update((next) => void (next.action = action))} errorAt={(field) => at(`action.${field}`)} />
            </>
          );
        }}
      />
      <ListEditor<Preset>
        form={form}
        title="New workspace presets"
        itemName="new workspace preset"
        info="Choices in a Preset picker on Paseo's new workspace screen. Each sets the isolation and the workspace metadata."
        items={newWorkspace.presets}
        path="newWorkspace.presets"
        onChange={(items) => form.updateProfile((profile) => void (profile.newWorkspace.presets = items))}
        itemLabel={(preset) => preset.label || "(no label)"}
        create={() => ({ id: uniqueId("preset", newWorkspace.presets.map((preset) => preset.id)), label: "New preset" })}
        renderItem={(preset, index, update) => {
          const at = (field: string) => form.profileError(`newWorkspace.presets.${index}.${field}`);
          return (
            <>
              <TextField form={form} label="Label" value={preset.label} onChange={(text) => update((item) => void (item.label = text))} error={at("label")} />
              <TextField form={form} label="Id" value={preset.id} onChange={(id) => update((item) => void (item.id = id.trim()))} error={at("id")} />
              <SelectField
                label="Isolation"
                value={preset.isolation ?? "unchanged"}
                options={[
                  { value: "unchanged", label: "Leave as chosen" },
                  { value: "local", label: "Local" },
                  { value: "worktree", label: "Worktree" },
                ]}
                onChange={(value) => update((item) => (value === "unchanged" ? void delete item.isolation : void (item.isolation = value)))}
              />
              {multiline(
                form,
                "Workspace metadata (key=value per line)",
                metadataText(preset.metadata),
                (text) =>
                  update((item) => {
                    const metadata = parseMetadataText(text);
                    if (metadata) item.metadata = metadata as Preset["metadata"];
                    else delete item.metadata;
                  }),
                at("metadata"),
                64,
                true,
              )}
            </>
          );
        }}
      />
    </>
  );
}

// ---------- Prompts ----------

export function PromptsTab(form: Form): ReactNode {
  const { prompts } = form.document;
  return (
    <><ListEditor<Prompt>
      form={form}
      title="Prompts"
      itemName="prompt"
      info="Shared by every layout; pick one from the Prompts box in any chat's message box."
      items={prompts}
      path="prompts"
      inDocument
      onChange={(items) => form.updateDocument((document) => void (document.prompts = items))}
      itemLabel={(prompt) => `${prompt.starred ? "★ " : ""}${prompt.title || "(no title)"}`}
      create={() => ({ id: uniqueId("prompt", prompts.map((prompt) => prompt.id)), title: "New prompt", text: "", starred: false })}
      renderItem={(prompt, index, update) => {
        const at = (field: string) => form.documentError(`prompts.${index}.${field}`);
        return (
          <>
            <TextField form={form} label="Title" value={prompt.title} onChange={(text) => update((item) => void (item.title = text))} error={at("title")} />
            {multiline(form, "Text", prompt.text, (text) => update((item) => void (item.text = text)), at("text"))}
            <SwitchField label="Starred (listed first)" value={prompt.starred} onChange={(starred) => update((item) => void (item.starred = starred))} />
            <TextField form={form} label="Id" value={prompt.id} onChange={(id) => update((item) => void (item.id = id.trim()))} error={at("id")} />
          </>
        );
      }}
    /></>
  );
}
