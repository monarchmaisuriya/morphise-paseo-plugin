// Ported from Clawd Glass (CtriXin/paseo-clawd-glass v1.1.0, MIT, see NOTICE.md): client/web.ts; changed only by the palette import path and the DOM declarations below
import { Platform } from "react-native";
import { clawdDarkPalette, clawdLightPalette } from "../../shared/polish/clawd-glass-palette";
import { parseThinkingMarkdown, type ThinkingInline } from "./thinking-markdown";

// Morphise compiles without lib.dom (see client/polish/web/dom.ts), so the DOM names this ported file uses are declared loosely.
/* eslint-disable @typescript-eslint/no-explicit-any */
interface LooseElement { [key: string]: any; firstElementChild: LooseElement | null; querySelector<T = LooseElement>(selector: string): T | null; querySelectorAll<T = LooseElement>(selector: string): T[] }
type HTMLElement = LooseElement;
type MutationRecord = any;
declare const document: LooseElement;
declare const MutationObserver: any;
declare const Element: abstract new () => LooseElement;
declare function getComputedStyle(element: any): any;

interface ModeTokens {
  isDark: boolean;
  sidebarKey: string;
  bg: string;
  sidebar: string;
  sidebarHover: string;
  sidebarSelected: string;
  controlBg: string;
  controlBorder: string;
  border: string;
  hairline: string;
  fg: string;
  muted: string;
  placeholder: string;
  link: string;
  orange: string;
  orangeHover: string;
  orangeActive: string;
  orangeRing: string;
  disabledBg: string;
  disabledIcon: string;
  headerGlass: string;
  composerGlass: string;
  composerFadeBottom: string;
  composerBorder: string;
  composerSpecular: string;
  composerFocus: string;
  composerShadow: string;
  bubbleGlass: string;
  bubbleBorder: string;
  codeInlineBg: string;
  codeBlockBg: string;
  codeBlockBorder: string;
  tableHeaderBg: string;
  popoverBg: string;
  popoverGlass: string;
  popoverSpecular: string;
  popoverShadow: string;
  tabHover: string;
  outlineTick: string;
  contextTrack: string;
  thinkingRail: string;
  thinkingHeading: string;
  scrollThumb: string;
  scrollThumbHover: string;
}

const lightTokens: ModeTokens = {
  isDark: false,
  sidebarKey: clawdLightPalette.sidebar,
  bg: clawdLightPalette.background,
  sidebar: clawdLightPalette.sidebar,
  sidebarHover: clawdLightPalette.sidebarHover,
  sidebarSelected: clawdLightPalette.sidebarSelected,
  controlBg: "rgba(255, 255, 255, 0.86)",
  controlBorder: "#e5e3da",
  border: clawdLightPalette.border,
  hairline: "rgba(127, 127, 127, 0.12)",
  fg: clawdLightPalette.foreground,
  muted: "#6b6a64",
  placeholder: "#9c9a92",
  link: "#b5573a",
  orange: "#d97757",
  orangeHover: "#c96442",
  orangeActive: "#b5573a",
  orangeRing: "rgba(217, 119, 87, 0.16)",
  disabledBg: "#e6e4dc",
  disabledIcon: "#9c9a92",
  headerGlass: "rgba(250, 249, 245, 0.66)",
  composerGlass: "linear-gradient(180deg, rgba(255, 255, 255, 0.62) 0%, rgba(250, 249, 245, 0.50) 100%)",
  composerFadeBottom: "rgba(250, 249, 245, 0.58)",
  composerBorder: "rgba(255, 255, 255, 0.72)",
  composerSpecular: "inset 0 1px 0 rgba(255, 255, 255, 0.90), inset 0 -1px 0 rgba(20, 20, 19, 0.04), 0 0 0 1px rgba(127, 127, 127, 0.16)",
  composerFocus: "rgba(217, 119, 87, 0.62)",
  composerShadow: "0 10px 30px rgba(20, 20, 19, 0.09), 0 2px 6px rgba(20, 20, 19, 0.05)",
  bubbleGlass: "linear-gradient(180deg, rgba(244, 242, 235, 0.78) 0%, rgba(238, 236, 228, 0.68) 100%)",
  bubbleBorder: "rgba(255, 255, 255, 0.65)",
  codeInlineBg: "rgba(127, 127, 127, 0.13)",
  codeBlockBg: "#f5f4ed",
  codeBlockBorder: "#e8e6dc",
  tableHeaderBg: "rgba(127, 127, 127, 0.06)",
  popoverBg: "rgba(255, 255, 255, 0.74)",
  popoverGlass: "rgba(255, 255, 255, 0.72)",
  popoverSpecular: "inset 0 1px 0 rgba(255, 255, 255, 0.88)",
  popoverShadow: "0 12px 34px rgba(20, 20, 19, 0.13), 0 2px 6px rgba(20, 20, 19, 0.06)",
  tabHover: "#f0eee6",
  outlineTick: "#d7d4ca",
  contextTrack: "#e5e3da",
  thinkingRail: "rgba(127, 127, 127, 0.24)",
  thinkingHeading: "#3d3d3a",
  scrollThumb: "rgba(115, 114, 108, 0.24)",
  scrollThumbHover: "rgba(115, 114, 108, 0.42)",
};

