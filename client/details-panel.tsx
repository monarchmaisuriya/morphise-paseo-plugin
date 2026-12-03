import type { PluginClientContext, PluginWorkspacePanelProps } from "@getpaseo/plugin/client";
import { copyText, Markdown, useToast } from "@getpaseo/plugin/client/ui";
import { type ReactNode, type RefObject, useEffect, useLayoutEffect, useRef, useState } from "react";
import { Platform, ScrollView, Text, View } from "react-native";
import { editorTargets, openInEditor, readText } from "../shared/files";
import { createValueStore, type ValueStore, useValue } from "./profile-store";
import { Button, Field, Icon, PopoverHost, Select, useTokens } from "./ui/kit";
import { fontSize } from "../shared/design/tokens";
import { createBlockHistory } from "./block-history";
import { presentPage, useEscapeKey } from "./polish/web/presentation";
import { onReadingScrollIntent, readingScrollOffset } from "./web";

// The Details tab: a tool row's whole output, diff or content, or a file it touched read from the
// daemon, with line numbers. Opened from a row's Details or Open file; it shows the latest one.

export const DETAILS_PANEL_ID = "details";
// Lines drawn at most; enough for most files, few enough that the panel stays responsive.
export const DETAILS_MAX_LINES = 5000;

interface ReadingState { wrap: boolean; rendered: boolean; rawY: number; renderedY: number }
const initialReadingState = (): ReadingState => ({ wrap: true, rendered: false, rawY: 0, renderedY: 0 });
const blockKey = (item: Details) => `${item.title}\0${item.path ?? ""}\0${item.bodyKind}\0${item.body}`;

function ReadingScroll({ children, position, ready, follow, scroll, save }: { children: ReactNode; position: number; ready: boolean; follow: boolean; scroll: RefObject<ScrollView | null>; save(y: number): void }) {
  const target = useRef(Number.isFinite(position) && position > 0 ? position : 0);
  const pending = useRef(target.current > 0), viewport = useRef(0), content = useRef(0), mounted = useRef(true);
  const restore = () => {
    if (!ready || !viewport.current || !content.current) return;
    if (pending.current) scroll.current?.scrollTo({ y: Math.min(target.current, Math.max(0, content.current - viewport.current)), animated: false });
    else if (follow) scroll.current?.scrollToEnd({ animated: false });
  };
  const cancel = () => { pending.current = false; };
  useEffect(() => onReadingScrollIntent(scroll.current?.getScrollableNode(), cancel), []);
  useLayoutEffect(() => {
    const node = scroll.current?.getScrollableNode();
    mounted.current = true;
    // The unmount offset is final: React Native Web delivers a delayed scroll-end from the detached node, which reads 0.
    return () => { mounted.current = false; const y = readingScrollOffset(node); if (!pending.current && y !== null) save(y); };
  }, []);
  useEffect(restore, [ready]);
  return <ScrollView ref={scroll} testID="details-reading-scroll" style={{ flex: 1 }} contentContainerStyle={{ paddingVertical: 8 }} scrollEventThrottle={16}
    onTouchStart={cancel} onScrollBeginDrag={cancel}
    onLayout={(event) => { viewport.current = event.nativeEvent.layout.height; restore(); }}
    onContentSizeChange={(_, height) => { content.current = height; restore(); }}
    onScroll={(event) => {
      const y = event.nativeEvent.contentOffset.y;
      if (!mounted.current || !ready || !Number.isFinite(y) || y < 0) return;
      if (pending.current) {
        const expected = Math.min(target.current, Math.max(0, content.current - viewport.current));
        if (!viewport.current || !content.current || Math.abs(y - expected) > 2) return;
        pending.current = false;
      }
      save(y);
    }}>{children}</ScrollView>;
}

export interface Details {
  owner?: PluginClientContext;
  workspaceId: string;
  title: string;
  body: string;
  bodyKind: "output" | "diff" | "content";
  // A file to read and show, when the row was about one and the body is not the file itself.
  path: string | null;
}

