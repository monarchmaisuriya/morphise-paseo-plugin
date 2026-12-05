import { useRpc } from "@getpaseo/plugin/client";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Image, Pressable, Text, useWindowDimensions, View } from "react-native";
import { jiraAttachmentPreview, type RemoteAttachment } from "../shared/connections";
import type { RemoteItem } from "../shared/task-views";
import { loadAttachment } from "./attachment-queue";
import { Button, type Tokens } from "./ui/kit";
import { openLink } from "./open-link";

function Attachment({ attachment, item, connection, t, original = false, open }: { attachment: RemoteAttachment; item: RemoteItem; connection: string; t: Tokens; original?: boolean; open?(): void }) {
  const preview = useRpc(jiraAttachmentPreview);
  const window = useWindowDimensions();
  const imageHeight = original ? Math.max(120, Math.floor(window.height * 0.65)) : 104;
  const [displayError, setDisplayError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const image = /^image\/(png|jpe?g|gif|webp|unknown)$/i.test(attachment.mimeType);
  const query = useQuery({ queryKey: ["morphise", "attachment-image", item.service, item.url, connection, attachment.id, original, attempt], enabled: image, retry: false, refetchOnWindowFocus: false, staleTime: Infinity, gcTime: 0, queryFn: ({ signal }) => loadAttachment(signal, async () => {
    if (item.service === "github") return attachment.url;
    const result = await preview({ key: item.key, connection, attachmentId: attachment.id, ...(original ? { original: true } : {}) });
    if (!result.ok) throw new Error(result.error);
    return result.uri;
  }, original) });
  const error = displayError ?? (query.error instanceof Error ? query.error.message : null);
  if (!image) return <View style={{ gap: 4 }}><Pressable accessibilityRole="link" accessibilityLabel={`Open ${attachment.name}`} onPress={() => { void openLink(attachment.url).catch((error) => setDisplayError(error instanceof Error ? error.message : String(error))); }}><Text style={[t.text.body, { color: t.c.accent }]}>{attachment.name}</Text></Pressable>{displayError ? <Text accessibilityRole="alert" style={t.text.danger}>{displayError}</Text> : null}</View>;
  return <View style={{ gap: 6, ...(original ? {} : { width: t.compact ? 140 : 168, maxWidth: "100%" }) }}>
    <Pressable accessibilityRole={original ? "none" : "button"} accessibilityLabel={original ? undefined : `Enlarge ${attachment.name}`} disabled={original} onPress={open} style={{ backgroundColor: t.c.surface1, borderRadius: t.radius.control }}>
      {query.data && !displayError ? <Image accessibilityLabel={`${original ? "Original" : "Preview"} of ${attachment.name}`} source={{ uri: query.data }} resizeMode="contain" onError={() => setDisplayError("Image unavailable")} style={{ width: "100%", height: imageHeight, borderRadius: t.radius.control }} /> : <View style={{ height: imageHeight, justifyContent: "center", alignItems: "center" }}><Text style={t.text.meta}>{query.isPending ? "Loading image…" : "Image unavailable"}</Text></View>}
    </Pressable>
    <Text selectable={original} numberOfLines={original ? undefined : 1} style={t.text.small}>{attachment.name}</Text>
    {error ? <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}><Text accessibilityRole="alert" style={t.text.danger}>{error}</Text><Button t={t} variant="ghost" label="Retry image" disabled={query.isFetching} onPress={() => { setDisplayError(null); setAttempt((value) => value + 1); }} /></View> : null}
  </View>;
}

export function AttachmentViewer({ attachment, item, connection, t, close }: { attachment: RemoteAttachment; item: RemoteItem; connection: string; t: Tokens; close(): void }) {
  return <View style={{ gap: 12 }}><Button t={t} variant="ghost" icon="ArrowLeft" label="Back to details" onPress={close} /><Attachment key={`original:${attachment.id}`} attachment={attachment} item={item} connection={connection} t={t} original /></View>;
}

export function TaskAttachments({ attachments, count, item, connection, t, open }: { attachments: RemoteAttachment[]; count: number; item: RemoteItem; connection: string; t: Tokens; open(attachment: RemoteAttachment): void }) {
  if (!count) return null;
  return <View style={{ gap: 12 }}>
    <Text style={t.text.heading}>Attachments · {count}</Text>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 12 }}>{attachments.map((attachment) => <Attachment key={attachment.id} attachment={attachment} item={item} connection={connection} t={t} open={() => open(attachment)} />)}</View>
    {count > attachments.length ? <Text style={t.text.small}>Showing {attachments.length} of {count} attachments</Text> : null}
  </View>;
}
