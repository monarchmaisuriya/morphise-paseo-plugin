import { openExternalUrl, useRpc } from "@getpaseo/plugin/client";
import { useMutation } from "@tanstack/react-query";
import { useState } from "react";
import { Image, Text, View } from "react-native";
import { jiraAttachmentPreview, type RemoteAttachment } from "../shared/connections";
import type { RemoteItem } from "../shared/task-views";
import { Button, Icon, type Tokens } from "./ui/kit";

function Attachment({ attachment, item, connection, t }: { attachment: RemoteAttachment; item: RemoteItem; connection: string; t: Tokens }) {
  const preview = useRpc(jiraAttachmentPreview);
  const [uri, setUri] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const mutation = useMutation({ retry: false, mutationFn: async () => {
    setError(null);
    if (item.service === "github") { setUri(attachment.url); return; }
    const result = await preview({ key: item.key, connection, attachmentId: attachment.id });
    if (!result.ok) throw new Error(result.error);
    setUri(result.uri);
  }, onError: (error) => setError(error instanceof Error ? error.message : String(error)) });
  const image = /^image\/(png|jpe?g|gif|webp|unknown)$/i.test(attachment.mimeType);
  return <View style={{ paddingVertical: 12, gap: 10, borderBottomWidth: 1, borderColor: t.c.border }}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 10 }}><Icon name={image ? "Image" : "Paperclip"} color={t.c.foregroundMuted} size={18} /><View style={{ flex: 1, minWidth: 0, gap: 3 }}><Text selectable style={t.text.body}>{attachment.name}</Text><Text style={t.text.meta}>{attachment.mimeType}{attachment.size === null ? "" : ` · ${attachment.size < 1024 ? `${attachment.size} B` : `${Math.ceil(attachment.size / 1024)} KiB`}`}</Text></View></View>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
      {image ? <Button t={t} icon="Image" label={uri ? "Hide preview" : mutation.isPending ? "Loading preview…" : "Preview image"} disabled={mutation.isPending} onPress={() => uri ? setUri(null) : mutation.mutate()} /> : null}
      <Button t={t} variant="ghost" icon="ArrowUpRight" label={`Open ${attachment.name}`} onPress={() => { setError(null); void openExternalUrl(attachment.url).catch((error) => setError(error instanceof Error ? error.message : String(error))); }} />
    </View>
    {uri ? <Image accessibilityLabel={`Preview of ${attachment.name}`} source={{ uri }} resizeMode="contain" onError={() => { setUri(null); setError(item.service === "github" ? "Image could not be displayed. Open the file in your browser; private GitHub uploads may require sign-in." : "Image could not be displayed. Retry the preview or open the file in Jira."); }} style={{ width: "100%", height: 240, backgroundColor: t.c.surface1, borderRadius: t.radius.control }} /> : null}
    {error ? <Text accessibilityRole="alert" style={t.text.danger}>{error}</Text> : null}
  </View>;
}

export function TaskAttachments({ attachments, count, item, connection, t }: { attachments: RemoteAttachment[]; count: number; item: RemoteItem; connection: string; t: Tokens }) {
  return <View style={{ gap: 6 }}><Text style={t.text.heading}>Attachments{count ? ` · ${count}` : ""}</Text>{!count ? <Text style={t.text.meta}>No attachments</Text> : <Text style={t.text.small}>{item.service === "github" ? "Uploads linked in this description. Files in comments are not included." : "Files attached to this issue. Preview images through the connected Jira account."}{count > attachments.length ? ` Showing the first ${attachments.length} of ${count}; open the original for the rest.` : ""}</Text>}{attachments.map((attachment) => <Attachment key={attachment.id} attachment={attachment} item={item} connection={connection} t={t} />)}</View>;
}