export const detailsStore: ValueStore<Details | null> = createValueStore<Details | null>(null);
export function createDetailsPanel(client: PluginClientContext) {
  const histories = new Map<string, ReturnType<typeof createBlockHistory<Details, ReadingState>>>();
  const consumed = new WeakSet<Details>();
  function historyFor(workspaceId: string) {
    let history = histories.get(workspaceId);
    if (!history) {
      history = createBlockHistory<Details, ReadingState>(blockKey);
      histories.set(workspaceId, history);
      if (histories.size > 20) histories.delete(histories.keys().next().value!);
    }
    return history;
  }
  const MONO = Platform.select({ ios: "Menlo", android: "monospace", default: "ui-monospace, SFMono-Regular, Menlo, monospace" });
  function DetailsContent({ theme, layout, workspaceId }: PluginWorkspacePanelProps) {
    const t = useTokens(theme, layout.compact);
    const toast = useToast();
    const stored = useValue(detailsStore);
    const history = historyFor(workspaceId);
    const visited = useValue(history);
    const ownStored = stored?.owner === client ? stored : null;
    useEffect(() => { if (ownStored?.workspaceId === workspaceId && !consumed.has(ownStored)) { consumed.add(ownStored); history.open(ownStored); } }, [ownStored, workspaceId, history]);
    const details = visited.entries[visited.index] ?? (ownStored?.workspaceId === workspaceId ? ownStored : null);
    const reading = details ? history.readState(details) ?? initialReadingState() : initialReadingState();
    const [, refreshReading] = useState(0);
    const saveReading = (change: Partial<ReadingState>, render = false) => {
      if (!details) return;
      history.saveState(details, { ...(history.readState(details) ?? reading), ...change });
      if (render) refreshReading((value) => value + 1);
    };
    const { wrap, rendered } = reading;
    const [editors, setEditors] = useState<{ id: string; label: string }[] | null>(null), [editor, setEditor] = useState(""), [editorError, setEditorError] = useState<string | null>(null);
    const [editorLine, setEditorLine] = useState("");
    const discoverEditors = async () => { try { const result = await client.rpc(editorTargets, {}); setEditors(result.targets); setEditor(result.targets[0]?.id ?? ""); setEditorError(null); } catch (error) { setEditorError(String(error)); } };
    const [full, setFull] = useState(false), [following, setFollowing] = useState<string | null>(null);
    const selectedKey = details ? `${workspaceId}\0${blockKey(details)}` : "";
    const follow = following === selectedKey;
    useEffect(() => { setFollowing(null); }, [selectedKey]);
    const container = useRef<View>(null), footprint = useRef<View>(null), scroll = useRef<ScrollView>(null);
    useEscapeKey(full, () => setFull(false));
    useEffect(() => full ? presentPage(container.current, footprint.current) : undefined, [full]);
    const [file, setFile] = useState<{ path: string; text: string; truncated: boolean } | { path: string; reason: string } | null>(null);
    useEffect(() => {
      if (!details?.path || details.body) return setFile(null);
      let alive = true;
      const path = details.path;
      client.rpc(readText, { path }).then(
        (result) => alive && setFile(result.ok ? { path, text: result.text, truncated: result.truncated } : { path, reason: result.reason }),
        (error: unknown) => alive && setFile({ path, reason: String(error) }),
      );
      return () => {
        alive = false;
      };
    }, [details?.path, details?.body]);
    if (!details) {
      return (
        <View style={{ flex: 1, alignItems: "center", justifyContent: "center", gap: 8, padding: 24, backgroundColor: theme.colors.surface0 }}>
          <Icon name="PanelRight" size={22} color={theme.colors.foregroundMuted} />
          <Text style={t.text.small}>Press Details or Open file on a tool row in this workspace's chat.</Text>
        </View>
      );
    }
    const currentFile = file?.path === details.path ? file : null;
    const text = details.body || (currentFile && "text" in currentFile ? currentFile.text : "");
    const allLines = text.replace(/\n$/, "").split("\n");
    // Each line is its own row, so a long file is cut; Copy still copies all of it.
    const lines = allLines.slice(0, DETAILS_MAX_LINES);
    const numberWidth = String(lines.length).length * 8 + 12;
    return (
      <View ref={footprint} style={{ flex: 1 }}><View ref={container} style={full ? { position: "fixed", inset: 0, zIndex: 2147483000, backgroundColor: theme.colors.surface0 } as object : { flex: 1, backgroundColor: theme.colors.surface0 }}><PopoverHost>
        <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: t.c.border }}>
          <Text style={{ flex: 1, fontSize: fontSize.base, color: t.c.foreground, fontFamily: MONO }} numberOfLines={1}>
            {details.title}
          </Text>
          {text ? <Button t={t} variant="ghost" icon="Copy" label="Copy" onPress={() => void copyText(text).then(() => toast.show("Copied"), (error: unknown) => toast.error(String(error)))} /> : null}
          <Button t={t} size="sm" label="Previous block" disabled={visited.index <= 0} onPress={() => history.move(-1)} />
          <Button t={t} size="sm" label="Next block" disabled={visited.index >= visited.entries.length - 1} onPress={() => history.move(1)} />
          <Button t={t} size="sm" label={wrap ? "Unwrap" : "Wrap"} onPress={() => saveReading({ wrap: !wrap }, true)} />
          {details.bodyKind === "content" ? <Button t={t} size="sm" label={rendered ? "Show raw" : "Render Markdown"} onPress={() => saveReading({ rendered: !rendered }, true)} /> : null}
          <Button t={t} size="sm" label={follow ? "Pause follow" : "Follow tail"} onPress={() => { setFollowing(follow ? null : selectedKey); if (!follow) scroll.current?.scrollToEnd({ animated: false }); }} />
          {Platform.OS === "web" ? <Button t={t} size="sm" label={full ? "Close expanded details" : "Expand details"} onPress={() => setFull(!full)} /> : null}
        </View>
        {details.path ? <View style={{ padding: 8, gap: 8 }}><Text style={t.text.meta}>Editor opens on the selected daemon's computer, not necessarily this device.</Text>{editors === null ? <Button t={t} label="Choose editor" onPress={() => void discoverEditors()} /> : editors.length ? <><Select t={t} label="File editor" value={editor} options={editors.map((target) => ({ value: target.id, label: target.label }))} onChange={setEditor} /><Field t={t} label="Line (optional)" accessibilityLabel="Editor line number" numeric value={editorLine} onChangeText={setEditorLine} maxLength={8} /><Button t={t} label="Open in selected editor" onPress={() => { if (!["vscode", "cursor", "zed", "textedit"].includes(editor)) return; const line = editorLine.trim() ? Number(editorLine) : undefined; if (line !== undefined && (!/^\d+$/.test(editorLine.trim()) || !Number.isSafeInteger(line) || line < 1 || line > 10000000)) { setEditorError("Line must be an integer from 1 to 10,000,000"); return; } setEditorError(null); void client.rpc(openInEditor, { path: details.path!, target: editor as "vscode" | "cursor" | "zed" | "textedit", ...(line !== undefined && { line }) }).then((result) => toast.show(result.revealed ? "Executable file revealed instead of opened" : "Editor request sent to daemon computer"), (error: unknown) => setEditorError(String(error))); }} /></> : <Text style={t.text.meta}>No supported editor discovered. Supported CLI targets must be installed on this daemon; use the existing Reveal action otherwise.</Text>}{editorError ? <Text accessibilityRole="alert" style={t.text.danger}>{editorError}</Text> : null}</View> : null}
        {currentFile && "reason" in currentFile ? <Text style={[t.text.danger, { padding: 12 }]}>Could not read {currentFile.path}: {currentFile.reason}</Text> : null}
        {!text && details.path && !currentFile ? <Text style={[t.text.small, { padding: 12 }]}>Reading {details.path}...</Text> : null}
        {currentFile && "truncated" in currentFile && currentFile.truncated ? <Text style={[t.text.small, { paddingHorizontal: 12, paddingTop: 8 }]}>Showing the first 1 MB.</Text> : null}
        {allLines.length > DETAILS_MAX_LINES ? <Text style={[t.text.small, { paddingHorizontal: 12, paddingTop: 8 }]}>Showing the first {DETAILS_MAX_LINES.toLocaleString()} of {allLines.length.toLocaleString()} lines; Copy copies all of them.</Text> : null}
        <ReadingScroll key={`${selectedKey}\0${rendered ? "rendered" : "raw"}`} position={rendered ? reading.renderedY : reading.rawY} ready={!details.path || !!details.body || !!currentFile && "text" in currentFile} follow={follow} scroll={scroll} save={(y) => saveReading(rendered ? { renderedY: y } : { rawY: y })}>
          {rendered && details.bodyKind === "content" ? <View style={{ paddingHorizontal: 12 }}><Markdown>{text}</Markdown></View> : <>
          <ScrollView horizontal={!wrap} contentContainerStyle={wrap ? { flexGrow: 1 } : undefined}>
            <View style={wrap ? { flex: 1, minWidth: 0 } : undefined}>
              {text
                ? lines.map((line, index) => {
                    const diff = details.bodyKind === "diff" ? (line.startsWith("+") ? t.c.statusSuccess : line.startsWith("-") ? t.c.statusDanger : null) : null;
                    return (
                      <View key={index} style={{ flexDirection: "row" }}>
                        {diff ? <View pointerEvents="none" style={{ position: "absolute", top: 0, bottom: 0, left: 0, right: 0, backgroundColor: diff, opacity: 0.12 }} /> : null}
                        <Text style={{ width: numberWidth, paddingRight: 8, textAlign: "right", fontSize: fontSize.sm, lineHeight: 19, color: t.c.foregroundMuted, fontFamily: MONO }}>{index + 1}</Text>
                        <Text selectable style={{ paddingRight: 16, fontSize: fontSize.sm, lineHeight: 19, color: t.c.foreground, fontFamily: MONO, ...(wrap ? { flex: 1, minWidth: 0 } : {}) }}>
                          {line || " "}
                        </Text>
                      </View>
                    );
                  })
                : null}
            </View>
          </ScrollView>
          </>}
        </ReadingScroll>
      </PopoverHost></View></View>
    );
  }
  return function DetailsPanel(props: PluginWorkspacePanelProps) {
    return <DetailsContent {...props} />;
  };
}
