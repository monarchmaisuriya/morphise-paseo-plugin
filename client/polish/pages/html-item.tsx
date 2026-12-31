// Ported from Chat Polish (lthieu96/paseo-chat-polish, MIT, see NOTICE.md): client/views.tsx (HtmlItem and its helpers)
import type { PluginTheme, RpcInput, RpcOutput } from "@getpaseo/plugin";
import { type PluginClientContext, useAgent, useRpc, type PluginTimelineItemProps } from "@getpaseo/plugin/client";
import { copyText, HtmlFrame as PaseoHtmlFrame, useToast } from "@getpaseo/plugin/client/ui";
import { useEffect, useMemo, useRef, useState } from "react";
import { ActivityIndicator, Modal, Platform, Text, View } from "react-native";
import { inlineImages, keepPage, localImages, openHtml, storedPage } from "../../../shared/polish/html";
import { readPageImage } from "../../../shared/polish/image";
import { htmlPage } from "../../../shared/polish/page";
import { resourcePolicy } from "../../../shared/polish/page-policy";
import { Icon, IconButton, type Tokens, useTokens, tokens } from "../../ui/kit";
import { cannotHover, downloadFile } from "../../web";
import type { PolishContext } from "../context";
import { choiceScope } from "./web/preview-channel";
import { appendToComposer } from "../selection/actions";
import { useReplaced } from "./replaced";
import { useT } from "../i18n";
import { usePrefs } from "../prefs";
import { frameAsk, frameLink, frameReport, limitFrameHeight } from "./frame";
import type { HtmlData } from "./html-rows";
import { HtmlFrame, lastFrameHeight, pageFootprint, presentPage, type SvgExporter, useEscapeKey, useHovered, useHtmlTheme, usePopoverRef, windowButtonsInset } from "./web/html-frame";
import { fontSize } from "../../../shared/design/tokens";
import { openLink } from "../../open-link";

// What a page row can do in a chat beyond showing the page: fill the chat's message box (Morphise.ask) and save the page
// to the Workbench's Bookmarks. Settings' preview has neither.
export interface PageActions {
  composers: PluginClientContext["composers"];
  bookmarkPage: PolishContext["bookmarkPage"];
}

// The actions with the chat's workspace, for Save. Looked up only by the chat's own row (ChatHtmlItem): plugin state hooks
// (useAgent) run only inside a plugin host, and Settings' preview draws the same row outside one.
interface ChatPageActions extends PageActions {
  hostId?: string;
  workspaceId: string | null;
}

// A file name from a page's title.
const fileName = (title: string, extension: string) => `${title.replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "page"}.${extension}`;

/** The chat's page row, with what a page can do in a chat (ask, save). */
export function createHtmlItem(actions: PageActions) {
  return function ChatHtmlItem(props: PluginTimelineItemProps<HtmlData>) {
    const workspaceId = useAgent(props.agentId, (agent) => agent.workspaceId ?? null) ?? null;
    // Paseo spaces this replacement like its source tool call. A rendered page needs room of its own.
    return <View testID="morphise-chat-page" style={{ paddingVertical: 8 }}><HtmlItem {...props} actions={{ ...actions, workspaceId, hostId: props.host?.id }} /></View>;
  };
}

/** Web runs the page in an isolated iframe; iOS and Android in Paseo's sandboxed WebView, with its source a tap away. */
export function HtmlItem({ item, theme, layout, agentId, actions = null, preview = false }: PluginTimelineItemProps<HtmlData> & { actions?: ChatPageActions | null; preview?: boolean }) {
  const compact = layout?.compact ?? false;
  if (Platform.OS === "web") return preview ? <HtmlPage {...item.data} agentId={agentId} theme={theme} compact={compact} actions={null} services={previewServices} /> : item.data.stored === undefined ? <HostHtmlPage {...item.data} agentId={agentId} theme={theme} compact={compact} actions={actions} /> : <StoredHtmlPage {...item.data} agentId={agentId} theme={theme} compact={compact} actions={actions} />;
  return <NativePageSource data={item.data} theme={theme} compact={compact} preview={preview} agentId={agentId} actions={actions} />;
}

