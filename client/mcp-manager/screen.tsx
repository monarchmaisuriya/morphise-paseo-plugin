import { type PluginScreenProps, useRpc } from "@getpaseo/plugin/client";
import { SettingsCard, SettingsInput, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { type ReactNode, useRef, useState } from "react";
import { ScrollView, Switch, Text, View } from "react-native";
import { deleteLegacyMcp, deleteMcpConfig, moveLegacyMcps, readMcpConfig, saveMcpConfig, toggleMcpConfig, type McpMoveResult, type McpNativeServer, type McpOverview, type McpProviderConfig, type McpSaveInput, type McpSource, type McpTransport } from "../../shared/mcp-config";
import { Button, Field, Segmented, type Tokens, useTokens } from "../ui/kit";

type SecretRow = { id: number; key: string; value: string | null };
type EditorTarget = { provider: McpProviderConfig; source: McpSource | null; server: McpNativeServer | null };
const transportLabels: Record<McpNativeServer["transport"], string> = { stdio: "Local process", http: "HTTP", sse: "SSE", unknown: "Unrecognized" };
const scopeLabels: Record<McpSource["scope"], string> = { user: "User", project: "Project", local: "Private to project" };
const stateLabels: Partial<Record<McpSource["state"], string>> = {
  absent: "No file yet. Adding a server creates it.",
  invalid: "Could not parse; not editable.",
  "too-large": "File is larger than 8 MiB; not editable here.",
  unreadable: "File could not be read; not editable.",
};
const actionRow = { flexDirection: "row" as const, flexWrap: "wrap" as const, alignItems: "center" as const, gap: 8 };
const fallbackError = "The change was not saved. Refresh and try again.";

function errorText(error: unknown): string {
  // Server errors are already written for this screen; anything else is replaced.
  return error instanceof Error && error.message && error.message.length <= 300 && !error.message.includes("/") ? error.message : fallbackError;
}

function SecretFields({ t, title, rows, disabled, onChange }: { t: Tokens; title: string; rows: SecretRow[]; disabled: boolean; onChange(rows: SecretRow[]): void }) {
  const nextId = useRef(Math.max(0, ...rows.map((row) => row.id)) + 1);
  return <View style={{ gap: 8 }}>
    <Text style={t.text.heading}>{title}</Text>
    {rows.map((row) => <View key={row.id} style={{ gap: 8 }}>
      <View style={actionRow}>
        <Field t={t} grow plain label={`${title} key`} value={row.key} disabled={disabled || row.value === null} onChangeText={(key) => onChange(rows.map((item) => item.id === row.id ? { ...item, key } : item))} />
        <Button t={t} label="Remove" accessibilityLabel={`Remove ${title.toLowerCase()} key ${row.key || "new key"}`} disabled={disabled} onPress={() => onChange(rows.filter((item) => item.id !== row.id))} />
      </View>
      <SettingsCard><SettingsInput label={`Value for ${row.key || "new key"}`} initialValue={row.value ?? ""} secureTextEntry disabled={disabled} placeholder={row.value === null ? "Saved value" : "Enter value"} hint={row.value === null ? "Saved value kept until you type a replacement" : "Replacement value (empty is allowed)"} onChangeText={(value) => onChange(rows.map((item) => item.id === row.id ? { ...item, value: item.value === null && value === "" ? null : value } : item))} /></SettingsCard>
      {row.value === null ? <Button t={t} variant="ghost" label="Replace with empty value" disabled={disabled} onPress={() => onChange(rows.map((item) => item.id === row.id ? { ...item, value: "" } : item))} /> : null}
    </View>)}
    <View style={{ alignSelf: "flex-start" }}><Button t={t} icon="Plus" label={title === "Headers" ? "Add header" : "Add environment variable"} disabled={disabled || rows.length >= 50} onPress={() => onChange([...rows, { id: nextId.current++, key: "", value: "" }])} /></View>
  </View>;
}

function McpEditor({ t, target, busy, error, onSave, onCancel }: { t: Tokens; target: EditorTarget; busy: boolean; error: unknown; onSave(value: McpSaveInput): void; onCancel(): void }) {
  const { provider, server } = target;
  const writableSources = provider.sources.filter((item) => item.writable);
  const [sourceId, setSourceId] = useState(target.source?.id ?? writableSources[0]?.id ?? "");
  const source = provider.sources.find((item) => item.id === sourceId) ?? null;
  const [name, setName] = useState(server?.name ?? "");
  const [transport, setTransport] = useState<McpTransport>(server && server.transport !== "unknown" ? server.transport : provider.transports[0] ?? "stdio");
  const [command, setCommand] = useState(server?.command ?? "");
  const [args, setArgs] = useState(() => (server?.args ?? []).map((value, id) => ({ id, value })));
  const nextArgumentId = useRef(args.length);
  const [url, setUrl] = useState(server?.url ?? "");
  const [env, setEnv] = useState<SecretRow[]>((server?.envKeys ?? []).map((key, id) => ({ id, key, value: null })));
  const [headers, setHeaders] = useState<SecretRow[]>((server?.headerKeys ?? []).map((key, id) => ({ id, key, value: null })));
  const [validation, setValidation] = useState<string | null>(null);
  const submit = () => {
    const rows = transport === "stdio" ? env : headers;
    const argumentValues = args.map((arg) => arg.value);
    if (!source) return setValidation("Choose a configuration file");
    if (!name.trim()) return setValidation("Enter a server name");
    if (name !== server?.name && source.servers.some((item) => item.name === name)) return setValidation("A server with this name already exists in this file");
    if (new Set(rows.map((row) => transport === "stdio" ? row.key : row.key.toLowerCase())).size !== rows.length) return setValidation("Use each key only once (header keys are case-insensitive)");
    if (transport === "stdio" && rows.some((row) => !/^[A-Za-z_][A-Za-z0-9_]*$/.test(row.key))) return setValidation("Environment variable keys must start with a letter or underscore and contain only letters, numbers or underscores");
    if (transport !== "stdio" && rows.some((row) => !/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(row.key))) return setValidation("Header keys must be valid HTTP names without spaces or colons");
    if (transport === "stdio" && !command.trim()) return setValidation("Enter a command");
    if (transport !== "stdio" && !url.trim()) return setValidation("Enter a server URL");
    const connectionChanged = server && (transport !== server.transport || (transport === "stdio" ? command !== server.command || JSON.stringify(argumentValues) !== JSON.stringify(server.args) : url !== server.url));
    if (connectionChanged && rows.some((row) => row.value === null)) return setValidation("Changing connection details requires replacing or removing saved values.");
    setValidation(null);
    onSave({
      provider: provider.id, sourceId: source.id, revision: source.revision, ...(server ? { originalName: server.name } : {}), name,
      server: {
        transport, command: transport === "stdio" ? command : "", args: transport === "stdio" ? argumentValues : [], url: transport === "stdio" ? "" : url,
        env: transport === "stdio" ? Object.fromEntries(env.map((row) => [row.key, row.value])) : {},
        headers: transport === "stdio" ? {} : Object.fromEntries(headers.map((row) => [row.key, row.value])),
      },
    });
  };
  return <View style={{ gap: 16, padding: t.inset, borderWidth: 1, borderColor: t.c.border, borderRadius: t.radius.panel }}>
    <Text style={t.text.heading}>{server ? `Edit ${server.name}` : `Add server to ${provider.label}`}</Text>
    {server ? <Text style={t.text.meta}>File: {source?.label}</Text> : <View style={{ gap: 8 }}>
      <Text style={t.text.label}>Configuration file</Text>
      <SettingsCard>{writableSources.map((item) => <SettingsSwitch key={item.id} label={item.label} hint={scopeLabels[item.scope]} value={item.id === sourceId} disabled={busy} onValueChange={(checked) => { if (checked) setSourceId(item.id); }} />)}</SettingsCard>
    </View>}
    <Field t={t} label="Server name" plain value={name} onChangeText={setName} disabled={busy} maxLength={128} />
    {provider.transports.length > 1 ? <View style={{ gap: 8 }}><Text style={t.text.label}>Transport</Text><Segmented t={t} label="Transport" value={transport} onChange={(next) => { if (!busy) setTransport(next); }} options={provider.transports.map((value) => ({ value, label: transportLabels[value] }))} /></View> : null}
    {server?.extraKeys.length ? <Text style={t.text.meta}>Also set in the file and kept unchanged: {server.extraKeys.join(", ")}</Text> : null}
    <Text style={t.text.meta}>Put credentials in environment variables or headers, not command arguments or URL. Values such as ${"{"}TOKEN{"}"} are written as typed.</Text>
    {transport === "stdio" ? <>
      <Field t={t} label="Command" plain value={command} onChangeText={setCommand} disabled={busy} maxLength={4096} />
      <View style={{ gap: 8 }}>
        <Text style={t.text.heading}>Arguments</Text>
        {args.map((arg, index) => <View key={arg.id} style={{ gap: 8 }}>
          <Field t={t} label={`Argument ${index + 1}`} plain multiline value={arg.value} maxLength={4096} onChangeText={(value) => setArgs(args.map((item) => item.id === arg.id ? { ...item, value } : item))} disabled={busy} />
          <View style={{ alignSelf: "flex-start" }}><Button t={t} label={`Remove argument ${index + 1}`} disabled={busy} onPress={() => setArgs(args.filter((item) => item.id !== arg.id))} /></View>
        </View>)}
        <View style={{ alignSelf: "flex-start" }}><Button t={t} label="Add argument" icon="Plus" disabled={busy || args.length >= 100} onPress={() => setArgs([...args, { id: nextArgumentId.current++, value: "" }])} /></View>
      </View>
      <SecretFields key="env" t={t} title="Environment variables" rows={env} disabled={busy} onChange={setEnv} />
    </> : <>
      <Field t={t} label="Server URL" plain value={url} onChangeText={setUrl} disabled={busy} maxLength={2048} />
      <SecretFields key="headers" t={t} title="Headers" rows={headers} disabled={busy} onChange={setHeaders} />
    </>}
    {validation ? <Text accessibilityRole="alert" style={t.text.danger}>{validation}</Text> : null}
    {error ? <Text accessibilityRole="alert" style={t.text.danger}>{errorText(error)}</Text> : null}
    <View style={actionRow}><Button t={t} variant="primary" label={busy ? "Saving..." : "Save changes"} disabled={busy} onPress={submit} /><Button t={t} variant="ghost" label="Cancel" disabled={busy} onPress={onCancel} /></View>
  </View>;
}

function ServerRow({ t, provider, source, server, locked, editing, onEdit, onDelete, onToggle, editor }: { t: Tokens; provider: McpProviderConfig; source: McpSource; server: McpNativeServer; locked: boolean; editing: boolean; onEdit(): void; onDelete(): void; onToggle(enabled: boolean): void; editor: ReactNode }) {
  const [confirm, setConfirm] = useState(false);
  const detail = server.transport === "stdio" ? [server.command, ...server.args].join(" ") : server.url;
  const keys = [...server.envKeys, ...server.headerKeys];
  return <View style={{ gap: 8, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: t.c.border }}>
    <View style={actionRow}>
      <View style={{ flex: 1, minWidth: 160, gap: 4 }}>
        <Text numberOfLines={2} style={t.text.body}>{server.name}</Text>
        <Text style={t.text.meta}>{transportLabels[server.transport]}{server.enabled === false ? " · Off" : ""}</Text>
        {detail ? <Text selectable numberOfLines={2} style={t.text.meta}>{detail}</Text> : null}
        {keys.length ? <Text style={t.text.meta}>Keys: {keys.join(", ")}</Text> : null}
      </View>
      {server.canToggle ? <Switch accessibilityLabel={`${server.name} on`} value={server.enabled !== false} disabled={locked} onValueChange={onToggle} /> : null}
      {server.editable ? <Button t={t} label="Edit" accessibilityLabel={`Edit ${server.name} in ${provider.label}`} disabled={locked} onPress={onEdit} /> : null}
      {source.writable ? <Button t={t} label="Delete" accessibilityLabel={`Delete ${server.name} from ${provider.label}`} disabled={locked} onPress={() => setConfirm(true)} /> : null}
    </View>
    {source.writable && !server.editable ? <Text style={t.text.meta}>Uses settings this screen cannot edit. Change it in the file directly.</Text> : null}
    {confirm ? <View style={{ gap: 8 }}>
      <Text style={t.text.body}>Delete {server.name} from {source.label}?</Text>
      <Text style={t.text.meta}>A backup of the file is saved first.</Text>
      <View style={actionRow}><Button t={t} variant="danger" label={`Delete ${server.name}`} disabled={locked} onPress={() => { setConfirm(false); onDelete(); }} /><Button t={t} label="Cancel" onPress={() => setConfirm(false)} /></View>
    </View> : null}
    {editing ? editor : null}
  </View>;
}

function MoveResults({ t, result }: { t: Tokens; result: McpMoveResult }) {
  return <View accessibilityLiveRegion="polite" style={{ gap: 4 }}>
    {result.results.map((item, index) => <Text key={index} style={item.moved ? t.text.meta : t.text.danger}>{item.server} to {item.provider}: {item.moved ? "Moved. " : "Skipped. "}{item.reason}</Text>)}
  </View>;
}

function MoveBanner({ t, legacy, busy, error, onMove, onDelete }: { t: Tokens; legacy: NonNullable<McpOverview["legacy"]>; busy: boolean; error: unknown; onMove(): void; onDelete(id: string): void }) {
  return <View style={{ gap: 8, padding: t.inset, borderWidth: 1, borderColor: t.c.border, borderRadius: t.radius.panel }}>
    <Text style={t.text.heading}>Servers saved by an earlier Morphise version</Text>
    <Text style={t.text.meta}>Morphise still adds these to new chats. Moving writes each one into its providers' user configuration file (credentials are stored there as plain text, like the provider's own servers). Providers that cannot take a server keep getting it from Morphise.</Text>
    {legacy.servers.map((server) => <View key={server.id} style={actionRow}>
      <Text style={{ ...t.text.meta, flexShrink: 1 }}>{server.name}: {server.providers.length ? server.providers.join(", ") : "Not assigned to any provider"}</Text>
      {server.providers.length ? null : <Button t={t} variant="danger" label="Delete" accessibilityLabel={`Delete saved server ${server.name}`} disabled={busy} onPress={() => onDelete(server.id)} />}
    </View>)}
    {legacy.servers.some((server) => server.providers.length) ? <View style={{ alignSelf: "flex-start" }}><Button t={t} variant="primary" label={busy ? "Moving..." : "Move into provider files"} disabled={busy} onPress={onMove} /></View> : null}
    {error ? <Text accessibilityRole="alert" style={t.text.danger}>{errorText(error)}</Text> : null}
  </View>;
}

