import { useRpc } from "@getpaseo/plugin/client";
import { SettingsAction, SettingsCard } from "@getpaseo/plugin/client/ui";
import { SettingsSection } from "../settings-section";
import { type ReactNode, useEffect, useState } from "react";
import { Pressable, Text } from "react-native";
import type { ChatSettings } from "../../shared/chat-view";
import { POLISH_DEFAULTS, type PolishSettings, polishPrefs, terminalPaddingValue } from "../../shared/polish/prefs";
import { applyUpdate, checkUpdate, type Revision, type UpdateStatus } from "../../shared/polish/update";
import { t } from "../polish/i18n";
import { BrowserControl } from "../polish/pages/browser-control";
import { tokens } from "../ui/kit";
import { MessagesPreview, PagesPreview, PreviewWidth } from "./previews";
import { type Form, SelectField, SwitchField, TextField } from "./fields";
import { fontSize } from "../../shared/design/tokens";
import { openLink } from "../open-link";

// Settings for the features ported chat parts (credits in NOTICE.md). They live in the
// profile's `chat.polish`; a value equal to its default is removed, so older Morphise versions
// can still read an unchanged profile.

export function polishEditor(form: Form) {
  const polish = form.profile.chat?.polish ?? {};
  const prefs = polishPrefs(form.profile.chat);
  const change = (apply: (next: PolishSettings) => void) =>
    form.updateProfile((profile) => {
      const chat: ChatSettings = { ...(profile.chat ?? {}) };
      const next: PolishSettings = { ...(chat.polish ?? {}) };
      apply(next);
      for (const key of Object.keys(next) as (keyof PolishSettings)[]) {
        if (next[key] === undefined || JSON.stringify(next[key]) === JSON.stringify(POLISH_DEFAULTS[key])) delete next[key];
      }
      if (Object.keys(next).length) chat.polish = next;
      else delete chat.polish;
      if (Object.keys(chat).length) profile.chat = chat;
      else delete profile.chat;
    });
  const set = <Key extends keyof PolishSettings>(key: Key, value: PolishSettings[Key]) => change((next) => void (next[key] = value));
  return { polish, prefs, change, set };
}