/** The page on a phone: shown live where the app has Paseo's HtmlFrame, the source (never run) where it doesn't or when the reader asks for it. */
export function NativePageSource({ data, theme, compact, preview, agentId, actions = null }: { data: HtmlData; theme: PluginTheme; compact: boolean; preview: boolean; agentId?: string; actions?: ChatPageActions | null }) {
  const [shown, setShown] = useState(false);
  const tk = useTokens(theme, compact), toast = useToast();
  if (!preview && data.stored !== undefined) return <NativeStoredPage data={data} theme={theme} compact={compact} agentId={agentId} actions={actions} />;
  const live = typeof PaseoHtmlFrame === "function" || (typeof PaseoHtmlFrame === "object" && PaseoHtmlFrame !== null);
  const copy = () => void copyText(data.html).then(() => toast.show("Copied page source"), (error: unknown) => toast.error(String(error)));
  return (
    <View style={{ gap: 8, paddingVertical: 8 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Icon name="AppWindow" size={14} color={theme.colors.foregroundMuted} />
        <Text style={[tk.text.meta, { flex: 1, minWidth: 0 }]} numberOfLines={1}>{data.title}</Text>
        <IconButton t={tk} icon="Code" label={shown ? "Hide page source" : "Show page source"} onPress={() => setShown(!shown)} size="sm" />
        <IconButton t={tk} icon="Copy" label="Copy page source" onPress={copy} size="sm" />
      </View>
      {live ? <NativeLivePage data={data} theme={theme} compact={compact} agentId={agentId} actions={actions} /> : <Text style={tk.text.meta}>This version of Paseo can't run pages on this device. Update Paseo, or open this chat on desktop or the web.</Text>}
      {shown ? <Text selectable style={tk.text.meta}>{data.html}</Text> : null}
    </View>
  );
}

// Where the WebView starts before the page reports its height, and the most it grows to inside the chat.
const NATIVE_START_HEIGHT = 160;
const NATIVE_MAX_HEIGHT = 4000;

/** The page in Paseo's sandboxed WebView: themed like the web frame, sized from the page's own reports, links to the system browser. */
function NativeLivePage({ data, theme, compact, agentId, actions }: { data: HtmlData; theme: PluginTheme; compact: boolean; agentId?: string; actions: ChatPageActions | null }) {
  const css = useHtmlTheme(theme.colors, compact);
  const toast = useToast();
  const document = useMemo(() => htmlPage(data.html, css), [data.html, css]);
  const limit = usePrefs().pageHeight;
  const [height, setHeight] = useState(() => limitFrameHeight(lastFrameHeight(data.html, data.heights), limit) || NATIVE_START_HEIGHT);
  const onMessage = (message: unknown) => {
    const report = frameReport(message);
    if (report) return setHeight(Math.min(limitFrameHeight(report.height, limit), NATIVE_MAX_HEIGHT));
    const url = frameLink(message);
    if (url) return void openLink(url, { workspaceId: actions?.workspaceId ?? null }).catch(() => toast.error("Couldn't open the link"));
    const ask = frameAsk(message);
    if (ask && actions && agentId) void appendToComposer(actions.composers, agentId, ask).catch((error: unknown) => toast.error(error instanceof Error ? error.message : String(error)));
  };
  return <PaseoHtmlFrame html={document} autoHeight={false} height={height} scrollEnabled={height >= limitFrameHeight(NATIVE_MAX_HEIGHT, limit)} onMessage={onMessage} />;
}
function NativeStoredPage({ data, theme, compact, agentId, actions }: { data: HtmlData; theme: PluginTheme; compact: boolean; agentId?: string; actions: ChatPageActions | null }) {
  const load = useRpc(storedPage);
  const [result, setResult] = useState<{ id: string; load: typeof load; html?: string | null; error?: string } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const tk = useTokens(theme, compact);
  useEffect(() => { if (!data.stored) return; let alive = true; const id = data.stored; load({ id }).then((value) => { if (alive) setResult({ id, load, html: value.html }); }, (error: unknown) => { if (alive) setResult({ id, load, error: String(error) }); }); return () => { alive = false; }; }, [data.stored, load, attempt]);
  if (!data.stored) return <Text style={tk.text.meta}>No stored source is available for {data.title}.</Text>;
  const current = result?.id === data.stored && result.load === load ? result : null;
  if (current?.error) return <View><Text accessibilityRole="alert" style={tk.text.danger}>{current.error}</Text><IconButton t={tk} icon="RefreshCw" label="Retry native page source" onPress={() => { setResult(null); setAttempt((value) => value + 1); }} /></View>;
  if (current?.html === null) return <Text style={tk.text.meta}>The stored source for {data.title} is missing.</Text>;
  if (!current?.html) return <Text style={tk.text.meta}>Loading page source…</Text>;
  return <NativePageSource data={{ ...data, html: current.html, stored: undefined }} theme={theme} compact={compact} preview agentId={agentId} actions={actions} />;
}

/** A page Paseo cut to fit the timeline, loaded whole from where html_render stored it. */
function StoredHtmlPage({ stored, theme, compact, actions, ...data }: HtmlData & { agentId: string; theme: PluginTheme; compact: boolean; actions: ChatPageActions | null }) {
  const t = useT();
  const load = useRpc(storedPage);
  const [result, setResult] = useState<{ id: string | null | undefined; load: typeof load; html: string | null }>();
  const html = result?.id === stored && result?.load === load ? result.html : undefined;
  const [failure, setFailure] = useState<{ id: string | null | undefined; load: typeof load; message: string } | null>(null);
  const error = failure && failure.id === stored && failure.load === load ? failure.message : null;
  const [attempt, setAttempt] = useState(0);
  const limit = usePrefs().pageHeight;
  useEffect(() => {
    if (!stored) return void setResult({ id: stored, load, html: null });
    let alive = true;
    setResult(undefined); setFailure(null);
    load({ id: stored }).then(
      (page) => alive && setResult({ id: stored, load, html: page.html }),
      (reason: unknown) => { if (alive) setFailure({ id: stored, load, message: reason instanceof Error ? reason.message : String(reason) }); },
    );
    return () => {
      alive = false;
    };
  }, [stored, load, attempt]);
  if (error) return <View style={{ gap: 8 }}><Text accessibilityRole="alert" style={{ color: theme.colors.statusDanger }}>{error}</Text><IconButton t={tokens(theme, compact)} icon="RefreshCw" label="Retry page" onPress={() => setAttempt(attempt + 1)} /></View>;
  if (html === undefined) return <PageLoading color={theme.colors.foregroundMuted} height={limitFrameHeight(lastFrameHeight(data.html, data.heights), limit)} />;
  if (html === null) {
    return <Text style={{ color: theme.colors.foregroundMuted, fontSize: fontSize.base, paddingVertical: 4 }}>{t("chat.htmlGone", { title: data.title })}</Text>;
  }
  return <HostHtmlPage {...data} html={html} theme={theme} compact={compact} actions={actions} />;
}

/** Stands in for a page while it loads, at the height it will take when that is known. */
function PageLoading({ color, height }: { color: string; height?: number }) {
  const t = useT();
  return (
    <View style={{ height, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}>
      <ActivityIndicator size="small" color={color} />
      <Text style={{ color, fontSize: fontSize.sm }}>{t("common.loading")}</Text>
    </View>
  );
}

/**
 * The page with the local images it names inlined, undefined while they're read; an image that can't be read keeps its path.
 * The daemon serves only images inside the folder of the agent that made the page.
 */
function useInlinedImages(html: string, agentId: string, read: PageServices["read"]) {
  const paths = useMemo(() => [...new Set(localImages(html).map((image) => image.path))], [html]);
  const [done, setDone] = useState<{ source: string; agentId: string; read: typeof read; html: string }>();
  useEffect(() => {
    if (!paths.length) return;
    let alive = true;
    void Promise.all(paths.map((path) => read({ path, agentId }).then(({ dataUrl }) => [path, dataUrl] as const, () => undefined))).then((entries) => {
      if (alive) setDone({ source: html, agentId, read, html: inlineImages(html, new Map(entries.filter((entry) => entry !== undefined))) });
    });
    return () => {
      alive = false;
    };
  }, [html, paths, read, agentId]);
  if (!paths.length) return html;
  return done?.source === html && done.agentId === agentId && done.read === read ? done.html : undefined;
}

/**
 * The page in the chat, under a strip with its title and its buttons (full screen, save, download, open in browser, copy), each with a tooltip.
 * The strip is always there and the buttons only fade in on hover, so they never cover the page or move it. Full screen presents the same mounted frame in the top layer, preserving its interaction state.
 */
type PageProps = HtmlData & { agentId: string; theme: PluginTheme; compact: boolean; actions: ChatPageActions | null };
type PageServices = { read(input: RpcInput<typeof readPageImage>): Promise<RpcOutput<typeof readPageImage>>; open(input: RpcInput<typeof openHtml>): Promise<RpcOutput<typeof openHtml>>; keep(input: RpcInput<typeof keepPage>): Promise<RpcOutput<typeof keepPage>> };
const previewServices: PageServices = { read: async () => { throw new Error("Local images are unavailable in settings previews"); }, open: async () => { throw new Error("Open a page from a conversation to use this action"); }, keep: async () => ({ kept: false }) };
function HostHtmlPage(props: PageProps) {
  const read = useRpc(readPageImage), open = useRpc(openHtml), keep = useRpc(keepPage);
  return <HtmlPage {...props} services={{ read, open, keep }} />;
}
function HtmlPage({ html, title, heights, agentId, theme, compact, id, sourceCallId, actions, services, checkStatus }: PageProps & { services: PageServices }) {
  const owner = useMemo(() => ({ agentId, id, sourceCallId, hostId: actions?.hostId, read: services.read, open: services.open, keep: services.keep }), [agentId, id, sourceCallId, actions?.hostId, services.read, services.open, services.keep]);
  const page = useInlinedImages(html, agentId, services.read);
  const c = theme.colors;
  const tk = useTokens(theme, compact);
  const t = useT();
  const css = useHtmlTheme(c);
  const save = services.open;
  const toast = useToast();
  const box = useRef<View>(null);
  const hovered = useHovered(box);
  const [full, setFull] = useState(false);
  const [footprint, setFootprint] = useState<number>();
  const toggleFull = () => { if (!full) setFootprint(pageFootprint(box.current)); setFull(!full); };
  const limit = usePrefs().pageHeight;
  useEscapeKey(full, () => setFull(false));
  // A native popover, so Escape here only leaves full screen (Paseo would also interrupt the agent).
  const pageContainer = useRef<View>(null);
  useEffect(() => full ? presentPage(pageContainer.current, box.current) : undefined, [full]);
  const openInBrowser = () =>
    save({ html: htmlPage(page ?? html, css, true) })
      .then(({ url }) => openLink(url, { workspaceId: actions?.workspaceId ?? null, title }))
      .catch((error: unknown) => {
        console.warn("[morphise] Opening the page in the browser failed", error);
        toast.error(t("chat.toast.openBrowserFailed"));
      });
  const copy = () => copyText(html).then(() => toast.show(t("chat.toast.copiedHtml"), { variant: "success" }), () => toast.error(t("chat.toast.copyHtmlFailed")));
  const replaced = useReplaced(id);
  const keep = services.keep;
  const exporter = useRef<SvgExporter["current"]>(null);
  const downloadHtml = () => {
    if (!downloadFile(fileName(title, "html"), htmlPage(page ?? html, css, true), "text/html")) toast.error(t("chat.toast.downloadFailed"));
  };
  const downloadSvg = () =>
    void (exporter.current?.() ?? Promise.resolve(null)).then((svg) => {
      if (!svg) return toast.show(t("chat.toast.noSvg"));
      if (!downloadFile(fileName(title, "svg"), svg, "image/svg+xml")) toast.error(t("chat.toast.downloadFailed"));
    });
  // Keeps the page on the daemon first, so the bookmark never points at a page the 30-day cleanup removes.
  const savePage = (pageId: string, { bookmarkPage: bookmark, workspaceId }: ChatPageActions) =>
    void keep({ id: pageId, keep: true })
      .then(({ kept }) => {
        if (!kept) throw new Error("the page is no longer stored");
        return bookmark({ agentId, workspaceId, page: { id: pageId, title } });
      })
      .then(
        () => toast.show(t("chat.toast.savedPage"), { variant: "success" }),
        (error: unknown) => toast.error(t("chat.toast.savePageFailed", { error: error instanceof Error ? error.message : String(error) })),
      );
  const onAsk = (text: string) => {
    if (!actions) return toast.show(t("chat.toast.askInChat"));
    void appendToComposer(actions.composers, agentId, text).catch((error: unknown) => toast.error(error instanceof Error ? error.message : String(error)));
  };
  const tools = actions && agentId ? {
    scope: choiceScope({ hostId: actions.hostId, workspaceId: actions.workspaceId, agentId, sourceCallId, id, html }),
    revision: id ?? sourceCallId ?? title,
    append: (text: string) => appendToComposer(actions.composers, agentId, text, () => toast.error("Notes added. Open the message box to review them.")),
  } : undefined;
  const button = (icon: string, label: string, onPress: () => void) => <IconButton key={label === t("chat.fullScreen") || label === t("chat.closeFullScreen") ? "page-fullscreen-toggle" : icon} t={tk} icon={icon} label={label} onPress={onPress} size="sm" />;
  const shared = [
    ...(actions && id ? [button("BookmarkPlus", t("chat.savePage"), () => savePage(id, actions))] : []),
    button("Download", t("chat.downloadHtml"), downloadHtml),
    button("FileImage", t("chat.downloadSvg"), downloadSvg),
    button("ExternalLink", t("chat.openInBrowser"), () => void openInBrowser()),
    button("Copy", t("chat.copyHtml"), () => void copy()),
  ];
  // A page a later one replaced: one line, with full screen to look back at it.
  if (replaced && !full) {
    return (
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingVertical: 6 }}>
        <Icon name="AppWindow" size={14} color={c.foregroundMuted} />
        <Text style={{ flex: 1, color: c.foregroundMuted, fontSize: fontSize.base }} numberOfLines={1}>
          {title} · {t("chat.updatedBelow")}
        </Text>
        {button("Maximize2", t("chat.fullScreen"), toggleFull)}
      </View>
    );
  }
  return (
    <View ref={box} style={full ? { minHeight: footprint ?? limitFrameHeight(lastFrameHeight(html, heights), limit) + 40 } : undefined}>
    <View ref={pageContainer} style={full ? { position: "fixed", inset: 0, zIndex: 2147483000, backgroundColor: c.surface0, padding: compact ? 12 : 24, flexDirection: "column" } as object : undefined}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, minHeight: compact ? 36 : 28 }}>
        <Icon name="AppWindow" size={14} color={c.foregroundMuted} />
        <Text style={{ flex: 1, minWidth: 0, color: c.foregroundMuted, fontSize: fontSize.sm }} numberOfLines={1}>
          {title}
        </Text>
        <Text style={{ color: c.foregroundMuted, fontSize: fontSize.sm }}>{resourcePolicy(html) === "self-contained" ? "Self-contained" : "Legacy external-resource policy"}</Text>
        <Text style={{ color: c.foregroundMuted, fontSize: fontSize.sm }}>Layout check: {checkStatus ?? "unknown (historical page)"}</Text>
        {/* Hidden, not removed, off hover: the buttons keep their place, so showing them never moves what is under the pointer. */}
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 2, opacity: full || hovered || cannotHover() ? 1 : 0 }}>{[button(full ? "X" : "Maximize2", t(full ? "chat.closeFullScreen" : "chat.fullScreen"), toggleFull), ...shared]}</View>
      </View>
      {/* A stand-in at the frame's last size (or the daemon's measured height) while images load, so the chat doesn't move when the page arrives. */}
      {page === undefined ? <PageLoading color={c.foregroundMuted} height={limitFrameHeight(lastFrameHeight(html, heights), limit)} /> : <HtmlFrame html={page} id={html} owner={owner} tools={tools} title={title} colors={c} compact={compact} heights={heights} fill={full} onEscape={() => setFull(false)} onAsk={onAsk} exporter={exporter} />}
    </View>
    </View>
  );
}