function ProviderGroup({ t, provider, locked, editor, renderEditor, onAdd, onEdit, onDelete, onToggle }: { t: Tokens; provider: McpProviderConfig; locked: boolean; editor: EditorTarget | null; renderEditor(): ReactNode; onAdd(): void; onEdit(source: McpSource, server: McpNativeServer): void; onDelete(source: McpSource, server: McpNativeServer): void; onToggle(source: McpSource, server: McpNativeServer, enabled: boolean): void }) {
  const count = provider.sources.reduce((total, source) => total + source.servers.length, 0);
  const canAdd = provider.supported && provider.sources.some((source) => source.writable);
  return <View style={{ gap: 8 }}>
    <View style={{ ...actionRow, justifyContent: "space-between" }}>
      <View style={{ flexShrink: 1, gap: 2 }}>
        <Text style={t.text.heading}>{provider.label}</Text>
        <Text style={t.text.meta}>{provider.supported ? `${count} ${count === 1 ? "server" : "servers"}` : "Not managed"}{provider.available ? "" : " · Provider unavailable"}</Text>
      </View>
      {canAdd ? <Button t={t} icon="Plus" label="Add server" accessibilityLabel={`Add server to ${provider.label}`} disabled={locked} onPress={onAdd} /> : null}
    </View>
    {provider.notices.map((notice, index) => <Text key={index} style={t.text.meta}>{notice}</Text>)}
    {editor && editor.provider.id === provider.id && !editor.server ? renderEditor() : null}
    {provider.sources.map((source) => <View key={source.id} style={{ gap: 4, paddingLeft: t.space.sm }}>
      <Text selectable style={t.text.label}>{source.label} · {scopeLabels[source.scope]}{source.writable ? "" : " · Read-only"}</Text>
      {stateLabels[source.state] ? <Text style={source.state === "absent" ? t.text.meta : t.text.danger}>{stateLabels[source.state]}</Text> : null}
      {source.state === "ok" && !source.servers.length ? <Text style={t.text.meta}>No servers in this file.</Text> : null}
      {source.servers.map((server) => <ServerRow key={server.name} t={t} provider={provider} source={source} server={server} locked={locked}
        editing={editor?.provider.id === provider.id && editor.source?.id === source.id && editor.server?.name === server.name} editor={renderEditor()}
        onEdit={() => onEdit(source, server)} onDelete={() => onDelete(source, server)} onToggle={(enabled) => onToggle(source, server, enabled)} />)}
    </View>)}
  </View>;
}

