// The workspace's artifacts in Activities: a card that lists them, this chat's first, and one artifact shown in place of
// the panel. The list, its live updates and the page of one artifact are Project artifacts' (client/project-artifacts, MIT, see NOTICE.md).
import { type PluginWorkspacePanelProps, useRpc, useSubscription, useTabState } from "@getpaseo/plugin/client";
import { copyText, useToast } from "@getpaseo/plugin/client/ui";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { Text, View } from "react-native";
import { z } from "zod";
import { type ArtifactRecord, listArtifactsRpc, outputInstructions, watchArtifactsSubscription } from "../shared/project-artifacts/artifacts";
import { formatElapsed } from "../shared/time-text";
import { ACTIVITIES_TEXT_STEP, FirstLine, Group, ICON, Row, TextButton } from "./activities-parts";
import { ArtifactView } from "./project-artifacts/artifacts-panel";
import { kindIcon } from "./project-artifacts/format";
import { Icon, IconButton, type Tokens, useTokens } from "./ui/kit";

type Props = Pick<PluginWorkspacePanelProps, "theme" | "layout" | "workspaceId" | "tab"> & {
  /** The chat the panel shows; null when none is open. */
  agentId: string | null;
  children(card: ReactNode): ReactNode;
};

const tabStateSchema = z.object({ selectedId: z.string().nullable() });
const ARTIFACTS_SHOWN = 5;

export function WithArtifacts({ on, ...props }: Props & { on: boolean }) {
  return on ? <Artifacts key={props.workspaceId} {...props} /> : <>{props.children(null)}</>;
}

function Artifacts({ theme, layout, workspaceId, tab, agentId, children }: Props) {
  const t = useTokens(theme, layout.compact, ACTIVITIES_TEXT_STEP);
  const toast = useToast();
  const queries = useQueryClient();
  const list = useRpc(listArtifactsRpc);
  const [state, setState] = useTabState(tab, tabStateSchema, { selectedId: null });
  const query = useQuery({ queryKey: ["artifacts", workspaceId, "workspace"], queryFn: () => list({ workspaceId, scope: "workspace" }) });
  const refresh = () => void queries.invalidateQueries({ queryKey: ["artifacts", workspaceId] });
  const watch = useSubscription(watchArtifactsSubscription, { workspaceId }, refresh);
  // Events missed while disconnected are not sent again, so the list is read each time the watch goes live.
  useEffect(() => { if (watch.status === "live") refresh(); }, [watch.status, queries, workspaceId]);
  const artifacts = query.data?.artifacts ?? [];
  const selected = artifacts.find((artifact) => artifact.id === state.selectedId);
  const copyInstructions = () => void copyText(outputInstructions()).then(() => toast.show("Instructions copied. Paste them into an agent's prompt.", { variant: "success" }), () => toast.error("Could not copy the instructions."));
  const error = query.error ? (query.error instanceof Error ? query.error.message : String(query.error)) : null;
  const card = <ArtifactsCard t={t} agentId={agentId} artifacts={query.data ? artifacts : null} projectName={query.data?.projectName ?? null} error={error} onOpen={(id) => setState({ selectedId: id })} onRefresh={refresh} onCopyInstructions={copyInstructions} />;
  return (
    <>
      {/* Kept while an artifact shows, so the way back finds the same place and the same open cards. */}
      <View style={{ flex: 1, minHeight: 0, display: selected ? "none" : "flex" }}>{children(card)}</View>
      {selected ? <ArtifactView key={selected.id} workspaceId={workspaceId} record={selected} theme={theme} compact={layout.compact} onBack={() => setState({ selectedId: null })} /> : null}
    </>
  );
}

function ArtifactsCard({ t, agentId, artifacts, projectName, error, onOpen, onRefresh, onCopyInstructions }: { t: Tokens; agentId: string | null; artifacts: readonly ArtifactRecord[] | null; projectName: string | null; error: string | null; onOpen(id: string): void; onRefresh(): void; onCopyInstructions(): void }) {
  const [all, setAll] = useState(false);
  const own = (artifacts ?? []).filter((artifact) => agentId !== null && artifact.agentId === agentId);
  const others = (artifacts ?? []).filter((artifact) => !own.includes(artifact));
  const listed = [...own, ...others];
  // This chat's own come first; other chats in this workspace wait behind "Show all".
  const first = (own.length ? own : listed).slice(0, ARTIFACTS_SHOWN);
  const shown = all ? listed : first;
  return (
    <Group t={t} icon="Package" title="Artifacts" summary={artifacts ? (own.length && others.length ? `${own.length} of ${listed.length}` : listed.length) : null} defaultOpen={error !== null || own.length > 0 || (agentId === null && listed.length > 0)}>
      {error ? <Text accessibilityRole="alert" style={t.text.danger}>Artifacts could not load: {error}</Text> : null}
      {!error && !artifacts ? <Text style={t.text.meta}>Loading…</Text> : null}
      {artifacts?.length === 0 ? <Text style={t.text.meta}>No artifacts in this workspace yet. Reports, notes, images and spreadsheets saved by its chats show up here. Chat replies that read like a document are saved too, marked "auto".</Text> : null}
      {shown.map((artifact, index) => (
        <View key={artifact.id}>
          {own.length && index === own.length ? <Text style={[t.text.meta, { paddingTop: t.space.sm }]}>Other chats in this workspace</Text> : null}
          <Row t={t} top onPress={() => onOpen(artifact.id)} label={`Open artifact ${artifact.title}`}>
            <FirstLine t={t}><Icon name={kindIcon(artifact.kind)} size={ICON} color={t.c.foregroundMuted} /></FirstLine>
            <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
              <Text numberOfLines={1} style={t.text.body}>{artifact.title}</Text>
              {own.includes(artifact) ? null : <Text numberOfLines={1} style={t.text.meta}>{[artifact.agentTitle ?? artifact.provider ?? "unknown agent", artifact.workspaceName].filter(Boolean).join(" · ")}</Text>}
            </View>
            <FirstLine t={t}><Text style={t.text.meta}>{[artifact.origin === "auto" ? "auto" : null, formatElapsed(artifact.updatedAt, new Date())].filter(Boolean).join(" · ")}</Text></FirstLine>
          </Row>
        </View>
      ))}
      <View style={{ flexDirection: "row", alignItems: "center", gap: t.space.xs }}>
        <View style={{ flex: 1 }}>
          {listed.length > first.length ? <TextButton t={t} icon={all ? "ChevronUp" : "ChevronDown"} label={all ? "Show fewer artifacts" : `Show all ${listed.length} artifacts`} onPress={() => setAll(!all)} /> : null}
          {artifacts?.length === 0 ? <TextButton t={t} icon="ClipboardCopy" label="Copy output instructions" accessibilityLabel="Copy output instructions for agents" onPress={onCopyInstructions} /> : null}
        </View>
        {artifacts?.length === 0 ? null : <IconButton t={t} size="sm" icon="ClipboardCopy" label="Copy output instructions for agents" onPress={onCopyInstructions} />}
        <IconButton t={t} size="sm" icon="RefreshCw" label="Refresh artifacts" onPress={onRefresh} />
      </View>
    </Group>
  );
}