const darkTokens: ModeTokens = {
  isDark: true,
  sidebarKey: clawdDarkPalette.sidebar,
  bg: clawdDarkPalette.background,
  sidebar: clawdDarkPalette.sidebar,
  sidebarHover: clawdDarkPalette.sidebarHover,
  sidebarSelected: clawdDarkPalette.sidebarSelected,
  controlBg: "rgba(42, 42, 42, 0.82)",
  controlBorder: "#343434",
  border: clawdDarkPalette.border,
  hairline: "rgba(255, 255, 255, 0.08)",
  fg: clawdDarkPalette.foreground,
  muted: "#a3a3a3",
  placeholder: "#7e7f80",
  link: "#e8937a",
  orange: "#d97757",
  orangeHover: "#c96442",
  orangeActive: "#b5573a",
  orangeRing: "rgba(217, 119, 87, 0.22)",
  disabledBg: "#343434",
  disabledIcon: "#7c7c7c",
  headerGlass: "rgba(25, 25, 25, 0.62)",
  composerGlass: "linear-gradient(180deg, rgba(48, 47, 46, 0.62) 0%, rgba(34, 33, 32, 0.52) 100%)",
  composerFadeBottom: "rgba(25, 25, 25, 0.56)",
  composerBorder: "rgba(255, 255, 255, 0.14)",
  composerSpecular: "inset 0 1px 0 rgba(255, 255, 255, 0.16), inset 0 -1px 0 rgba(0, 0, 0, 0.25)",
  composerFocus: "rgba(217, 119, 87, 0.66)",
  composerShadow: "0 12px 36px rgba(0, 0, 0, 0.44), 0 2px 6px rgba(0, 0, 0, 0.28)",
  bubbleGlass: "linear-gradient(180deg, rgba(46, 45, 44, 0.74) 0%, rgba(36, 35, 34, 0.66) 100%)",
  bubbleBorder: "rgba(255, 255, 255, 0.09)",
  codeInlineBg: "rgba(255, 255, 255, 0.10)",
  codeBlockBg: "#1f1f1f",
  codeBlockBorder: "rgba(255, 255, 255, 0.09)",
  tableHeaderBg: "rgba(255, 255, 255, 0.04)",
  popoverBg: "rgba(38, 37, 36, 0.74)",
  popoverGlass: "rgba(38, 37, 36, 0.72)",
  popoverSpecular: "inset 0 1px 0 rgba(255, 255, 255, 0.14)",
  popoverShadow: "0 14px 38px rgba(0, 0, 0, 0.50), 0 2px 6px rgba(0, 0, 0, 0.30)",
  tabHover: "#262626",
  outlineTick: "#454442",
  contextTrack: "#343434",
  thinkingRail: "rgba(255, 255, 255, 0.14)",
  thinkingHeading: "#d4d4d6",
  scrollThumb: "rgba(255, 255, 255, 0.18)",
  scrollThumbHover: "rgba(255, 255, 255, 0.34)",
};

const header = '[data-testid="composer-dock-header"]';
const title = '[data-testid="workspace-header-title"]';
const subtitle = '[data-testid="workspace-header-subtitle"]';
const headerRow = `${header} > div > div:has(${title})`;
const headerPrimary = ':is([data-testid="changes-primary-cta"], [data-testid="workspace-open-in-editor-primary"])';
const headerCaret = ':is([data-testid="changes-primary-cta-caret"], [data-testid="workspace-open-in-editor-caret"])';
const headerSplit = `${headerRow} div:has(> ${headerPrimary})`;
const headerSplitBtns = `${headerSplit} > :is(${headerPrimary}, ${headerCaret})`;

const tabs = '[data-testid="workspace-tabs-row"]';
const tabSelector = '[data-testid^="workspace-tab-"][aria-selected]';
const explorer = '[data-testid="workspace-explorer-sidebar"]';
const explorerDock = `[id^="file-explorer-gesture-host-"]:has(${explorer})`;
const openExplorerDock = `${explorerDock}:has([data-testid="workspace-explorer-sidebar-resize-handle"])`;
const diffCanvas = '[data-testid="git-diff-canvas-root"]';
const explorerDiffSurface = `${explorer} div:has(> ${diffCanvas})`;
const workspaceTabs = `${tabs}:not(${explorer} *)`;
const workspaceTab = `${workspaceTabs} ${tabSelector}`;
const tabCloseScrim = `${workspaceTabs} linearGradient[id^="trailing-action-scrim-"] stop`;

const sidebarNav = '[data-testid="sidebar-nav-scroll"]';
const sidebarFooter = '[data-testid="sidebar-footer"]';
const newWorkspaceBtn = '[data-testid="sidebar-global-new-workspace"]';
const newWorkspaceRow = `div:has(> ${newWorkspaceBtn})`;
const sidebarActions = `${sidebarNav} :is([data-testid="sidebar-sessions"], [data-testid="sidebar-search"], [data-testid="sidebar-schedules"])`;
const sidebarWorkspaceLists = ':is([data-testid="sidebar-project-workspace-list-scroll"], [data-testid="sidebar-status-list-scroll"], [data-testid="sidebar-pinned-list"])';

const chatScroll = '[data-testid="agent-chat-scroll"]';
const chatOutline = '[data-testid="chat-outline-rail"]';
const chatOutlineTick = `${chatOutline} [data-testid^="chat-outline-tick-"]`;
const chatOutlinePreview = `${chatOutline} [data-testid="chat-outline-preview"]`;
const assistantProse = `${chatScroll} [data-testid="assistant-message"] .enrm-text`;
const userMessage = '[data-testid="user-message"]';
const userBubble = `${userMessage} > div:first-child > div:not([role="button"], [data-testid="user-message-trailing-row"])`;
const userText = `${userMessage} [data-message-text="true"]`;

const composerRoot = '[data-testid="message-input-root"]';
const composer = `${composerRoot}:not(:has([data-testid="composer-fullscreen"]))`;
const chatDockSurface = `div:has(> div ${chatScroll}):has(> div ${composer})`;
const chatDockContent = `${chatDockSurface} > div:has(${chatScroll})`;
const chatDockComposer = `${chatDockSurface} > div:has(${composer})`;
const composerInput = 'textarea[data-composer-input]';
const composerEditor = `:is(${composerInput}, [data-testid="composer-readonly-content"])`;
const composerCard = `${composer} > div > div > div:has(${composerEditor})`;
const composerPills = `${composerRoot} :is([data-testid="composer-file-attachment-pill"], [data-testid="composer-image-attachment-pill"], [data-testid="composer-workspace-file-attachment-pill"], [data-testid="composer-plugin-resource-attachment-pill"], [data-testid="composer-diff-stat-pill"])`;
const contextMeter = `${composerRoot} [data-testid="context-window-meter"]`;
const composerSendButtons = `${composer} :is(button, [role="button"]):is(
  [aria-label="Send message"], [aria-label="Queue message"],
  [aria-label="Send and steer"], [aria-label="Send and interrupt"],
  [aria-label="发送消息"], [aria-label="消息排队"],
  [aria-label="发送并引导"], [aria-label="发送并中断"],
  [aria-label="Stop agent"], [aria-label="停止 Agent"]
)`;
const composerStopButtons = `${composer} :is(button, [role="button"]):is(
  [aria-label="Stop agent"], [aria-label="停止 Agent"]
)`;

