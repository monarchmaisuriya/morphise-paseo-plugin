import { Platform } from "react-native";
import { renderDiagram } from "../../shared/polish/diagram";
import { getIconSet } from "../../shared/polish/icons";
import { FIXED_LOOK, type Prefs } from "../../shared/polish/prefs";
import { selectedSidebarColor } from "../../shared/polish/sidebar-color";
import type { PolishPart } from "./context";
import { currentPrefs, subscribePrefs } from "./prefs";
import { currentTheme, subscribeTheme } from "./theme-registry";
import { browserAudio } from "./web/browser-audio";
import { startSmoothScroll } from "./web/smooth-scroll";
import { setCompactHandler } from "./web/context-card";
import { centerControlText } from "./web/control-font";
import { readHostAppearance } from "./web/host";
import { addIconSet, iconTwins, nativeIconSet } from "./web/icons";
import { redrawDiagrams } from "./web/mermaid";
import { setRailProviders } from "./web/model-picker";
import { stylePluginViews } from "./web/plugin-views";
import { bindPromptKeys } from "./web/prompts";
import { restyleNative } from "./web/restyle";
import { installTweaks } from "./web/tweaks";
import { installConversationControls } from "./web/conversation-controls";
import { applyStyleSheet } from "../web";
import { installQuestionAdvance } from "./web/question-advance";
import { installQuestionLayout } from "./web/question-layout";
import { QUICK, SINGLE_CHOICE, WORK_ROW_SPACING_CSS } from "./web/restyle-css";
import { setLanguage, setRichText } from "./web/rich-text";
import { paintSidebar } from "./web/sidebar";
import { watchTables } from "./web/tables";
import { installRunButtons } from "../run/web/run-buttons";
import { tagWindow } from "./web/window";
import { installSidebarNavigation } from "./web/sidebar-navigation";
import { installSidebarRail } from "./web/sidebar-rail";
import { installScreenHeader } from "./web/screen-header";
import { installTabProviderColors } from "./web/tab-provider-colors";
import { installStatusDots } from "./web/status-dots";
import { installTabStatusDots } from "./web/tab-status-dots";
import { installLinkIcons } from "./web/link-icons";
import { installFileIcons } from "./web/file-icons";
import { installLoaders } from "./web/loaders";
import { installTimelineFind } from "./web/timeline-find";
import type { WebDocument } from "./web/dom";

declare const document: WebDocument;

// Morphise's restyle of Paseo's own page (ported code, credits in NOTICE.md), wired
// as the original index.client.tsx wired it. The broad appearance changes
// (the restyle, the sidebar colour, the icon set, the control font fix) run only while `nativeStyle`
// is "design"; quick replies follow their own switch.

// Prefs that Paseo's own rows follow reach the restyle's CSS as data-cp-rt-* attributes on <html>.
// The image stack attributes are read by the image stacks part (client/polish/media).
export function rootChoices(p: Prefs): Record<string, string> {
  const design = p.nativeStyle === "design";
  // Restyle-only options write nothing at their unchanged value, so the restyle keeps 0.16's look (OPTION_VARIABLES in web/restyle-css.ts).
  const restyled = (key: keyof Prefs & keyof typeof FIXED_LOOK) => (design && p[key] !== FIXED_LOOK[key] ? String(p[key]) : "a");
  return {
    replies: p.quickReplies ? "on" : "a",
    width: restyled("replyWidth"),
    "float-radius": restyled("floatingRadius"),
    "float-gap": restyled("floatingGap"),
    "loader-color": p.loaderColor === "paseo" ? "a" : p.loaderColor,
    "loader-speed": p.loaderSpeed === "normal" ? "a" : p.loaderSpeed,
    "loader-direction": p.loaderDirection === "normal" ? "a" : p.loaderDirection,
    "loader-weight": p.loaderWeight === "regular" ? "a" : p.loaderWeight,
    "loader-custom": p.loaderCustomColor || "a",
    thumbs: restyled("thumbCorners"),
    ...p.richText,
    images: p.images,
    stacks: design ? p.imageStacks : "off",
    stackopen: p.imageStackOpen,
    steps: p.steps,
    density: p.density === "normal" ? "a" : p.density,
    // Unlike the original, no window tags while the restyle is off: they only feed its stylesheet.
    window: design && p.windowStyle !== "paseo" ? p.windowStyle : "a",
    "icon-steps": p.rowIcons.steps === "hide" ? "hide" : "a",
    "icon-tool": p.rowIcons.tool === "hide" ? "hide" : "a",
    loader: p.loader === "dots" ? "a" : p.loader,
    "loader-size": p.loaderSize === "s" ? "a" : p.loaderSize,
    icons: design && p.iconSet !== "lucide" ? p.iconSet : "a",
  };
}

