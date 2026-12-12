import { useRpc } from "@getpaseo/plugin/client";
import { SettingsAction, SettingsCard } from "@getpaseo/plugin/client/ui";
import { SettingsSection } from "../settings-section";
import { type ReactNode, useEffect, useState } from "react";
import { Pressable, Text } from "react-native";
import type { ChatSettings } from "../../shared/chat-view";
import { ICON_KINDS, type IconKind, POLISH_DEFAULTS, type PolishSettings, polishPrefs, RICH_TEXT, type RichText, SELECTION_ACTIONS, type SelectionAction } from "../../shared/polish/prefs";
import { applyUpdate, checkUpdate, type Revision, type UpdateStatus } from "../../shared/polish/update";
import { t, type MessageKey } from "../polish/i18n";
import { BrowserControl } from "../polish/pages/browser-control";
import { PLAIN_SYNTAX, SYNTAX_THEMES } from "../polish/rows/highlight";
import { tokens } from "../ui/kit";
import { LookPreview, MessagesPreview, PagesPreview, PreviewWidth } from "./previews";
import { ChipRow, type Form, SelectField, SwitchField, TextField } from "./fields";
import { fontSize } from "../../shared/design/tokens";
import { SidebarStatusSettings } from "./sidebar-status";
import { HEADER_BUILTINS, PLUGIN_BUTTON, seenPluginHeaderButtons } from "../polish/web/screen-header";
import { ColorSetting } from "./color-field";
import { LoaderGallery } from "./previews/loader-gallery";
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
        const value = next[key];
        const empty = value === undefined || (typeof value === "object" && value !== null && !Array.isArray(value) && Object.keys(value).length === 0);
        if (empty || JSON.stringify(value) === JSON.stringify(POLISH_DEFAULTS[key])) delete next[key];
      }
      if (Object.keys(next).length) chat.polish = next;
      else delete chat.polish;
      if (Object.keys(chat).length) profile.chat = chat;
      else delete profile.chat;
    });
  const set = <Key extends keyof PolishSettings>(key: Key, value: PolishSettings[Key]) => change((next) => { next[key] = value; if (key === "merge") delete next.timelineMode; });
  return { polish, prefs, change, set };
}

// Chat tab: how the ported rows group and open.
export function PolishRowSettings({ form }: { form: Form }): ReactNode {
  const { prefs, change, set } = polishEditor(form);
  const iconTitles: Record<IconKind, string> = { steps: "Merged steps", tool: "Tool calls", thought: "Thinking" };
  const toggleIcon = (kind: IconKind) =>
    change((next) => {
      const icons = { ...(next.rowIcons ?? {}) };
      if (prefs.rowIcons[kind] === "hide") delete icons[kind];
      else icons[kind] = "hide";
      next.rowIcons = icons;
    });
  return (
    <SettingsSection title="Steps" info="Thoughts and tool calls between two replies, and how rows open.">
      <SettingsCard>
        <SwitchField label={t("prefs.row.merge")} hint={t("prefs.hint.merge")} value={prefs.merge === "on"} onChange={(value) => set("merge", value)} />
        {prefs.merge === "on" ? <SelectField label="Merge only runs of at least" hint="Shorter runs stay as separate rows." value={String(prefs.mergeMin)} options={[2, 3, 5].map((count) => ({ value: String(count), label: `${count} steps` }))} onChange={(value) => set("mergeMin", Number(value) as 2 | 3 | 5)} /> : null}
        <SwitchField label="Failed calls start open" hint="When this is off, failed calls follow the folding rules like any other row." value={prefs.failedOpen} onChange={(value) => set("failedOpen", value)} />
        <SwitchField label="Line numbers in diffs" value={prefs.diffLineNumbers} onChange={(value) => set("diffLineNumbers", value)} />
        <SwitchField label="A folded thought shows its first line" value={prefs.thoughtFirstLine} onChange={(value) => set("thoughtFirstLine", value)} />
        {/* "Each row starts with: A label" (Tool calls) hides every icon; the chips apply otherwise. */}
        {form.profile.chat?.labels === "label" ? null : <ChipRow form={form} label={t("prefs.row.rowIcons")} hint={t("prefs.hint.rowIcons")} chips={ICON_KINDS.map((kind) => ({ key: kind, label: iconTitles[kind], on: prefs.rowIcons[kind] === "show", toggle: () => toggleIcon(kind) }))} />}
      </SettingsCard>
    </SettingsSection>
  );
}