const twoPaneModelPicker = '[data-testid="combobox-desktop-container"][role="dialog"]:has([data-testid="model-picker"])';
const floatingMenu = '[data-menu-surface="true"]';
const wideQuery = "(min-width: 768px)";

function buildModeStyles(t: ModeTokens): string {
  return `
    @container style(--colors-surface-sidebar: ${t.sidebarKey}) {
      /* =====================================================================
         1. Unified Design Tokens & Motion System
         Matches Paseo's smooth workspace feel across every control.
         ===================================================================== */
      body, #root {
        --cg-ease: cubic-bezier(0.22, 1, 0.36, 1);
        --cg-dur-fast: 170ms;
        --cg-dur-ui: 220ms;
        --cg-dur-panel: 260ms;
        font-family: ui-sans-serif, -apple-system, BlinkMacSystemFont, "Segoe UI", "PingFang SC", system-ui, sans-serif;
        -webkit-font-smoothing: antialiased;
        text-rendering: optimizeLegibility;
      }

      svg.lucide {
        stroke-width: 1.6;
      }

      :is(${sidebarNav}, ${sidebarFooter}, ${sidebarWorkspaceLists}) svg.lucide {
        stroke-width: 1.5;
      }

      /* =====================================================================
         2. Sidebar: Concentric Terracotta CTA + Smooth ⌘N Reveal + Unified Rows
         ===================================================================== */
      ${newWorkspaceRow} {
        box-sizing: border-box !important;
        margin-block: 3px 5px !important;
        padding: 3px !important;
        gap: 0 !important;
        align-items: center !important;
        border-radius: 11px !important;
        border: 1px solid transparent !important;
        background-color: transparent !important;
        transition:
          background-color var(--cg-dur-ui) var(--cg-ease),
          border-color var(--cg-dur-ui) var(--cg-ease),
          gap var(--cg-dur-ui) var(--cg-ease);
      }

      ${newWorkspaceRow}:hover {
        gap: 4px !important;
        background-color: ${t.sidebarHover} !important;
        border-color: ${t.border} !important;
      }

      ${newWorkspaceBtn} {
        min-height: 34px !important;
        margin: 0 !important;
        padding-inline: 11px !important;
        border-radius: 8px !important;
        background-color: ${t.orange} !important;
        color: #ffffff !important;
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.16) !important;
        transition:
          background-color var(--cg-dur-ui) var(--cg-ease),
          box-shadow var(--cg-dur-ui) var(--cg-ease),
          transform var(--cg-dur-fast) var(--cg-ease);
      }

      ${newWorkspaceRow}:hover ${newWorkspaceBtn} {
        background-color: ${t.orangeHover} !important;
        box-shadow: 0 2px 6px rgba(201, 100, 66, 0.26) !important;
      }

      ${newWorkspaceRow}:active ${newWorkspaceBtn} {
        background-color: ${t.orangeActive} !important;
        box-shadow: none !important;
        transform: scale(0.99);
      }

      ${newWorkspaceBtn} [dir],
      ${newWorkspaceBtn} span {
        color: #ffffff !important;
        font-weight: 500 !important;
      }

      ${newWorkspaceBtn} svg,
      ${newWorkspaceBtn} svg * {
        color: #ffffff !important;
        stroke: #ffffff !important;
      }

      /* Trailing ⌘N shortcut: remove nested pill chrome and smoothly glide/expand on mount */
      ${newWorkspaceRow} > :not(${newWorkspaceBtn}),
      ${newWorkspaceRow} > :not(${newWorkspaceBtn}) * {
        background-color: transparent !important;
        border: 0 !important;
        box-shadow: none !important;
      }

      ${newWorkspaceRow} > :not(${newWorkspaceBtn}) {
        flex-shrink: 0;
        overflow: hidden;
        max-width: 56px;
        opacity: 1;
        padding: 0 7px 0 3px !important;
        transform: translateX(0);
        transition:
          max-width var(--cg-dur-ui) var(--cg-ease),
          opacity var(--cg-dur-ui) var(--cg-ease),
          transform var(--cg-dur-ui) var(--cg-ease),
          padding var(--cg-dur-ui) var(--cg-ease);
      }

      @starting-style {
        ${newWorkspaceRow} > :not(${newWorkspaceBtn}) {
          max-width: 0;
          opacity: 0;
          padding-inline: 0 !important;
          transform: translateX(6px);
        }
      }

      ${newWorkspaceRow} > :not(${newWorkspaceBtn}) [dir],
      ${newWorkspaceRow} > :not(${newWorkspaceBtn}) span {
        color: ${t.muted} !important;
        font-size: 12px !important;
        font-weight: 500 !important;
        letter-spacing: 0.02em;
        white-space: nowrap;
      }

      /* Secondary nav, footer items & workspace rows: match smooth easing */
      ${sidebarActions},
      ${sidebarFooter} [role="button"],
      ${sidebarWorkspaceLists} [role="button"] {
        border-radius: 9px !important;
        transition:
          background-color var(--cg-dur-ui) var(--cg-ease),
          color var(--cg-dur-fast) var(--cg-ease),
          border-color var(--cg-dur-ui) var(--cg-ease) !important;
      }

      ${sidebarActions} {
        min-height: 34px;
      }

      [data-testid="sidebar-pinned-section-header"] [dir] {
        font-size: 12.5px !important;
        font-weight: 500 !important;
        color: ${t.muted} !important;
      }

      [data-testid="sidebar-workspace-timestamp"] {
        font-variant-numeric: tabular-nums;
        font-size: 12px !important;
        color: ${t.muted} !important;
      }

      [data-testid="sidebar-nav-separator"],
      [data-testid="sidebar-footer-separator"] {
        background-color: ${t.hairline} !important;
      }

      [data-testid="workspace-hover-card"] {
        border: 1px solid ${t.border} !important;
        border-radius: 11px !important;
        background-color: ${t.popoverGlass} !important;
        -webkit-backdrop-filter: blur(12px) saturate(1.12);
        backdrop-filter: blur(12px) saturate(1.12);
        box-shadow: ${t.popoverShadow} !important;
      }

      /* =====================================================================
         3. Frosted Glass Workspace Header, Split Controls & Tabs
         ===================================================================== */
      ${header},
      ${headerRow} {
        background-color: ${t.headerGlass} !important;
        -webkit-backdrop-filter: blur(12px) saturate(1.12);
        backdrop-filter: blur(12px) saturate(1.12);
        border-bottom-color: ${t.hairline} !important;
      }

      ${header} ${title} {
        font-weight: 500 !important;
        letter-spacing: -0.01em;
      }

      ${header} ${subtitle} {
        color: ${t.muted} !important;
      }

      ${headerSplit} {
        background-color: ${t.controlBg} !important;
        border: 1px solid ${t.controlBorder} !important;
        border-radius: 7px !important;
        box-shadow: 0 1px 2px rgba(0, 0, 0, ${t.isDark ? "0.22" : "0.05"}) !important;
        overflow: hidden;
      }

      ${headerSplitBtns} {
        background-color: transparent !important;
        border: 0 !important;
        transition: background-color var(--cg-dur-fast) var(--cg-ease) !important;
      }

      ${headerSplit} > ${headerCaret} {
        border-inline-start: 1px solid ${t.controlBorder} !important;
      }

      ${headerSplitBtns}:not(:disabled, [aria-disabled="true"]):is(:hover, [aria-expanded="true"]) {
        background-color: ${t.sidebarHover} !important;
      }

      /* Workspace tabs with smooth terracotta indicator */
      ${workspaceTabs} {
        background-color: transparent !important;
        border-bottom-color: ${t.hairline} !important;
      }

      ${workspaceTab} {
        position: relative;
        border-radius: 7px !important;
        background-color: transparent !important;
        transition:
          background-color var(--cg-dur-ui) var(--cg-ease),
          color var(--cg-dur-fast) var(--cg-ease) !important;
      }

      ${workspaceTab}[aria-selected="false"]:hover {
        background-color: ${t.tabHover} !important;
      }

      ${workspaceTab}[aria-selected="true"]::after {
        content: "";
        position: absolute;
        inset-block-end: 0;
        inset-inline: 6px;
        block-size: 2px;
        border-radius: 999px;
        background-color: ${t.orange};
        pointer-events: none;
        transform: scaleX(1);
        opacity: 1;
        transition:
          transform var(--cg-dur-ui) var(--cg-ease),
          opacity var(--cg-dur-fast) var(--cg-ease);
      }

      @starting-style {
        ${workspaceTab}[aria-selected="true"]::after {
          transform: scaleX(0.45);
          opacity: 0;
        }
      }

      ${tabCloseScrim} {
        stop-color: ${t.bg} !important;
      }

      /* =====================================================================
         4. Right Explorer Surface & Smooth Dock Motion
         ===================================================================== */
      ${explorer},
      ${explorer} [data-testid="changes-repository-header"],
      ${explorer} [data-testid="files-pane-header"],
      ${explorer} [data-testid="changes-header"],
      ${explorer} [data-testid="changes-file-tree"],
      ${explorer} [data-testid="file-explorer-tree-scroll"],
      ${explorerDiffSurface} {
        background-color: ${t.sidebar} !important;
        border-color: ${t.hairline} !important;
      }

      ${explorer} [data-testid="files-filter-input"] {
        border-radius: 8px !important;
        transition: border-color var(--cg-dur-fast) var(--cg-ease), box-shadow var(--cg-dur-fast) var(--cg-ease);
      }

      ${explorer} [data-testid="files-filter-input"]:focus-within {
        border-color: ${t.composerFocus} !important;
        box-shadow: 0 0 0 3px ${t.orangeRing} !important;
      }

      ${!t.isDark ? `
      ${explorerDiffSurface} {
        isolation: isolate;
      }

      ${explorerDiffSurface} > ${diffCanvas} {
        mix-blend-mode: multiply;
      }
      ` : ""}

      @supports (flex-basis: calc-size(auto, size)) and (transition-behavior: allow-discrete) {
        @media ${wideQuery} and (prefers-reduced-motion: no-preference) {
          ${explorerDock} {
            flex-basis: 0px;
            min-inline-size: 0;
            transition:
              flex-basis var(--cg-dur-panel) var(--cg-ease),
              display var(--cg-dur-panel) allow-discrete;
          }

          ${openExplorerDock} {
            flex-basis: calc-size(auto, size);
          }

          @starting-style {
            ${openExplorerDock} {
              flex-basis: 0px;
            }
          }
        }
      }

      /* =====================================================================
         5. 15px Claude Reading Typography, Tables & Frosted User Bubble
         ===================================================================== */
      ${assistantProse},
      ${assistantProse} :is(p, ul, ol, li, blockquote),
      ${chatScroll} ${userText} {
        font-size: 15px !important;
        line-height: 1.55 !important;
        letter-spacing: -0.002em;
      }

      ${assistantProse},
      ${assistantProse} :is(p, ul, ol, h1, h2, h3, h4, h5, h6) {
        color: ${t.fg} !important;
      }

      ${assistantProse} > p {
        margin: 0 0 0.75em !important;
      }

      ${assistantProse} > p:last-child {
        margin-bottom: 0 !important;
      }

      ${assistantProse} h1 {
        font-size: 20px !important;
        font-weight: 600 !important;
        line-height: 1.35 !important;
        margin: 1.1em 0 0.5em !important;
      }

      ${assistantProse} h2 {
        font-size: 17.5px !important;
        font-weight: 600 !important;
        line-height: 1.35 !important;
        margin: 1.1em 0 0.45em !important;
      }

      ${assistantProse} :is(h3, h4) {
        font-size: 15.5px !important;
        font-weight: 600 !important;
        line-height: 1.4 !important;
        margin: 1em 0 0.4em !important;
      }

      ${assistantProse} :is(ul, ol) {
        margin: 0.2em 0 0.8em !important;
        padding-left: 1.4em !important;
      }

      ${assistantProse} li {
        margin: 0.25em 0 !important;
      }

      ${assistantProse} li::marker {
        color: ${t.muted};
      }

      ${assistantProse} strong {
        font-weight: 600 !important;
      }

      ${assistantProse} a[href] {
        color: ${t.link} !important;
        text-decoration: underline solid color-mix(in srgb, currentColor 40%, transparent) !important;
        text-underline-offset: 2px;
        transition: text-decoration-color var(--cg-dur-fast) var(--cg-ease);
      }

      ${assistantProse} a[href]:is(:hover, :focus-visible) {
        text-decoration-color: currentColor !important;
      }

      ${assistantProse} :not(pre) > code {
        border-radius: 5px !important;
        padding: 0.12em 0.38em !important;
        font-size: 0.86em !important;
        background-color: ${t.codeInlineBg} !important;
        border: none !important;
        box-decoration-break: clone;
      }

      ${assistantProse} pre {
        border-radius: 10px !important;
        border: 1px solid ${t.codeBlockBorder} !important;
        background-color: ${t.codeBlockBg} !important;
        font-size: 13px !important;
      }

      ${assistantProse} blockquote {
        border-inline-start: 2px solid rgba(127, 127, 127, 0.35) !important;
        color: ${t.muted} !important;
        padding-inline-start: 12px !important;
        background: transparent !important;
      }

      ${assistantProse} hr {
        border-color: rgba(127, 127, 127, 0.18) !important;
      }

      /* Scrollable wide Markdown tables */
      ${assistantProse} table {
        display: block !important;
        overflow-x: auto !important;
        max-width: 100% !important;
        font-size: 14px !important;
        border-collapse: collapse;
      }

      ${assistantProse} table :is(tbody, thead) {
        min-width: max-content;
      }

      ${assistantProse} table thead tr {
        background-color: ${t.tableHeaderBg};
      }

      ${assistantProse} table :is(th, td) {
        min-width: 9rem !important;
        max-width: 22rem !important;
        white-space: normal !important;
        overflow-wrap: break-word !important;
        border-color: ${t.hairline} !important;
      }

      /* Frosted glass user bubble */
      ${userBubble} {
        background: ${t.bubbleGlass} !important;
        -webkit-backdrop-filter: blur(12px) saturate(1.2);
        backdrop-filter: blur(12px) saturate(1.2);
        border: 1px solid ${t.bubbleBorder} !important;
        border-radius: 14px !important;
        padding: 10px 16px !important;
        box-shadow: none !important;
      }

      /* Chat outline rail & preview */
      ${chatOutlineTick} > div:first-child {
        background-color: ${t.outlineTick} !important;
        transition:
          background-color var(--cg-dur-ui) var(--cg-ease),
          width var(--cg-dur-ui) var(--cg-ease) !important;
      }

      ${chatOutlineTick}:is([aria-selected="true"], :hover, :focus-visible) > div:first-child {
        background-color: ${t.orange} !important;
      }

      ${chatOutlinePreview} {
        border: 1px solid ${t.border} !important;
        border-radius: 10px !important;
        background-color: ${t.popoverGlass} !important;
        -webkit-backdrop-filter: blur(12px);
        backdrop-filter: blur(12px);
        box-shadow: ${t.popoverShadow} !important;
      }

      /* =====================================================================
         6. Real Floating Frosted Composer & Compact Terracotta Stop/Send Button
         ===================================================================== */
      /* Float the composer over the bottom of the chat scroll pane so messages
         genuinely scroll underneath and blur through the frosted glass card. */
      ${chatDockSurface} {
        position: relative !important;
      }

      ${chatDockContent} {
        flex: 1 1 auto !important;
        height: 100% !important;
      }

      ${chatDockContent} ${chatScroll} > div {
        padding-bottom: 168px !important;
      }

      ${chatDockContent} [data-testid="scroll-to-bottom-button"] {
        margin-bottom: 132px !important;
        background: ${t.popoverGlass} !important;
        -webkit-backdrop-filter: blur(18px) saturate(1.5) !important;
        backdrop-filter: blur(18px) saturate(1.5) !important;
        border: 1px solid ${t.border} !important;
        box-shadow: ${t.popoverSpecular}, ${t.popoverShadow} !important;
      }

      ${chatDockComposer} {
        position: absolute !important;
        inset-inline: 0 !important;
        inset-block-end: 0 !important;
        z-index: 15 !important;
        pointer-events: none !important;
        background: linear-gradient(
          to bottom,
          transparent 0%,
          ${t.composerFadeBottom} 76%
        ) !important;
      }

      ${chatDockComposer} :is(${composerRoot}, [data-testid="composer-track-scroll"], button, [role="button"], textarea, input, a) {
        pointer-events: auto;
      }

      ${composerCard},
      ${composer} [data-cp-part="composer"] {
        background: ${t.composerGlass} !important;
        -webkit-backdrop-filter: blur(22px) saturate(1.65) !important;
        backdrop-filter: blur(22px) saturate(1.65) !important;
        border: 1px solid ${t.composerBorder} !important;
        border-radius: 15px !important;
        corner-shape: round !important;
        box-shadow: ${t.composerSpecular}, ${t.composerShadow} !important;
        transition:
          border-color var(--cg-dur-ui) var(--cg-ease),
          box-shadow var(--cg-dur-ui) var(--cg-ease);
      }

      ${composerCard}:focus-within,
      ${composer} [data-cp-part="composer"]:focus-within {
        border-color: ${t.composerFocus} !important;
        box-shadow: ${t.composerSpecular}, ${t.composerShadow}, 0 0 0 3px ${t.orangeRing} !important;
      }

      ${composerCard} ${composerInput},
      ${composer} [data-cp-part="composer"] ${composerInput} {
        background-color: transparent !important;
        font-size: 15px !important;
        line-height: 1.5 !important;
      }

      ${composer} ${composerInput}::placeholder {
        color: ${t.placeholder} !important;
        opacity: 1;
      }

      ${composerPills} {
        border-radius: 8px !important;
        border-color: ${t.border} !important;
        transition: background-color var(--cg-dur-fast) var(--cg-ease), border-color var(--cg-dur-fast) var(--cg-ease);
      }

      [data-testid="composer-autocomplete-popover"],
      [data-testid="context-window-details"] {
        border: 1px solid ${t.border} !important;
        border-radius: 12px !important;
        background-color: ${t.popoverGlass} !important;
        -webkit-backdrop-filter: blur(24px) saturate(1.6);
        backdrop-filter: blur(24px) saturate(1.6);
        box-shadow: ${t.popoverSpecular}, ${t.popoverShadow} !important;
      }

      ${contextMeter} svg circle:not([stroke-dasharray]) {
        stroke: ${t.contextTrack} !important;
      }

      ${composerSendButtons} > div:first-child {
        background-color: ${t.orange} !important;
        box-shadow: 0 1px 2px rgba(0, 0, 0, 0.22) !important;
        transition:
          background-color var(--cg-dur-ui) var(--cg-ease),
          box-shadow var(--cg-dur-ui) var(--cg-ease),
          transform var(--cg-dur-fast) var(--cg-ease);
      }

      ${composerSendButtons} svg,
      ${composerSendButtons} svg * {
        color: #ffffff !important;
        stroke: #ffffff !important;
      }

      /* Compact crisp stop square matching T3's terracotta stop button */
      ${composerStopButtons} svg {
        width: 10px !important;
        height: 10px !important;
      }

      ${composerStopButtons} svg rect,
      ${composerStopButtons} svg path {
        fill: #ffffff !important;
        stroke: none !important;
        rx: 2.5px;
        ry: 2.5px;
      }

      ${composerSendButtons}:not(:disabled, [aria-disabled="true"]):hover > div:first-child {
        background-color: ${t.orangeHover} !important;
        box-shadow: 0 2px 6px rgba(201, 100, 66, 0.28) !important;
      }

      ${composerSendButtons}:not(:disabled, [aria-disabled="true"]):active > div:first-child {
        background-color: ${t.orangeActive} !important;
        transform: scale(0.95);
        box-shadow: none !important;
      }

      ${composerSendButtons}:is(:disabled, [aria-disabled="true"]) {
        opacity: 1 !important;
      }

      ${composerSendButtons}:is(:disabled, [aria-disabled="true"]) > div:first-child {
        background-color: ${t.disabledBg} !important;
        box-shadow: none !important;
      }

      ${composerSendButtons}:is(:disabled, [aria-disabled="true"]) svg,
      ${composerSendButtons}:is(:disabled, [aria-disabled="true"]) svg * {
        color: ${t.disabledIcon} !important;
        stroke: ${t.disabledIcon} !important;
      }

      /* =====================================================================
         7. Native Two-Pane Model Picker, Menus, Command Center & Scrollbars
         ===================================================================== */
      ${twoPaneModelPicker} {
        border: 1px solid ${t.border} !important;
        border-radius: 12px !important;
        corner-shape: round !important;
        background-color: ${t.popoverBg} !important;
        -webkit-backdrop-filter: blur(24px) saturate(1.6) !important;
        backdrop-filter: blur(24px) saturate(1.6) !important;
        box-shadow: ${t.popoverSpecular}, ${t.popoverShadow} !important;
        color: ${t.fg};
      }

      /* Guard against generic combobox padding from chat-polish on the two-pane wrapper */
      ${twoPaneModelPicker} > div:first-child > div {
        padding: 0 !important;
      }

      ${twoPaneModelPicker} [data-testid="model-picker-rail"] {
        background-color: color-mix(in srgb, ${t.sidebar} 78%, transparent) !important;
        border-right-color: ${t.border} !important;
      }

      ${twoPaneModelPicker} :is([data-testid="model-search-input"], [data-testid="model-search-all-input"])::placeholder {
        color: ${t.placeholder} !important;
      }

      ${twoPaneModelPicker} :is([data-testid^="model-row-"], [data-testid^="model-provider-"], [data-testid^="model-profile-row-"]) {
        border-radius: 7px;
        transition: background-color var(--cg-dur-fast) var(--cg-ease) !important;
      }

      ${twoPaneModelPicker} :is([data-testid^="model-row-"], [data-testid^="model-provider-"], [data-testid^="model-profile-row-"]):is(:hover, :focus-visible, [aria-selected="true"]) {
        background-color: ${t.sidebarSelected} !important;
      }

      ${floatingMenu},
      :root ${floatingMenu}[data-cp-part="menu"][data-cp-surface] {
        border: 1px solid ${t.border} !important;
        border-radius: 10px !important;
        corner-shape: round !important;
        background-color: ${t.popoverGlass} !important;
        -webkit-backdrop-filter: blur(24px) saturate(1.6);
        backdrop-filter: blur(24px) saturate(1.6);
        box-shadow: ${t.popoverSpecular}, ${t.popoverShadow} !important;
      }

      ${floatingMenu} [data-menu-item="true"] {
        border-radius: 6px !important;
        transition: background-color var(--cg-dur-fast) var(--cg-ease) !important;
      }

      [data-testid="command-center-panel"] {
        border-radius: 14px !important;
        corner-shape: round !important;
        border-color: ${t.border} !important;
        background-color: ${t.popoverGlass} !important;
        -webkit-backdrop-filter: blur(26px) saturate(1.65);
        backdrop-filter: blur(26px) saturate(1.65);
        box-shadow: ${t.popoverSpecular}, ${t.popoverShadow} !important;
      }

      [data-testid="command-center-panel"] button {
        transition: background-color var(--cg-dur-fast) var(--cg-ease) !important;
      }

      /* Subtle scrollbars matching T3 Clawd Modi Glass */
      ::-webkit-scrollbar {
        width: 10px;
        height: 10px;
      }

      ::-webkit-scrollbar-thumb {
        background: ${t.scrollThumb};
        border-radius: 10px;
        border: 3px solid transparent;
        background-clip: content-box;
        transition: background-color var(--cg-dur-fast) var(--cg-ease);
      }

      ::-webkit-scrollbar-thumb:hover {
        background: ${t.scrollThumbHover};
      }

      [data-testid="workspace-overlay-scrollbar-thumb"] {
        background-color: ${t.scrollThumb} !important;
        transition: background-color var(--cg-dur-fast) var(--cg-ease);
      }

      /* =====================================================================
         8. Compact Thinking Disclosure & Formatted Reasoning Markdown
         Preserves native tool-call-group folding & tool summary interactions.
         ===================================================================== */
      [data-testid="tool-call-group"] > div:nth-child(2) {
        padding-top: 2px !important;
      }

      [data-cg-thinking="true"] {
        margin-top: 1px !important;
        margin-bottom: 3px !important;
      }

      /* Compact quiet header — remove bright standalone white box & heavy borders */
      [data-cg-thinking="true"] > div:first-child {
        background-color: transparent !important;
        border: 0 !important;
        border-radius: 6px !important;
        box-shadow: none !important;
        min-height: 24px !important;
        padding: 2px 6px 2px 2px !important;
        transition: background-color var(--cg-dur-fast) var(--cg-ease);
      }

      [data-cg-thinking="true"] > div:first-child:hover {
        background-color: ${t.tabHover} !important;
      }

      [data-cg-thinking="true"] > div:first-child [dir] {
        color: ${t.muted} !important;
        font-size: 12.5px !important;
        font-weight: 500 !important;
        line-height: 18px !important;
      }

      [data-cg-thinking="true"] > div:first-child svg {
        color: ${t.muted} !important;
        opacity: 0.78;
      }

      /* Sleek left-ruled detail container — strip bulky card background & extra padding */
      [data-cg-thinking="true"] > div:nth-child(2) {
        background-color: transparent !important;
        border: 0 !important;
        border-radius: 0 !important;
        box-shadow: none !important;
        margin: 1px 0 4px 8px !important;
        padding: 0 0 0 11px !important;
        border-inline-start: 1.5px solid ${t.thinkingRail} !important;
      }

      [data-cg-thinking="true"] > div:nth-child(2) :is(div, section):not([data-cg-thinking-md], [data-cg-thinking-md] *) {
        background-color: transparent !important;
        border-color: transparent !important;
        box-shadow: none !important;
      }

      [data-cg-thinking="true"] > div:nth-child(2) > div {
        padding: 0 !important;
        max-height: 260px !important;
      }

      [data-cg-thinking="true"] > div:nth-child(2) > div > div {
        padding: 0 !important;
        gap: 0 !important;
      }

      [data-cg-thinking-raw="true"] {
        display: none !important;
      }

      [data-cg-thinking-md="true"] {
        display: flex;
        flex-direction: column;
        gap: 4px;
        padding: 2px 4px 3px 0;
        color: ${t.muted};
        font-size: 13px;
        line-height: 1.48;
        letter-spacing: -0.002em;
        user-select: text;
        -webkit-user-select: text;
      }

      [data-cg-thinking-md="true"] [data-cg-tk="h"] {
        color: ${t.thinkingHeading};
        font-size: 13px;
        font-weight: 600;
        line-height: 1.4;
        margin-top: 5px;
        overflow-wrap: anywhere;
      }

      [data-cg-thinking-md="true"] [data-cg-tk="h"]:first-child {
        margin-top: 0;
      }

      [data-cg-thinking-md="true"] [data-cg-tk="p"] {
        margin: 0;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
      }

      [data-cg-thinking-md="true"] [data-cg-tk="li"] {
        display: flex;
        align-items: baseline;
        gap: 6px;
        padding-inline-start: 2px;
      }

      [data-cg-thinking-md="true"] [data-cg-tk="b"] {
        flex: none;
        color: ${t.muted};
        opacity: 0.78;
        font-variant-numeric: tabular-nums;
      }

      [data-cg-thinking-md="true"] [data-cg-tk="li-t"] {
        min-width: 0;
        overflow-wrap: anywhere;
      }

      [data-cg-thinking-md="true"] strong {
        font-weight: 600;
        color: ${t.thinkingHeading};
      }

      [data-cg-thinking-md="true"] em {
        font-style: italic;
      }

      [data-cg-thinking-md="true"] code {
        border-radius: 4px;
        padding: 0.06em 0.32em;
        font-size: 0.9em;
        font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace;
        background-color: ${t.codeInlineBg};
        color: ${t.thinkingHeading};
      }

      /* Respect reduced motion preferences */
      @media (prefers-reduced-motion: reduce) {
        *, *::before, *::after {
          transition-duration: 0.01ms !important;
          animation-duration: 0.01ms !important;
        }
      }
    }
  `;
}