// "a" removes an attribute, so `clear` leaves <html> as Paseo drew it.
function markRoot(p: Prefs, clear = false) {
  const choices = rootChoices(p);
  setRichText(clear ? Object.fromEntries(Object.keys(choices).map((key) => [key, "a"])) : choices);
  // A window style switch re-tags the window chrome.
  tagWindow([]);
}

// The icon set Paseo's own icons are drawn in: Lucide (Paseo's) unless the restyle is on.
const nativeIcons = () => (currentPrefs().nativeStyle === "design" ? currentPrefs().iconSet : "lucide");

export const registerWeb: PolishPart = ({ client }) => {
  if (Platform.OS !== "web") return () => {};

  setLanguage("en");
  // Copy and cell selection on Paseo's tables, while "Tables" (Messages) is on.
  const unwatchTables = watchTables(client);
  // Run buttons on shell code blocks (Settings, Messages, Commands); not a ported part.
  const removeRunButtons = installRunButtons(client);
  const removeSidebarNavigation = installSidebarNavigation();
  const removeSidebarRail = installSidebarRail();
  const removeScreenHeader = installScreenHeader();
  // Agent tabs in their provider colours, as the sidebar rows draw them.
  const removeTabProviderColors = installTabProviderColors(client);
  const removeStatusDots = installStatusDots();
  const removeTabStatusDots = installTabStatusDots();
  // A site logo, globe or file mark before each link in replies (Settings, Messages, Link icons).
  const removeLinkIcons = installLinkIcons(client);
  const removeFileIcons = installFileIcons(client);
  const removeLoaders = installLoaders();
  const removeTimelineFind = installTimelineFind();
  const stopTweaks = installTweaks();
  const stopConversationControls = installConversationControls();
  const unstyleTimelineRanges = applyStyleSheet('[data-testid="activities-timeline-range"]:focus:not(:focus-visible){outline:none} [data-testid="activities-timeline-range"]:focus-visible{outline:1px solid var(--colors-accent,currentColor);outline-offset:-2px}');
  const unstyleWorkRows = applyStyleSheet(WORK_ROW_SPACING_CSS);

  // The explicit sidebar colour follows the selected Morphise theme independently of message restyling.
  const unpaintSidebar = paintSidebar(
    () => {
      const theme = currentTheme();
      return selectedSidebarColor(theme, readHostAppearance().pluginThemeId);
    },
    (repaint) => {
      const unsubscribeTheme = subscribeTheme(repaint);
      const unsubscribePrefs = subscribePrefs(repaint);
      return () => {
        unsubscribeTheme();
        unsubscribePrefs();
      };
    },
  );

  const unrestyle = restyleNative(
    () => currentPrefs().nativeStyle === "design",
    {
      render: (source) => client.rpc(renderDiagram, { source }),
      on: () => currentPrefs().diagrams === "pele",
    },
    subscribePrefs,
  );
  const unstylePluginViews = stylePluginViews();
  const audio = browserAudio(client);
  let stopScroll: (() => void) | undefined;
  const syncScrollAndAudio = () => {
    const { smoothScroll, browserAudio } = currentPrefs();
    audio.setMode(browserAudio);
    if (smoothScroll) stopScroll ??= startSmoothScroll();
    else if (stopScroll) {
      stopScroll();
      stopScroll = undefined;
    }
  };
  syncScrollAndAudio();
  const stopQuestionAdvance = installQuestionAdvance(SINGLE_CHOICE);
  const stopQuestionLayout = installQuestionLayout(QUICK);
  // Lifting button text changes Paseo's own controls, so it runs only with the restyle on
  // (Morphise leaves Paseo's look alone by default).
  let uncenter: (() => void) | null = null;
  const syncCenter = () => {
    const on = currentPrefs().nativeStyle === "design";
    if (on && !uncenter) uncenter = centerControlText();
    if (!on && uncenter) {
      uncenter();
      uncenter = null;
    }
  };
  syncCenter();
  const unicons = nativeIconSet(nativeIcons);
  const unbindPromptKeys = bindPromptKeys();
  const unsetCompact = setCompactHandler((agentId) => client.paseo.agents.ref(agentId).send("/compact").then(() => undefined));

  // The model selector's provider rail lists every provider, which Paseo only renders for new chats.
  const loadProviders = () =>
    client.paseo.providers
      .snapshot()
      .then(({ entries }) =>
        setRailProviders(
          entries
            .filter((entry) => entry.enabled !== false)
            .map((entry) => ({
              id: entry.provider,
              label: entry.label ?? entry.provider,
              status: entry.status,
              iconSvg: entry.iconSvg,
              models: (entry.models ?? []).map((model) => ({
                label: model.label,
                thinking: (model.thinkingOptions ?? []).map((option) => ({ label: option.label, description: option.description, isDefault: option.id === model.defaultThinkingOptionId })),
              })),
            })),
        ),
      )
      .catch((error: unknown) => console.warn("[morphise] Provider list unavailable for the model selector", error));
  void loadProviders();
  const unsubscribeProviders = client.paseo.providers.subscribe(() => void loadProviders());

  // An icon set comes from the daemon once, the first time it is picked; until then Paseo keeps Lucide.
  const requestedIcons = new Set<string>();
  // A set that arrives after the plugin stopped would add a stylesheet nothing removes.
  let stopped = false;
  const loadIcons = () => {
    const set = nativeIcons();
    if (set === "lucide" || iconTwins(set) || requestedIcons.has(set)) return;
    requestedIcons.add(set);
    client
      .rpc(getIconSet, { set })
      .then((twins) => void (stopped || addIconSet(set, twins)))
      .catch((error: unknown) => {
        requestedIcons.delete(set);
        console.warn(`[morphise] Icon set ${set} unavailable, keeping Lucide`, error);
      });
  };

  markRoot(currentPrefs());
  loadIcons();
  let diagrams = currentPrefs().diagrams;
  const unsubscribePrefs = subscribePrefs(() => {
    syncScrollAndAudio();
    syncCenter();
    markRoot(currentPrefs());
    loadIcons();
    if (diagrams !== currentPrefs().diagrams) {
      diagrams = currentPrefs().diagrams;
      redrawDiagrams();
    }
  });

  return () => {
    stopped = true;
    stopQuestionLayout();
    unwatchTables();
    removeRunButtons();
    removeSidebarNavigation();
    removeSidebarRail();
    removeScreenHeader();
    removeTabProviderColors();
    removeStatusDots();
    removeTabStatusDots();
    removeLinkIcons();
    removeFileIcons();
    removeLoaders();
    removeTimelineFind();
    stopTweaks();
    stopConversationControls();
    unstyleTimelineRanges();
    unstyleWorkRows();
    unsubscribePrefs();
    unsubscribeProviders();
    unsetCompact();
    unbindPromptKeys();
    unicons();
    uncenter?.();
    stopScroll?.();
    audio.dispose();
    stopQuestionAdvance();
    unstylePluginViews();
    unrestyle();
    unpaintSidebar();
    markRoot(currentPrefs(), true);
  };
};