function McpManagerBody({ theme, layout, host }: PluginScreenProps) {
  const t = useTokens(theme, layout.compact);
  const deleteLegacy = useRpc(deleteLegacyMcp);
  const read = useRpc(readMcpConfig), save = useRpc(saveMcpConfig), remove = useRpc(deleteMcpConfig), toggle = useRpc(toggleMcpConfig), move = useRpc(moveLegacyMcps);
  const cache = useQueryClient();
  const queryKey = ["morphise", "mcp-config", host.id];
  const overview = useQuery({ queryKey, queryFn: () => read({}), retry: false, staleTime: Infinity, refetchOnWindowFocus: false, refetchOnReconnect: false });
  const [editor, setEditor] = useState<EditorTarget | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const refresh = () => cache.invalidateQueries({ queryKey });
  const done = (message: string) => (result: { notice?: string }) => { setNotice(result.notice ?? message); setEditor(null); void refresh(); };
  const saving = useMutation({ mutationFn: save, retry: false, onSuccess: done("Server saved. A backup of the previous file was kept.") });
  const changing = useMutation({ mutationFn: (action: () => Promise<{ notice?: string }>) => action(), retry: false, onSuccess: done("Change saved. A backup of the previous file was kept.") });
  const moving = useMutation({ mutationFn: move, retry: false, onSettled: () => { void refresh(); } });
  const busy = saving.isPending || changing.isPending || moving.isPending;
  const locked = busy || overview.isFetching || editor !== null;
  const start = (target: EditorTarget) => { saving.reset(); changing.reset(); setNotice(null); setEditor(target); };
  const renderEditor = () => editor ? <McpEditor key={`${editor.provider.id}:${editor.source?.id}:${editor.server?.name}`} t={t} target={editor} busy={saving.isPending} error={saving.error} onSave={(value) => { if (!saving.isPending) saving.mutate(value); }} onCancel={() => setEditor(null)} /> : null;
  const data = overview.data;
  return <ScrollView style={{ flex: 1, backgroundColor: t.c.surface0 }} contentContainerStyle={{ padding: t.inset, alignItems: "center" }} keyboardShouldPersistTaps="handled">
    <View style={{ width: "100%", maxWidth: 720, gap: 16 }}>
      <View style={{ ...actionRow, justifyContent: "space-between" }}>
        <Text style={{ ...t.text.meta, flexShrink: 1 }}>Servers each provider loads from its own configuration files. Changes apply to chats started afterwards.</Text>
        <Button t={t} variant="ghost" label={overview.isFetching ? "Refreshing..." : "Refresh"} icon="RotateCcw" disabled={locked} onPress={() => { setNotice(null); changing.reset(); moving.reset(); void overview.refetch(); }} />
      </View>
      {data ? <Text style={t.text.meta}>Every change saves a backup of the file in {data.backupDirectory}. A provider that is running may rewrite its own file; if it does, refresh and try again.</Text> : null}
      {overview.isPending ? <Text style={t.text.meta}>Loading MCP servers...</Text> : null}
      {overview.isError ? <Text accessibilityRole="alert" style={t.text.danger}>{data ? "Unable to refresh. Showing the last loaded list." : "Unable to load MCP servers. Use Refresh to try again."}</Text> : null}
      {notice ? <Text accessibilityLiveRegion="polite" style={t.text.meta}>{notice}</Text> : null}
      {changing.isError ? <Text accessibilityRole="alert" style={t.text.danger}>{errorText(changing.error)}</Text> : null}
      {data?.legacy ? <MoveBanner t={t} legacy={data.legacy} busy={moving.isPending} error={moving.error} onMove={() => { if (!busy && data.legacy) moving.mutate({ revision: data.legacy.revision }); }} onDelete={(id) => { if (!busy && data.legacy) { const revision = data.legacy.revision; changing.mutate(() => deleteLegacy({ id, revision })); } }} /> : null}
      {moving.data ? <MoveResults t={t} result={moving.data} /> : null}
      {data?.notices.map((item, index) => <Text key={index} style={t.text.meta}>{item}</Text>)}
      {data && !data.providers.length ? <Text style={t.text.meta}>No providers are connected to this host.</Text> : null}
      {data?.providers.map((provider) => <ProviderGroup key={provider.id} t={t} provider={provider} locked={locked} editor={editor} renderEditor={renderEditor}
        onAdd={() => start({ provider, source: null, server: null })}
        onEdit={(source, server) => start({ provider, source, server })}
        onDelete={(source, server) => changing.mutate(() => remove({ provider: provider.id, sourceId: source.id, revision: source.revision, name: server.name }))}
        onToggle={(source, server, enabled) => changing.mutate(() => toggle({ provider: provider.id, sourceId: source.id, revision: source.toggleRevision, name: server.name, enabled }))} />)}
    </View>
  </ScrollView>;
}

export function McpManagerScreen(props: PluginScreenProps) {
  return <McpManagerBody key={props.host.id} {...props} />;
}