const THINKING_LABEL_RE = /^(thinking|thought|思考|思考中)(?:\.\.\.|…)?$/i;

function isClawdGlassActive(): boolean {
  const sidebar = getComputedStyle(document.documentElement)
    .getPropertyValue("--colors-surface-sidebar")
    .trim()
    .toLowerCase();
  return sidebar === clawdLightPalette.sidebar || sidebar === clawdDarkPalette.sidebar;
}

function isThinkingBadge(badge: HTMLElement): boolean {
  const headerEl = badge.firstElementChild;
  if (!headerEl) return false;
  const trigger = headerEl.querySelector<HTMLElement>('[role="button"]');
  if (!trigger) return false;
  const text = (trigger.textContent ?? "").replace(/\s+/g, " ").trim();
  return THINKING_LABEL_RE.test(text);
}

function appendInlines(parent: HTMLElement, inlines: ThinkingInline[]): void {
  for (const part of inlines) {
    if (part.kind === "text") {
      parent.appendChild(document.createTextNode(part.value));
    } else if (part.kind === "bold") {
      const strong = document.createElement("strong");
      strong.textContent = part.value;
      parent.appendChild(strong);
    } else if (part.kind === "italic") {
      const em = document.createElement("em");
      em.textContent = part.value;
      parent.appendChild(em);
    } else if (part.kind === "code") {
      const code = document.createElement("code");
      code.textContent = part.value;
      parent.appendChild(code);
    }
  }
}