const ACTION_TITLES: Record<SelectionAction, string> = { quote: "Quote", reply: "Reply", side: "Side chat", copy: "Copy", bookmark: "Bookmark" };
const RICH_TITLES: Record<RichText, MessageKey> = { quote: "prefs.rich.quote", table: "prefs.rich.table", code: "prefs.rich.code", inline: "prefs.rich.inline", heading: "prefs.rich.heading", list: "prefs.rich.list", callout: "prefs.rich.callout", rule: "prefs.rich.rule" };
const RICH_OPTION_PREFIX: Record<RichText, string> = { quote: "prefs.richQuote", table: "prefs.richTable", code: "prefs.richCode", inline: "prefs.richInline", heading: "prefs.richHeading", list: "prefs.richList", callout: "prefs.richCallout", rule: "prefs.richRule" };

// Messages tab: the selection bar, pictures, diagrams and the look of replies.
export function MessagesTab(form: Form): ReactNode {
  const { prefs, change, set } = polishEditor(form);
  const toggleAction = (action: SelectionAction) =>
    change((next) => {
      const shown = new Set(prefs.selectionActions);
      if (shown.has(action)) shown.delete(action);
      else shown.add(action);
      const list = SELECTION_ACTIONS.filter((item) => shown.has(item));
      next.selectionActions = list.length === SELECTION_ACTIONS.length ? undefined : list;
    });
  const setRich = (kind: RichText, value: string) =>
    change((next) => {
      const rich = { ...(next.richText ?? {}) } as Record<string, string>;
      if (value === "a") delete rich[kind];
      else rich[kind] = value;
      next.richText = rich as PolishSettings["richText"];
    });
  const restyled = prefs.nativeStyle === "design";
  return (
    <>
      <SettingsSection title="Preview" info="A sample chat drawn with the choices below, before they save.">
        <SettingsCard>
          <PreviewWidth theme={form.theme} compact={form.compact}>{(compact) => <MessagesPreview theme={form.theme} prefs={prefs} chat={form.profile.chat} compact={compact} />}</PreviewWidth>
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="Selection bar" info="Select text in a chat (desktop and web) to quote it into the message box, reply to it, ask a side chat about it, copy it, or bookmark it.">
        <SettingsCard>
          <SwitchField label="Show a bar over selected text" value={prefs.selection === "on"} onChange={(value) => set("selection", value)} />
          {prefs.selection === "on" ? (
            <>
              <ChipRow form={form} label="Buttons" hint="Reply: Enter sends, Ctrl or Cmd+Enter adds to the message box. Side chat: a separate agent beside the chat." chips={SELECTION_ACTIONS.map((action) => ({ key: action, label: ACTION_TITLES[action], on: prefs.selectionActions.includes(action), toggle: () => toggleAction(action) }))} />
              <SelectField label="Buttons show" value={prefs.barButtons} options={[{ value: "both", label: "Icons and labels" }, { value: "icons", label: "Icons only" }]} onChange={(value) => set("barButtons", value)} />
              <SelectField label="Bar position" hint="It moves to the other side when there is no room." value={prefs.barPosition} options={[{ value: "above", label: "Above the selection" }, { value: "below", label: "Below the selection" }]} onChange={(value) => set("barPosition", value)} />
              {prefs.selectionActions.includes("side") ? <TextField form={form} label="Side chat model" hint="Empty: the chat's own model. Otherwise a model id on the chat's provider." placeholder="The chat's own" value={prefs.sideModel} onChange={(value) => set("sideModel", value.trim() || undefined)} error={form.profileError("chat.polish.sideModel")} /> : null}
            </>
          ) : null}
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="Pictures" info="Replies that are only images, and images side by side in a reply.">
        <SettingsCard>
          <SelectField
            label={t("prefs.row.imageOnly")}
            hint="Thumbnails are made by this host's daemon."
            value={prefs.images}
            options={[
              { value: "native", label: "As Paseo shows them" },
              { value: "small", label: `${t("prefs.option.small")} thumbnails` },
              { value: "large", label: `${t("prefs.option.large")} thumbnails` },
              { value: "xlarge", label: `${t("prefs.option.xlarge")} thumbnails` },
            ]}
            onChange={(value) => set("images", value)}
          />
          <SwitchField label={t("prefs.row.imageStacks")} hint={t("prefs.hint.imageStacks")} value={prefs.imageStacks === "on"} onChange={(value) => set("imageStacks", value)} />
          {prefs.images !== "native" || prefs.imageStacks === "on" ? <SelectField label="Thumbnail corners" value={prefs.thumbCorners} options={[{ value: "rounded", label: "Rounded" }, { value: "square", label: "Square" }]} onChange={(value) => set("thumbCorners", value)} /> : null}
          {prefs.imageStacks === "on" ? <SelectField label={t("prefs.row.spreadOn")} hint={t("prefs.hint.spreadOn")} value={prefs.imageStackOpen} options={[{ value: "hover", label: t("prefs.option.hover") }, { value: "click", label: t("prefs.option.click") }]} onChange={(value) => set("imageStackOpen", value)} /> : null}
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="Hover previews" info="Desktop and web: rest the pointer on a folded tool or thought row to read its content in a floating preview. It closes when the pointer leaves, on scroll, or with Escape.">
        <SettingsCard>
          <SwitchField label="Preview folded rows on hover" value={prefs.hoverPreviews} onChange={(value) => set("hoverPreviews", value)} />
          {prefs.hoverPreviews ? (
            <>
              <SelectField label="Delay" value={String(prefs.hoverDelay)} options={[0, 0.3, 0.5, 1, 1.5, 2, 3, 5, 10].map((seconds) => ({ value: String(seconds), label: seconds === 0 ? "None" : `${seconds} s` }))} onChange={(value) => set("hoverDelay", Number(value))} />
              <SwitchField label="Wrap long lines" hint="Long lines wrap. When this is off, they scroll sideways." value={prefs.previewWrap} onChange={(value) => set("previewWrap", value)} />
              <SwitchField label="Line numbers" value={prefs.previewLineNumbers} onChange={(value) => set("previewLineNumbers", value)} />
              <SwitchField label="Shade every other line" value={prefs.previewStripes} onChange={(value) => set("previewStripes", value)} />
            </>
          ) : null}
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
          {prefs.linkIcons === "on" ? <SelectField label="Icon style" hint="Matching text draws every mark as a one-colour outline or logo in the link's colour, and fetches no site icons." value={prefs.linkIconStyle} options={[{ value: "site", label: "Site icons" }, { value: "text", label: "Matching text" }]} onChange={(value) => set("linkIconStyle", value === "text" ? "text" : undefined)} /> : null}
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="Commands" info="Desktop and web: run a shell command from a reply, as you, in that chat's folder, with live output in the chat. /run followed by a command works everywhere, phones included, in a chat that has replied at least once. The runner is ported from Shell Yeah by Steve Castaneda (MIT).">
        <SettingsCard>
          <SwitchField label="Run buttons on shell code blocks" hint="A Run button beside Copy code on bash, sh and zsh blocks; the output opens under the block. Commands that need administrator rights, delete files, discard changes, force-push or run a script from the internet ask first." value={prefs.runButtons} onChange={(value) => set("runButtons", value)} />
          {prefs.runButtons ? (
            <>
              <SelectField label="Shell for code blocks" hint="The block's language runs a bash block in bash and a zsh block in zsh, whatever your login shell is; other blocks and /run use your login shell. Windows always uses PowerShell." value={prefs.runShell} options={[{ value: "block", label: "The block's language" }, { value: "login", label: "My login shell" }]} onChange={(value) => set("runShell", value)} />
              <SelectField label="Where Run shows output" hint="Under the code block, as in Claude Desktop, or only in the run's card at the end of the chat. Phones always use the card." value={prefs.runOutput} options={[{ value: "block", label: "Under the code block" }, { value: "card", label: "In the chat card" }]} onChange={(value) => set("runOutput", value)} />
              {prefs.runOutput === "block" ? (
                <>
                  <SelectField label="Output lines under the block" hint="More lines scroll inside the panel." value={String(prefs.runLines)} options={[10, 15, 25, 40].map((lines) => ({ value: String(lines), label: `${lines} lines` }))} onChange={(value) => set("runLines", Number(value) as 10 | 15 | 25 | 40)} />
                  <SelectField label="Panel buttons" hint="Icons name themselves when you rest the pointer on them." value={prefs.runPanelButtons} options={[{ value: "icons", label: "Icons" }, { value: "both", label: "Icons and labels" }]} onChange={(value) => set("runPanelButtons", value)} />
                  <SelectField label="Card in the chat while the output is under the block" hint="Hidden in this window only; phones and other windows still show the card. Closing the panel brings the card back." value={prefs.runCard} options={[{ value: "line", label: "One line" }, { value: "hidden", label: "Hidden" }]} onChange={(value) => set("runCard", value)} />
                </>
              ) : null}
            </>
          ) : null}
          <SwitchField label="Send output to the agent when a run finishes" hint="Off by default. When a command from a Run button, /run or Rerun exits or can't start, its output goes to the chat's agent as Send would send it: long output as a summary with the full log saved. Runs you stop are not sent, and nothing is sent while the agent is waiting for your approval." value={prefs.runAutoSend} onChange={(value) => set("runAutoSend", value)} />
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="Diagrams" info="Mermaid diagrams in replies, in your theme's colours while Paseo's items are restyled (Look tab).">
        <SettingsCard>
          <SelectField label={t("prefs.row.renderer")} hint={t("prefs.hint.renderer")} value={prefs.diagrams} options={[{ value: "mermaid", label: "Paseo's mermaid" }, { value: "pele", label: "Pele, on this host's daemon" }]} onChange={(value) => set("diagrams", value)} />
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="Rich text" info={restyled ? "How replies draw quotes, tables, code and the rest." : "Applies while Paseo's items are restyled (Look tab, Restyle Paseo)."}>
        <SettingsCard>
          {RICH_TEXT.map((kind) => (
            <SelectField
              key={kind}
              label={t(RICH_TITLES[kind])}
              value={prefs.richText[kind]}
              options={(kind === "table" ? ["a", "b", "c", "d"] : ["a", "b", "c"]).map((value) => ({ value, label: t(`${RICH_OPTION_PREFIX[kind]}.${value}` as MessageKey) }))}
              onChange={(value) => setRich(kind, value)}
            />
          ))}
        </SettingsCard>
      </SettingsSection>
    </>
  );
}