// Messages tab: the features that work on replies and selected text, each one switch; how each looks is fixed.
export function MessagesTab(form: Form): ReactNode {
  const { polish, prefs, set } = polishEditor(form);
  const hexError = (value: string) => !value.trim() || /^#[0-9a-f]{6}$/i.test(value.trim()) ? null : "Use a color like #202124, or clear for Auto.";
  return (
    <>
      <SettingsSection title="Preview" info="A sample chat drawn with the choices below, before they save.">
        <SettingsCard>
          <PreviewWidth theme={form.theme} compact={form.compact}>{(compact) => <MessagesPreview theme={form.theme} prefs={prefs} chat={form.profile.chat} compact={compact} />}</PreviewWidth>
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="Scrolling" info="Desktop and web. Follows new replies with a short glide unless reduced motion is on.">
        <SettingsCard>
          <SwitchField label="Smooth scroll" hint="While reading earlier messages, Enter sends without moving you. Press Enter again to jump to the latest reply." value={prefs.smoothScroll} onChange={(value) => set("smoothScroll", value)} />
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="Quick replies" info="Desktop and web. Questions with descriptions, previews or multiple selections keep their full layout.">
        <SettingsCard>
          <SwitchField label="Show compact choices for simple questions" value={prefs.quickReplies} onChange={(value) => set("quickReplies", value)} />
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="Selection bar" info="Select text in a chat (desktop and web) to quote it into the message box, reply to it, ask a side chat about it, copy it, or bookmark it.">
        <SettingsCard>
          <SwitchField label="Show a bar over selected text" value={prefs.selection === "on"} onChange={(value) => set("selection", value)} />
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="Pictures" info="Replies that are only images show as thumbnails made by this host's daemon.">
        <SettingsCard>
          <SwitchField label={t("prefs.row.imageStacks")} hint={t("prefs.hint.imageStacks")} value={prefs.imageStacks === "on"} onChange={(value) => set("imageStacks", value)} />
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="Hover previews" info="Desktop and web: rest the pointer on a folded tool or thought row to read its content in a floating preview. It closes when the pointer leaves, on scroll, or with Escape.">
        <SettingsCard>
          <SwitchField label="Preview folded rows on hover" value={prefs.hoverPreviews} onChange={(value) => set("hoverPreviews", value)} />
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="Tables" info="Desktop and web: copy Paseo's tables as Markdown, and pick cells to copy or add to the message box. Tables look as Paseo draws them.">
        <SettingsCard>
          <SwitchField label="Copy and cell selection on tables" hint="A copy button at a table's top-left corner. Double-click a cell, or drag across cells (Cmd or Ctrl adds more), then Copy or Add to chat." value={prefs.tableCopy} onChange={(value) => set("tableCopy", value)} />
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="Links" info="Desktop and web: a small mark before each link in replies and Markdown previews, sized and aligned to the text. Web links show the site's own icon (a logo or globe until it arrives); file paths a mark for their type (code, text, image, video, audio, archive, spreadsheet, script, secret, config, data, font) or a folder. The link itself is unchanged.">
        <SettingsCard>
          <SwitchField label="Link icons" hint="On by default." value={prefs.linkIcons === "on"} onChange={(value) => set("linkIcons", value ? undefined : false)} />
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="Commands" info="Desktop and web: run a shell command from a reply, as you, in that chat's folder, with live output under its code block. /run followed by a command works everywhere, phones included, in a chat that has replied at least once. When a run ends on its own, its output goes to the chat's agent. The runner is ported from Shell Yeah by Steve Castaneda (MIT).">
        <SettingsCard>
          <SwitchField label="Run buttons on shell code blocks" hint="A Run button beside Copy code on bash, sh and zsh blocks; the output opens under the block. Commands that need administrator rights, delete files, discard changes, force-push or run a script from the internet ask first." value={prefs.runButtons} onChange={(value) => set("runButtons", value)} />
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="Conversation controls" info="Sticky questions, sent-message protection and Archive & new use Paseo’s desktop and web chat UI. Workspace questions uses recent local history, without a model request.">
        <SettingsCard>
          <SwitchField label="Sticky questions" hint="Keep the prompt for the turn you’re reading visible." value={!!polish.stickyQuestions} onChange={(value) => set("stickyQuestions", value || undefined)} />
          <SwitchField label="Protect sent messages" hint="Hide edit and rewind controls on sent messages. Turn this off to use them again." value={!!polish.protectSentMessages} onChange={(value) => set("protectSentMessages", value || undefined)} />
          <SwitchField label="Archive & new" hint="Offer a confirmed way to archive an idle chat and start a fresh draft." value={!!polish.archiveAndNew} onChange={(value) => set("archiveAndNew", value || undefined)} />
          <SwitchField label="Workspace question suggestions" hint="Review previous questions from this workspace and add one to your draft." value={!!polish.workspaceQuestions} onChange={(value) => set("workspaceQuestions", value || undefined)} />
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="Composer and surfaces" info="Desktop and web. Leave a color empty to use a theme-aware fill. Image filenames become editable text in the draft; attachments still use Paseo's paste handling.">
        <SettingsCard>
          <SwitchField label="Stronger composer contrast" value={!!polish.composerContrast} onChange={(value) => set("composerContrast", value || undefined)} />
          {polish.composerContrast ? <>
            <AppearanceValue key={`${form.inputKey}:light-fill`} form={form} label="Light composer fill" value={polish.composerLightFill ?? ""} errorFor={hexError} save={(value) => set("composerLightFill", value)} />
            <AppearanceValue key={`${form.inputKey}:dark-fill`} form={form} label="Dark composer fill" value={polish.composerDarkFill ?? ""} errorFor={hexError} save={(value) => set("composerDarkFill", value)} />
          </> : null}
          <SwitchField label="Continuous corners" value={!!polish.roundedSurfaces} onChange={(value) => set("roundedSurfaces", value || undefined)} />
          <SwitchField label="Hide decorative borders" value={!!polish.quietBorders} onChange={(value) => set("quietBorders", value || undefined)} />
          <SwitchField label="Insert filenames when pasting images" value={!!polish.pasteImageNames} onChange={(value) => set("pasteImageNames", value || undefined)} />
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="Terminal" info="Desktop and web. Font options apply to terminals as Paseo mounts them. JetBrains Maple Mono must already be installed on this device.">
        <SettingsCard>
          <AppearanceValue key={`${form.inputKey}:terminal-padding`} form={form} label="Terminal padding (px)" value={prefs.tweaks?.terminalPadding ?? ""} errorFor={terminalPaddingError} save={(value) => set("terminalPadding", value)} />
          <SelectField label="Terminal line height" value={polish.terminalLineHeight ?? "auto"} options={[{ label: "Paseo default", value: "auto" }, { label: "1.1×", value: "1.1" }, { label: "1.25×", value: "1.25" }, { label: "1.4×", value: "1.4" }]} onChange={(value) => set("terminalLineHeight", value === "auto" ? undefined : value)} />
          <SelectField label="Terminal font" value={polish.terminalFont ?? "auto"} options={[{ label: "Paseo default", value: "auto" }, { label: "System monospace", value: "system" }, { label: "JetBrains Maple Mono", value: "maple" }]} onChange={(value) => set("terminalFont", value === "auto" ? undefined : value)} />
          <SelectField label="Terminal text weight" value={polish.terminalWeight ?? "auto"} options={[{ label: "Paseo default", value: "auto" }, { label: "Regular", value: "400" }, { label: "Medium", value: "500" }, { label: "Semibold", value: "600" }]} onChange={(value) => set("terminalWeight", value === "auto" ? undefined : value)} />
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="Restyle Paseo (experimental)" info="Morphise appearance for Paseo's message box, cards, menus, tool groups and replies, on desktop and web. It works through Paseo's page structure, so a Paseo update can break parts of it.">
        <SettingsCard>
          <SwitchField label="Restyle Paseo's items" value={prefs.nativeStyle === "design"} onChange={(value) => set("restyle", value)} />
        </SettingsCard>
      </SettingsSection>
    </>
  );
}