/**
 * A page saved to the Workbench's Bookmarks, full window: loaded from the copy the daemon keeps for the bookmark. Web and desktop only, as
 * pages are in the chat; a page that's gone says so.
 */
export function SavedPageViewer({ id, title, t: tk, onClose }: { id: string; title: string; t: Tokens; onClose(): void }) {
  const colors = tk.c;
  const t = useT();
  const load = useRpc(storedPage);
  const [result, setResult] = useState<{ id: string; load: typeof load; html: string | null }>();
  const html = result?.id === id && result?.load === load ? result.html : undefined;
  const [failure, setFailure] = useState<{ id: string; load: typeof load; message: string } | null>(null);
  const error = failure && failure.id === id && failure.load === load ? failure.message : null;
  const [attempt, setAttempt] = useState(0);
  const fullScreen = usePopoverRef();
  useEscapeKey(true, onClose);
  useEffect(() => {
    let alive = true;
    setResult(undefined); setFailure(null);
    load({ id }).then(
      (page) => alive && setResult({ id, load, html: page.html }),
      (reason: unknown) => { if (alive) setFailure({ id, load, message: reason instanceof Error ? reason.message : String(reason) }); },
    );
    return () => {
      alive = false;
    };
  }, [id, load, attempt]);
  return (
    <Modal transparent visible animationType="fade" onRequestClose={onClose}>
      <View ref={fullScreen} style={{ flex: 1, backgroundColor: colors.surface0 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6, height: 48, paddingLeft: windowButtonsInset(), paddingRight: 16, borderBottomWidth: 1, borderBottomColor: colors.border }}>
          <Text style={{ flex: 1, color: colors.foreground, fontSize: fontSize.base, fontWeight: "500" }} numberOfLines={1}>
            {title}
          </Text>
          {typeof html === "string" ? <Text style={{ color: colors.foregroundMuted, fontSize: fontSize.sm }}>{resourcePolicy(html) === "self-contained" ? "Self-contained" : "Legacy external-resource policy"}</Text> : null}
          <IconButton t={tk} icon="X" label={t("chat.closeFullScreen")} onPress={onClose} size="sm" />
        </View>
        <View style={{ flex: 1, paddingVertical: 24, paddingHorizontal: 32 }}>
          {error ? <View style={{ gap: 8 }}><Text accessibilityRole="alert" style={{ color: colors.statusDanger }}>{error}</Text><IconButton t={tk} icon="RefreshCw" label="Retry page" onPress={() => setAttempt(attempt + 1)} /></View> : html === undefined ? <PageLoading color={colors.foregroundMuted} /> : html === null ? (
            <Text style={{ color: colors.foregroundMuted, fontSize: fontSize.base }}>{t("chat.htmlGone", { title })}</Text>
          ) : Platform.OS === "web" ? (
            <HtmlFrame html={html} id={id} owner={load} title={title} colors={colors} compact={tk.compact} fill onEscape={onClose} />
          ) : (
            <Text style={{ color: colors.foregroundMuted, fontSize: fontSize.base }}>{t("chat.htmlNative", { title })}</Text>
          )}
        </View>
      </View>
    </Modal>
  );
}