function renderThinkingBlocks(target: HTMLElement, raw: string): void {
  const blocks = parseThinkingMarkdown(raw);
  const frag = document.createDocumentFragment();
  for (const block of blocks) {
    if (block.kind === "heading") {
      const h = document.createElement("div");
      h.setAttribute("data-cg-tk", "h");
      appendInlines(h, block.inlines);
      frag.appendChild(h);
    } else if (block.kind === "listItem") {
      const row = document.createElement("div");
      row.setAttribute("data-cg-tk", "li");
      const bullet = document.createElement("span");
      bullet.setAttribute("data-cg-tk", "b");
      bullet.textContent = block.bullet;
      const body = document.createElement("span");
      body.setAttribute("data-cg-tk", "li-t");
      appendInlines(body, block.inlines);
      row.append(bullet, body);
      frag.appendChild(row);
    } else {
      const p = document.createElement("div");
      p.setAttribute("data-cg-tk", "p");
      block.lines.forEach((line, idx) => {
        if (idx > 0) p.appendChild(document.createElement("br"));
        appendInlines(p, line);
      });
      frag.appendChild(p);
    }
  }
  target.replaceChildren(frag);
}

function installThinkingEnhancer(): () => void {
  const renderedText = new WeakMap<HTMLElement, string>();
  let scheduled = 0;
  let mutating = false;

  const cleanupDom = () => {
    mutating = true;
    try {
      for (const el of Array.from(document.querySelectorAll('[data-cg-thinking-md="true"]'))) {
        el.remove();
      }
      for (const el of Array.from(document.querySelectorAll('[data-cg-thinking-raw="true"]'))) {
        el.removeAttribute("data-cg-thinking-raw");
      }
      for (const el of Array.from(document.querySelectorAll('[data-cg-thinking="true"]'))) {
        el.removeAttribute("data-cg-thinking");
      }
    } finally {
      mutating = false;
    }
  };

  const sync = () => {
    scheduled = 0;
    if (!isClawdGlassActive()) {
      if (document.querySelector('[data-cg-thinking="true"], [data-cg-thinking-md="true"]')) {
        cleanupDom();
      }
      return;
    }

    mutating = true;
    try {
      const badges = document.querySelectorAll<HTMLElement>('[data-testid="tool-call-badge"]');
      for (const badge of Array.from(badges)) {
        if (!isThinkingBadge(badge)) {
          if (badge.hasAttribute("data-cg-thinking")) badge.removeAttribute("data-cg-thinking");
          continue;
        }
        badge.setAttribute("data-cg-thinking", "true");

        const detail = badge.children[1] as HTMLElement | undefined;
        if (!detail) continue;

        const candidates = Array.from(detail.querySelectorAll<HTMLElement>("[dir]")).filter(
          (el) =>
            !el.closest('[data-cg-thinking-md="true"]') &&
            !el.querySelector("[dir]") &&
            (el.textContent?.trim().length ?? 0) > 0,
        );

        for (const rawEl of candidates) {
          const raw = rawEl.textContent ?? "";
          const existing =
            rawEl.nextElementSibling?.getAttribute("data-cg-thinking-md") === "true"
              ? (rawEl.nextElementSibling as HTMLElement)
              : null;

          if (existing && renderedText.get(rawEl) === raw) continue;

          rawEl.setAttribute("data-cg-thinking-raw", "true");
          const mdBox = existing ?? document.createElement("div");
          if (!existing) {
            mdBox.setAttribute("data-cg-thinking-md", "true");
            rawEl.insertAdjacentElement("afterend", mdBox);
          }
          renderThinkingBlocks(mdBox, raw);
          renderedText.set(rawEl, raw);
        }
      }
    } finally {
      mutating = false;
    }
  };

  const schedule = (mutations?: MutationRecord[]) => {
    if (mutating) return;
    if (
      mutations &&
      mutations.every((m) => {
        const node = m.target instanceof Element ? m.target : m.target.parentElement;
        return !!node?.closest('[data-cg-thinking-md="true"]');
      })
    ) {
      return;
    }
    if (!scheduled) scheduled = requestAnimationFrame(sync);
  };

  const bodyObserver = new MutationObserver(schedule);
  bodyObserver.observe(document.body, {
    childList: true,
    characterData: true,
    subtree: true,
  });

  const themeObserver = new MutationObserver(() => schedule());
  themeObserver.observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class", "style"],
  });

  sync();

  return () => {
    bodyObserver.disconnect();
    themeObserver.disconnect();
    if (scheduled) cancelAnimationFrame(scheduled);
    cleanupDom();
  };
}

export function installClawdGlassStyles(): () => void {
  if (Platform.OS !== "web" || typeof document === "undefined") return () => {};

  const style = document.createElement("style");
  style.id = "paseo-clawd-glass-styles";
  style.textContent = `${buildModeStyles(lightTokens)}\n${buildModeStyles(darkTokens)}`;
  document.head.appendChild(style);
  const removeThinking = installThinkingEnhancer();

  return () => {
    removeThinking();
    style.remove();
  };
}