const terminalPaddingError = (value: string) => !value.trim() || terminalPaddingValue.safeParse(value.trim()).success ? null : `Enter a whole number from 0 to 64, or leave blank for the ${POLISH_DEFAULTS.terminalPadding} px default.`;

function AppearanceValue({ form, label, value, errorFor, save }: { form: Form; label: string; value: string; errorFor(value: string): string | null; save(value: string | undefined): void }) {
  const [draft, setDraft] = useState(value);
  return <TextField form={form} label={label} value={value} placeholder="Auto" error={errorFor(draft)} onChange={(text) => { setDraft(text); if (!errorFor(text)) save(text.trim() || undefined); }} />;
}

// Pages tab: agents draw interactive HTML pages in the chat.
export function PagesTab(form: Form): ReactNode {
  const { prefs, set } = polishEditor(form);
  const kit = tokens(form.theme, form.compact);
  return (
    <>
      <SettingsSection title="Preview" info="A sample page as the chat draws it.">
        <SettingsCard>
          <PreviewWidth theme={form.theme} compact={form.compact}>{(compact) => <PagesPreview theme={form.theme} prefs={prefs} compact={compact} />}</PreviewWidth>
        </SettingsCard>
      </SettingsSection>
    <SettingsSection title="HTML pages" info="Agents draw an interactive page in the chat when a visual helps, or when you ask: charts, tables, diagrams, comparisons, mock-ups. A click in a page can fill your message box (it never sends), and each page can be saved to the Workbench's Bookmarks or downloaded. Pages show on desktop and web; phones show the page's name. Links Morphise opens go to Paseo's browser on the desktop app.">
      <SettingsCard>
        <SwitchField label={t("prefs.row.htmlPages")} hint={`${t("prefs.hint.htmlPages")} Morphise runs a local page server on 127.0.0.1 for them.`} value={prefs.html === "on"} onChange={(value) => set("html", value)} />
        {prefs.html === "on" ? <BrowserControl t={kit} /> : null}
      </SettingsCard>
    </SettingsSection>
    </>
  );
}

// General tab: whether a newer Morphise is available, and installing it.
export function UpdateSection({ form }: { form: Form }): ReactNode {
  const check = useRpc(checkUpdate);
  const apply = useRpc(applyUpdate);
  const [status, setStatus] = useState<UpdateStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [started, setStarted] = useState(false);
  const run = () => {
    setBusy(true);
    setError(null);
    check({})
      .then(setStatus, (reason: unknown) => setError(String(reason)))
      .finally(() => setBusy(false));
  };
  useEffect(run, []);
  const install = (target: Revision) => {
    setBusy(true);
    apply({ target })
      // The update runs on the daemon and restarts Morphise when it is done; this screen reloads then.
      .then((result) => (result.error ? (setError(result.error), setBusy(false)) : setStarted(true)), (reason: unknown) => (setError(String(reason)), setBusy(false)));
  };
  // A failed check or install shows as the row's error, not as ordinary help text.
  const failure = started ? null : error ?? (status?.state === "error" ? status.error ?? "Could not check." : null);
  const hint = started ? "Updating on this host; Morphise restarts when it is done." : status === null ? (failure ? undefined : "Checking") : status.state === "update" ? `${status.current ?? "?"} → ${status.target ?? "?"}` : status.state === "current" ? `Up to date${status.current ? ` (${status.current})` : ""}` : status.state === "local" ? "Installed from a folder: reload it instead." : undefined;
  return (
    <SettingsSection title="Updates" info="Whether a newer Morphise is available for this host, and installing it.">
      <SettingsCard>
        {status?.state === "update" && status.revision ? <SettingsAction label="Update available" hint={hint} error={failure} actionLabel={started || busy ? "Updating" : "Update"} disabled={started || busy} onPress={() => install(status.revision!)} /> : <SettingsAction label="Morphise" hint={hint} error={failure} actionLabel={busy ? "Checking" : "Check again"} disabled={busy} onPress={run} />}
        {status?.state === "update" && status.links[0] ? (
          <Pressable accessibilityRole="link" accessibilityLabel="Open the changes in this update" onPress={() => void openLink(status.links[0]).catch((reason: unknown) => setError(`Could not open the link: ${String(reason)}`))} style={{ paddingHorizontal: 16, paddingBottom: 12 }}>
            <Text style={{ fontSize: fontSize.sm, color: form.theme.colors.accent, textDecorationLine: "underline" }}>{status.links[0]}</Text>
          </Pressable>
        ) : null}
      </SettingsCard>
    </SettingsSection>
  );
}
