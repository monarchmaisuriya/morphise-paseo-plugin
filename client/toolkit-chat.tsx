import { type PluginClientContext, type PluginComposerPillPopoverProps, useAgent, useRpc } from "@getpaseo/plugin/client";
import { ComposerPill, useToast } from "@getpaseo/plugin/client/ui";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { Platform, ScrollView, Text, View } from "react-native";
import { workspaceQuestions } from "../shared/workspace-questions";
import { Button, useTokens } from "./ui/kit";
import { Row } from "./activities-parts";
import { currentPrefs, usePrefs } from "./polish/prefs";
import { archiveAndNew } from "./polish/web/archive-new";

export function registerToolkitChat(client: PluginClientContext) {
  function QuestionChoices({ agentId, workspaceId, host, theme, layout, close }: PluginComposerPillPopoverProps) {
    const t = useTokens(theme, layout.compact);
    const toast = useToast();
    const rpc = useRpc(workspaceQuestions);
    const suggested = useQuery({ queryKey: ["morphise-workspace-questions", host.id, workspaceId], queryFn: () => rpc({ workspaceId }), retry: false, gcTime: 0, refetchOnWindowFocus: false });
    const insert = async (question: string) => {
      try {
        const [composer] = client.composers({ agentId });
        if (!composer) throw new Error("Open this chat before adding a question.");
        composer.insertText(question);
        close();
        await composer.focus();
      } catch (error) { toast.error(String(error)); }
    };
    return <View style={{ padding: t.inset, gap: t.space.sm }}>
      <Text style={t.text.heading}>Workspace questions</Text>
      <Text style={t.text.meta}>Pick a question to add it to your draft.</Text>
      {suggested.isPending ? <Text style={t.text.meta}>Reading recent workspace chats…</Text> : suggested.isError ? <Button t={t} label="Could not read questions. Try again" onPress={() => void suggested.refetch()} /> : <>
        {suggested.data.incomplete ? <Text style={t.text.meta}>Some older or unreadable messages were left out.</Text> : null}
        {suggested.data.questions.length ? <ScrollView style={{ maxHeight: 260 }} keyboardShouldPersistTaps="handled">{suggested.data.questions.map((question) => <Row key={question} t={t} label={`Insert: ${question}`} onPress={() => void insert(question)}><Text style={[t.text.body, { flex: 1 }]}>{question}</Text></Row>)}</ScrollView> : <Text style={t.text.meta}>No reusable questions in recent workspace history.</Text>}
      </>}
    </View>;
  }

  function ArchiveConfirm({ agentId, workspaceId, theme, layout, close }: PluginComposerPillPopoverProps) {
    const t = useTokens(theme, layout.compact);
    const toast = useToast();
    const [busy, setBusy] = useState(false);
    const idle = useAgent(agentId, (agent) => agent.status === "idle" && !agent.requiresAttention);
    const run = async () => {
      if (busy || !idle) return;
      setBusy(true);
      const selected = () => {
        const state = client.workspaceLayout(workspaceId).get();
        return currentPrefs().archiveAndNew === true && state.tabs.some((tab) => tab.id === state.focusedTabId && tab.panelId === "paseo/agent" && tab.params.agentId === agentId);
      };
      try {
        const [composer] = client.composers({ agentId });
        if (!composer) throw new Error("The chat composer is unavailable.");
        close();
        await archiveAndNew(composer, selected);
      } catch (error) { toast.error(String(error)); }
      finally { setBusy(false); }
    };
    return <View style={{ padding: t.inset, gap: t.space.sm }}><Text style={t.text.heading}>Archive this chat and start a fresh draft?</Text><Text style={t.text.meta}>{idle ? "Paseo keeps the archived chat. The new draft uses this chat’s provider and model." : "This chat is no longer idle."}</Text><Button t={t} label="Archive & new" disabled={busy || !idle} onPress={() => void run()} /><Button t={t} label="Cancel" disabled={busy} onPress={close} /></View>;
  }

  const stopQuestions = client.addComposerPillItem({ id: "workspace-questions", title: "Workspace questions", Component: ({ workspaceId, agentId, openPopover }) => usePrefs().workspaceQuestions && workspaceId && agentId ? <ComposerPill icon="MessageCircleQuestionMark" label="Questions" title="Workspace questions" onPress={() => openPopover(QuestionChoices)} /> : null });
  const stopArchive = client.addComposerPillItem({ id: "archive-and-new", title: "Archive & new", Component: ({ agentId, openPopover }) => {
    const prefs = usePrefs();
    const idle = useAgent(agentId, (agent) => agent.status === "idle" && !agent.requiresAttention);
    return Platform.OS === "web" && prefs.archiveAndNew && idle ? <ComposerPill icon="Archive" label="Archive & new" title="Archive & new" onPress={() => openPopover(ArchiveConfirm)} /> : null;
  } });
  return () => { stopArchive(); stopQuestions(); };
}