// Look tab: Paseo's own items restyled (web and desktop, experimental).
export function PolishLookSettings({ form }: { form: Form }): ReactNode {
  const { prefs, set, change } = polishEditor(form);
  const restyled = prefs.nativeStyle === "design";
  return (
    <>
      <SettingsSection title="Look preview" info="A sample window in your theme, window style, loader, icons and code colours, before they save.">
        <SettingsCard>
          <PreviewWidth theme={form.theme} compact={form.compact}>{(compact) => <LookPreview theme={form.theme} prefs={prefs} profileTheme={form.profile.theme} compact={compact} />}</PreviewWidth>
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="Loaders and working animation" info="Choose a chat working indicator independently of Restyle Paseo. The gallery uses your current draft; choose White for a white center-dot ring or any other style. Desktop and web.">
        <SettingsCard>
          <LoaderGallery theme={form.theme} prefs={prefs} onChoose={(loader) => set("loader", loader)} />
          <SelectField label="Loader colour" value={prefs.loaderColor} options={[{ value: "paseo", label: "As Paseo draws it" }, { value: "accent", label: "Accent" }, { value: "text", label: "Text" }, { value: "muted", label: "Muted" }, { value: "white", label: "White (dark backgrounds)" }]} onChange={(value) => set("loaderColor", value)} />
          <SelectField label={t("prefs.row.size")} value={prefs.loaderSize} options={[{ value: "s", label: "Small (14)" }, { value: "m", label: "Medium (16)" }, { value: "l", label: "Large (18)" }]} onChange={(value) => set("loaderSize", value)} />
          <SelectField label="Animation speed" value={prefs.loaderSpeed} options={[{ value: "slow", label: "Slow" }, { value: "normal", label: "Normal" }, { value: "fast", label: "Fast" }]} onChange={(value) => set("loaderSpeed", value)} />
          <SelectField label="Animation direction" value={prefs.loaderDirection} options={[{ value: "normal", label: "Forward" }, { value: "reverse", label: "Reverse" }]} onChange={(value) => set("loaderDirection", value)} />
          <SelectField label="Ring stroke" hint="Applies to Ring, Dual ring and Pulse." value={prefs.loaderWeight} options={[{ value: "thin", label: "Thin" }, { value: "regular", label: "Regular" }, { value: "bold", label: "Bold" }]} onChange={(value) => set("loaderWeight", value)} />
          <ColorSetting form={form} label="Custom loader colour" hint="Overrides the colour choice above; clear to restore it." value={prefs.loaderCustomColor} onChange={(value) => set("loaderCustomColor", value.trim() || undefined)} error={form.profileError("chat.polish.loaderCustomColor")} resetLabel="Use selected colour" />
          <SettingsAction label="Recommended working indicator" actionLabel="Reset loader" onPress={() => change((next) => { delete next.loader; delete next.loaderSize; delete next.loaderColor; delete next.loaderSpeed; delete next.loaderDirection; delete next.loaderWeight; delete next.loaderCustomColor; })} />
        </SettingsCard>
      </SettingsSection>
      <SidebarStatusSettings form={form} value={prefs.sidebarStatus} onChange={(value) => set("sidebarStatus", value)} layoutValue={prefs.sidebarIndicatorLayout} onLayoutChange={(value) => set("sidebarIndicatorLayout", value)} />
      <SettingsSection title="Sidebar navigation" info="Desktop and web only. Applies to navigation above the Search toolbar, including built-in and plugin buttons.">
        <SettingsCard>
          <SwitchField label="App rail" value={prefs.sidebarRail} onChange={(value) => set("sidebarRail", value ? true : undefined)} hint="Show the sidebar's navigation as an icon column on the left, so the workspace list uses the full height. Settings > Sidebar picks and orders its items: Header items at the top (including Search, which leaves the top row), Footer items at the bottom (including Add project, Hosts, Schedules, Help and Settings). Docked desktop sidebars only; phones and overlays keep Paseo's layout." />
          {prefs.sidebarRail ? <>
            <SelectField label="App rail width" value={String(prefs.sidebarRailWidth)} options={[44, 52, 60, 68].map((width) => ({ value: String(width), label: `${width} px${width === 52 ? " (default)" : ""}` }))} onChange={(value) => set("sidebarRailWidth", value === "52" ? undefined : Number(value) as 44 | 60 | 68)} hint="The icon column's width. Filled buttons and Filled container reserve at least 52 px for consistent side padding." />
            <SelectField label="App rail style" value={prefs.sidebarRailStyle} options={[{ value: "line", label: "Divider line" }, { value: "container", label: "Filled container" }]} onChange={(value) => set("sidebarRailStyle", value === "line" ? undefined : "container")} hint="Divider line separates the rail from the list with a 1px rule. Filled container draws the rail as a rounded, filled panel like the workspace filter button." />
            <SelectField label="App rail icon size" value={String(prefs.sidebarRailIconSize)} options={[14, 16, 18, 20, 22].map((px) => ({ value: String(px), label: `${px} px${px === 18 ? " (default)" : ""}` }))} onChange={(value) => set("sidebarRailIconSize", value === "18" ? undefined : Number(value) as 14 | 16 | 20 | 22)} />
            <SelectField label="App rail icon weight" value={String(prefs.sidebarRailIconWeight)} options={[{ value: "1.5", label: "Light (Paseo's)" }, { value: "2", label: "Regular" }, { value: "2.25", label: "Bold (default)" }, { value: "2.5", label: "Heavy" }]} onChange={(value) => set("sidebarRailIconWeight", value === "2.25" ? undefined : Number(value) as 1.5 | 2 | 2.5)} hint="The stroke width of the rail's icons." />
            {prefs.sidebarRailStyle !== "container" ? <SelectField label="App rail buttons" value={prefs.sidebarRailFill} options={[{ value: "empty", label: "Empty" }, { value: "bordered", label: "Bordered" }, { value: "filled", label: "Filled" }]} onChange={(value) => set("sidebarRailFill", value === "empty" ? undefined : value as "bordered" | "filled")} hint="Bordered and Filled share borders and spacing, without the divider. Bordered has no resting background. Container mode always uses unfilled buttons." /> : null}
          </> : null}
          <SwitchField label="Outline navigation and remove divider" value={prefs.sidebarNavigation} onChange={(value) => set("sidebarNavigation", value ? undefined : false)} hint="Rounded button borders and no line below Schedules. Turn off to restore Paseo's original navigation styling, including the divider." />
          {prefs.sidebarNavigation ? <>
            {prefs.sidebarRail ? null : <SelectField label="Navigation layout" value={prefs.sidebarNavigationLayout} options={[{ value: "stacked", label: "Stacked" }, { value: "split", label: "Split rows" }, { value: "tiles", label: "Tiles" }]} onChange={(value) => set("sidebarNavigationLayout", value === "stacked" ? undefined : value as "split" | "tiles")} hint="Uses visible entry order. Split pairs the first two; Tiles keeps the first and last full width. Ignored while the app rail shows." />}
            {prefs.sidebarNavigationLayout === "tiles" ? <SelectField label="Tile height" value={String(prefs.sidebarNavigationTileHeight)} options={[38, 42, 48, 56, 64, 72].map((height) => ({ value: String(height), label: `${height} px${height === 48 ? " (default)" : ""}` }))} onChange={(value) => set("sidebarNavigationTileHeight", value === "48" ? undefined : Number(value) as 38 | 42 | 56 | 64 | 72)} hint="Minimum tile height. Long labels can grow to fit; full-width rows stay unchanged." /> : null}
            <SelectField label="Icon and text alignment" value={prefs.sidebarNavigationAlignment} options={[{ value: "left", label: "Left" }, { value: "center", label: "Center" }, { value: "right", label: "Right" }]} onChange={(value) => set("sidebarNavigationAlignment", value === "left" ? undefined : value as "center" | "right")} hint="Move the icon and label together. Counts and actions stay fixed." />
            <SelectField label="Button appearance" value={prefs.sidebarNavigationFill} options={[{ value: "empty", label: "Empty" }, { value: "filled", label: "Filled" }]} onChange={(value) => set("sidebarNavigationFill", value === "empty" ? undefined : "filled")} hint="Hover, focus and selection adapt automatically to the button appearance." />
          </> : null}
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="Workspace toolbar" info="The status dropdown and the action buttons beside it in Morphise's sidebar.">
        <SettingsCard><SelectField label="Workspace toolbar appearance" value={prefs.sidebarToolbarFill} options={[{ value: "empty", label: "Empty" }, { value: "filled", label: "Filled" }]} onChange={(value) => set("sidebarToolbarFill", value === "empty" ? undefined : "filled")} hint="One appearance for the dropdown and all toolbar buttons. Independent of upper navigation styling." /></SettingsCard>
      </SettingsSection>
      <SettingsSection title="Screen header" info="Desktop and web only. The bar at the top of a workspace, Settings and plugin screens.">
        <SettingsCard>
          <SwitchField label="Header divider" value={prefs.headerDivider} onChange={(value) => set("headerDivider", value ? undefined : false)} hint="The line under the header. Turn off for a seamless header." />
          <SwitchField label="Header buttons" value={prefs.headerButtons} onChange={(value) => set("headerButtons", value ? undefined : false)} hint="All buttons on the header's right. Off hides them; their shortcuts and menus still work." />
          {prefs.headerButtons ? (
            <ChipRow
              form={form}
              label="Show in the header"
              hint="Turn off single buttons. Plugin buttons are listed once a workspace has shown them in this window."
              chips={[...HEADER_BUILTINS.map((button) => ({ key: button.id, label: button.label })), ...[...new Set([...seenPluginHeaderButtons(), ...prefs.headerHidden.filter((id) => id.startsWith(PLUGIN_BUTTON)).map((id) => id.slice(PLUGIN_BUTTON.length))])].sort().map((title) => ({ key: PLUGIN_BUTTON + title, label: title }))].map((chip) => ({
                ...chip,
                on: !prefs.headerHidden.includes(chip.key),
                toggle: () => {
                  const next = prefs.headerHidden.includes(chip.key) ? prefs.headerHidden.filter((id) => id !== chip.key) : [...prefs.headerHidden, chip.key];
                  set("headerHidden", next.length ? next : undefined);
                },
              }))}
            />
          ) : null}
          {prefs.headerButtons ? <SelectField label="Space above the buttons" value={String(prefs.headerButtonsTop)} options={[0, 2, 4, 6].map((px) => ({ value: String(px), label: px === 0 ? "None" : `${px} px${px === 2 ? " (default)" : ""}` }))} onChange={(value) => set("headerButtonsTop", value === "2" ? undefined : Number(value) as 0 | 4 | 6)} hint="Moves the header's buttons down a little, away from the window's top edge." /> : null}
        </SettingsCard>
      </SettingsSection>
      <SettingsSection title="Restyle Paseo (experimental)" info="Morphise appearance for Paseo's message box, cards, menus, tool groups and replies, on desktop and web. It works through Paseo's page structure, so a Paseo update can break parts of it.">
        <SettingsCard>
          <SwitchField label="Restyle Paseo's items" value={restyled} onChange={(value) => set("restyle", value)} />
          {restyled ? (
            <>
              <SelectField label="Window" value={prefs.windowStyle} options={[{ value: "paseo", label: "As Paseo draws it" }, { value: "flat", label: t("nav.restyle.window.flat") }, { value: "floating", label: t("nav.restyle.window.floating") }]} onChange={(value) => set("window", value)} />
              {prefs.windowStyle === "floating" ? (
                <>
                  <SelectField label="Corner radius" value={String(prefs.floatingRadius)} options={[8, 10, 16].map((radius) => ({ value: String(radius), label: `${radius} px` }))} onChange={(value) => set("floatingRadius", Number(value) as 8 | 10 | 16)} />
                  <SelectField label="Gap around the chat" value={String(prefs.floatingGap)} options={[4, 8, 12].map((gap) => ({ value: String(gap), label: `${gap} px` }))} onChange={(value) => set("floatingGap", Number(value) as 4 | 8 | 12)} />
                </>
              ) : null}
              <SelectField label="Reply width" hint="How wide the chat column is. Any choice but Paseo's overrides Paseo's own content width (Settings, Appearance)." value={prefs.replyWidth} options={[{ value: "paseo", label: "As Paseo draws it" }, { value: "narrow", label: "Narrow" }, { value: "wide", label: "Wide" }, { value: "full", label: "Full width" }]} onChange={(value) => set("replyWidth", value)} />
              <SelectField
                label={t("prefs.row.iconSet")}
                hint={`${t("prefs.hint.iconSet")} The first pick downloads the set from npm on this host's daemon.`}
                value={prefs.iconSet}
                options={[{ value: "lucide", label: "Lucide (Paseo's own)" }, { value: "untitled", label: "Untitled UI" }, { value: "hugeicons", label: "Hugeicons" }]}
                onChange={(value) => set("iconSet", value)}
              />
            </>
          ) : null}
          <SelectField label="Code colours" hint="Commands, diffs and JSON in Morphise's chat rows." value={prefs.syntax} options={[...SYNTAX_THEMES.map((theme) => ({ value: theme.id, label: theme.name })), { value: PLAIN_SYNTAX, label: "Plain" }]} onChange={(value) => set("syntax", value)} />
        </SettingsCard>
      </SettingsSection>
    </>
  );
}

