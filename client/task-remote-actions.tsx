import { useRpc } from "@getpaseo/plugin/client";
import { Modal } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Text, View } from "react-native";
import { githubMerge, githubMergePreview, jiraDetail, jiraEdit, jiraTransition } from "../shared/connections";
import type { RemoteItem } from "../shared/task-views";
import { Button, Field, PopoverHost, Select, type Tokens } from "./ui/kit";
import { ServiceIcon } from "./task-icons";

export function RemoteAction({ item, connection, t, close, changed, back }: { item: RemoteItem; connection: string; t: Tokens; close(): void; changed(): void; back?(): void }) {
  return item.service === "github" ? <MergeForm item={item} t={t} close={close} changed={changed} back={back} /> : <JiraForm item={item} connection={connection} t={t} close={close} changed={changed} back={back} />;
}

function MergeForm({ item, t, close, changed, back }: { item: RemoteItem; t: Tokens; close(): void; changed(): void; back?(): void }) {
  const preview = useRpc(githubMergePreview), merge = useRpc(githubMerge);
  const query = useQuery({ queryKey: ["morphise", "merge-preview", item.repo, item.number], queryFn: () => preview({ repo: item.repo, number: item.number }), retry: false, refetchOnWindowFocus: false });
  const [method, setMethod] = useState<"merge" | "squash" | "rebase">("squash");
  const [confirmed, setConfirmed] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const pending = useRef(false);
  const result = query.data;
  const mutation = useMutation({ retry: false, mutationFn: () => {
    if (!result?.ok || !confirmed) throw new Error("Review and confirm this pull request first");
    if (pending.current) throw new Error("Merge request already submitted. Check the current PR.");
    pending.current = true;
    setAttempted(true);
    return merge({ repo: item.repo, number: item.number, sha: result.sha, method, confirmed: true }).finally(() => { pending.current = false; });
  }, onSuccess: (data) => { if (data.ok) changed(); } });
  const ready = result?.ok && !result.merged && result.state === "open" && !result.draft && result.mergeable === true && result.methods.includes(method);
  return <Modal open title={`Merge ${item.repo} #${item.number}`} icon={<ServiceIcon service="github" color={t.c.foreground} size={20} />} onOpenChange={(open) => { if (!open && !mutation.isPending) close(); }}><Modal.Content><PopoverHost><View style={{ gap: 12 }}>
    {back ? <Button t={t} variant="ghost" icon="ArrowLeft" label="Back to details" disabled={mutation.isPending} onPress={back} /> : null}
    {query.isPending ? <Text style={t.text.meta}>Loading current pull request…</Text> : null}
    {query.error ? <Text style={t.text.danger}>{String(query.error)}</Text> : null}{result && !result.ok ? <Text style={t.text.danger}>{result.error}</Text> : null}
    {result?.ok ? <><Text style={t.text.heading}>{result.title}</Text><Text style={t.text.body}>Repository: {item.repo}{"\n"}Base: {result.base}{"\n"}Reviewed head: {result.sha}</Text><Text style={t.text.meta}>{result.merged ? "Already merged." : result.draft ? "Draft PRs cannot be merged." : result.mergeable !== true ? "Mergeability is unavailable or conflicts exist. Check GitHub and refresh." : "GitHub branch protections remain enforced. Merge queues are not supported by this direct-merge action."}</Text><Select t={t} label="Merge method" value={method} onChange={(value) => { setMethod(value); setConfirmed(false); }} options={result.methods.map((value) => ({ value, label: value === "squash" ? "Squash and merge" : value === "rebase" ? "Rebase and merge" : "Create merge commit" }))} />
      {!attempted ? <Button t={t} checked={confirmed} label="I reviewed this PR and method" onPress={() => setConfirmed(!confirmed)} /> : null}</> : null}
    {mutation.error ? <Text style={t.text.danger}>{String(mutation.error)}</Text> : null}{mutation.data ? <Text style={mutation.data.ok ? t.text.body : t.text.danger}>{mutation.data.ok ? `Merged: ${mutation.data.sha}` : mutation.data.error}</Text> : null}
    {attempted && !mutation.data?.ok ? <Text style={t.text.meta}>No automatic retry. Check the current PR before preparing another merge; a lost response may still mean it merged.</Text> : null}
    <View style={{ flexDirection: "row", gap: 8, justifyContent: "flex-end" }}><Button t={t} label="Close" disabled={mutation.isPending} onPress={close} /><Button t={t} label="Check current PR" disabled={mutation.isPending} onPress={() => { setAttempted(false); setConfirmed(false); mutation.reset(); void query.refetch(); }} />{!attempted ? <Button t={t} variant="primary" label="Merge pull request" disabled={!ready || !confirmed || query.isFetching || mutation.isPending} onPress={() => mutation.mutate()} /> : null}</View>
  </View></PopoverHost></Modal.Content></Modal>;
}

