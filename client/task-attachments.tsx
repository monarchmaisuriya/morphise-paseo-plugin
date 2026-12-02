import { openExternalUrl, useRpc } from "@getpaseo/plugin/client";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Image, Pressable, Text, View } from "react-native";
import { jiraAttachmentPreview, type RemoteAttachment } from "../shared/connections";
import type { RemoteItem } from "../shared/task-views";
import { loadAttachment } from "./attachment-queue";
import { Button, type Tokens } from "./ui/kit";

function Attachment({ attachment, item, connection, t }: { attachment: RemoteAttachment; item: RemoteItem; connection: string; t: Tokens }) {
  const preview = useRpc(jiraAttachmentPreview);
  const [displayError, setDisplayError] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  const image = /^image\/(png|jpe?g|gif|webp|unknown)$/i.test(attachment.mimeType);
  const query = useQuery({ queryKey: ["morphise", "attachment-image", item.service, item.url, connection, attachment.id, attempt], enabled: image, retry: false, refetchOnWindowFocus: false, staleTime: Infinity, gcTime: 0, queryFn: ({ signal }) => loadAttachment(signal, async () => {
    if (item.service === "github") return attachment.url;
    const result = await preview({ key: item.key, connection, attachmentId: attachment.id });
    if (!result.ok) throw new Error(result.error);
    return result.uri;
  }) });
  const error = displayError ?? (query.error instanceof Error ? query.error.message : null);
  if (!image) return <View style={{ gap: 4 }}><Pressable accessibilityRole="link" accessibilityLabel={`Open ${attachment.name}`} onPress={() => { void openExternalUrl(attachment.url).catch((error) => setDisplayError(error instanceof Error ? error.message : String(error))); }}><Text style={[t.text.body, { color: t.c.accent }]}>{attachment.name}</Text></Pressable>{displayError ? <Text accessibilityRole="alert" style={t.text.danger}>{displayError}</Text> : null}</View>;
  return <View style={{ gap: 6 }}>
    {query.data && !displayError ? <Image accessibilityLabel={`Preview of ${attachment.name}`} source={{ uri: query.data }} resizeMode="contain" onError={() => setDisplayError("Image unavailable")} style={{ width: "100%", height: 280, borderRadius: t.radius.control }} /> : query.isPending ? <View style={{ height: 280, justifyContent: "center", alignItems: "center", backgroundColor: t.c.surface1, borderRadius: t.radius.control }}><Text style={t.text.meta}>Loading image…</Text></View> : null}
    <Text selectable style={t.text.small}>{attachment.name}</Text>
    {error ? <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 }}><Text accessibilityRole="alert" style={t.text.danger}>{error}</Text><Button t={t} variant="ghost" label="Retry image" disabled={query.isFetching} onPress={() => { setDisplayError(null); setAttempt((value) => value + 1); }} /></View> : null}
  </View>;
}

export function TaskAttachments({ attachments, count, item, connection, t }: { attachments: RemoteAttachment[]; count: number; item: RemoteItem; connection: string; t: Tokens }) {
  if (!count) return null;
  return <View style={{ gap: 16 }}>{attachments.map((attachment) => <Attachment key={attachment.id} attachment={attachment} item={item} connection={connection} t={t} />)}{count > attachments.length ? <Text style={t.text.small}>Showing {attachments.length} of {count} attachments</Text> : null}</View>;
}