// Pages tab: agents draw interactive HTML pages in the chat (experimental, off by default).
export function PagesTab(form: Form): ReactNode {
  const { prefs, set } = polishEditor(form);
  const kit = tokens(form.theme, form.compact);
  return (
    <>
      <SettingsSection title="Preview" info="A sample page as the chat draws it, at the height below.">
        <SettingsCard>
          <PreviewWidth theme={form.theme} compact={form.compact}>{(compact) => <PagesPreview theme={form.theme} prefs={prefs} compact={compact} />}</PreviewWidth>
        </SettingsCard>
      </SettingsSection>
    <SettingsSection title="HTML pages" info="Agents draw an interactive page in the chat when a visual helps, or when you ask: charts, tables, diagrams, comparisons, mock-ups. A click in a page can fill your message box (it never sends), and each page can be saved to the Workbench's Bookmarks or downloaded. Pages show on desktop and web; phones show the page's name.">
      <SettingsCard>
        <SwitchField label={t("prefs.row.htmlPages")} hint={`${t("prefs.hint.htmlPages")} Morphise runs a local page server on 127.0.0.1 for them.`} value={prefs.html === "on"} onChange={(value) => set("html", value)} />
        <SelectField label="Page height" hint="Taller pages scroll inside their frame." value={String(prefs.pageHeight)} options={[{ value: "0", label: "No limit" }, { value: "800", label: "Up to 800 px" }, { value: "500", label: "Up to 500 px" }]} onChange={(value) => set("pageHeight", Number(value) as 500 | 800 | 0)} />
        {prefs.html === "on" ? <BrowserControl t={kit} /> : null}
      </SettingsCard>
    </SettingsSection>
    <SettingsSection title="Links" info="Where links Morphise opens go: pages from chats, page links, pull requests, CI runs, dev servers, task links and command output. Paseo browser opens them as a tab in the workspace, on Paseo's desktop app. On the web and on phones, and for links that are not web pages, they open in your system browser. Links in Paseo's own chat messages follow Paseo; right-click one for Open in Paseo.">
      <SettingsCard>
        <SelectField label="Open links in" value={prefs.linkTarget} options={[{ value: "paseo", label: "Paseo browser" }, { value: "system", label: "System browser" }]} onChange={(value) => set("linkTarget", value === "system" ? "system" : undefined)} />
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