function JiraForm({ item, connection, t, close, changed, back }: { item: RemoteItem; connection: string; t: Tokens; close(): void; changed(): void; back?(): void }) {
  const detail = useRpc(jiraDetail), edit = useRpc(jiraEdit), transition = useRpc(jiraTransition);
  const query = useQuery({ queryKey: ["morphise", "jira-detail", connection, item.key], queryFn: () => detail({ key: item.key, connection }), retry: false, refetchOnWindowFocus: false });
  const [summary, setSummary] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [replace, setReplace] = useState(false);
  const [target, setTarget] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const [attempted, setAttempted] = useState(false);
  const pending = useRef(false);
  const data = query.data;
  const mutation = useMutation({ retry: false, mutationFn: async (kind: "edit" | "transition") => {
    if (!data?.ok || !confirmed) throw new Error("Review and confirm the changes first");
    if (pending.current) throw new Error("Jira change already submitted. Check the ticket.");
    pending.current = true;
    setAttempted(true);
    try { return await (kind === "edit" ? edit({ key: item.key, connection: data.connection, updated: data.updated, summary: summary ?? data.summary, ...(replace ? { description } : {}), confirmed: true }) : transition({ key: item.key, connection: data.connection, statusId: data.statusId, transitionId: target, confirmed: true })); }
    finally { pending.current = false; }
  }, onSuccess: (result) => { if (result.ok) changed(); } });
  const blocked = data?.ok ? data.transitions.find((value) => value.id === target)?.blocked : null;
  return <Modal open title={`Edit ${item.key}`} icon={<ServiceIcon service="jira" color={t.c.foreground} size={20} />} onOpenChange={(open) => { if (!open && !mutation.isPending) close(); }}><Modal.Content><PopoverHost><View style={{ gap: 12 }}>
    {back ? <Button t={t} variant="ghost" icon="ArrowLeft" label="Back to details" disabled={mutation.isPending} onPress={back} /> : null}
    {query.isPending ? <Text style={t.text.meta}>Loading ticket and available transitions…</Text> : null}{query.error ? <Text style={t.text.danger}>{String(query.error)}</Text> : null}{data && !data.ok ? <Text style={t.text.danger}>{data.error}</Text> : null}
    {data?.ok ? <><Text style={t.text.meta}>Updated: {data.updated}. Jira is checked again before submission; a concurrent edit in the final request window cannot be prevented atomically.</Text><Field t={t} label="Summary" value={summary ?? data.summary} onChangeText={(value) => { setSummary(value); setConfirmed(false); }} maxLength={255} disabled={attempted} />
      <Text style={t.text.meta}>{data.richDescription ? "This ticket has a rich-text description. It is preserved unless you explicitly replace it below." : "The description is preserved unless replacement is selected."}</Text>
      <Button t={t} checked={replace} label="Replace the description with plain text" disabled={attempted} onPress={() => { setReplace(!replace); setConfirmed(false); }} />{replace ? <Field t={t} multiline label="Replacement description" hint="Replaces the entire existing description, including rich formatting. Blank clears it." value={description} onChangeText={(value) => { setDescription(value); setConfirmed(false); }} maxLength={20000} disabled={attempted} /> : null}
      <Select t={t} label="New status" value={target} onChange={(value) => { setTarget(value); setConfirmed(false); }} placeholder="Choose a transition" options={data.transitions.map((value) => ({ value: value.id, label: value.name }))} />
      {blocked ? <Text style={t.text.danger}>{blocked}</Text> : null}{!data.transitions.length ? <Text style={t.text.meta}>No transitions available for this ticket.</Text> : null}
      {!attempted ? <Button t={t} checked={confirmed} label="I reviewed these ticket changes" onPress={() => setConfirmed(!confirmed)} /> : null}</> : null}
    {mutation.error ? <Text style={t.text.danger}>{String(mutation.error)}</Text> : null}{mutation.data ? <Text style={mutation.data.ok ? t.text.body : t.text.danger}>{mutation.data.ok ? "Jira updated. Reload to review further changes." : mutation.data.error}</Text> : null}
    {attempted ? <Text style={t.text.meta}>Check Jira before repeating an action after a lost response. No automatic retry is performed.</Text> : null}
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, justifyContent: "flex-end" }}><Button t={t} label="Close" disabled={mutation.isPending} onPress={close} /><Button t={t} label="Reload ticket" disabled={mutation.isPending} onPress={() => { setSummary(null); setConfirmed(false); setAttempted(false); setReplace(false); setDescription(""); setTarget(""); mutation.reset(); void query.refetch(); }} />{!attempted ? <><Button t={t} label="Save ticket edits" disabled={!data?.ok || !confirmed || query.isFetching || !(summary ?? (data?.ok ? data.summary : "")).trim()} onPress={() => mutation.mutate("edit")} /><Button t={t} variant="primary" label="Apply status change" disabled={!data?.ok || !confirmed || !target || !!blocked || query.isFetching} onPress={() => mutation.mutate("transition")} /></> : null}</View>
  </View></PopoverHost></Modal.Content></Modal>;
}
