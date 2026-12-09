import { type PluginScreenProps, useRpc } from "@getpaseo/plugin/client";
import { SettingsCard, SettingsInput, SettingsSwitch } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { ScrollView, Text, View } from "react-native";
import { deleteMcp, listMcps, listMcpProviders, mcpSaveSchema, mcpUrl, saveMcp, type McpList, type McpProvider, type McpSave, type McpServerView } from "../../shared/mcp-manager";
import { Button, Field, Segmented, type Tokens, useTokens } from "../ui/kit";
import { McpInventoryDashboard } from "./dashboard";

type SecretRow = { id: number; key: string; value: string | null };
type EditorSnapshot = { server: McpServerView | null; revision: string };
const transportLabels = { stdio: "Local process", http: "HTTP", sse: "SSE" };
const actionRow = { flexDirection: "row" as const, flexWrap: "wrap" as const, alignItems: "center" as const, gap: 8 };
const safeErrors = new Set([
  "MCP server configuration is invalid.",
  "MCP server exceeds the size limit.",
  "MCP server count exceeds the limit.",
  "MCP server names and identifiers must be unique.",
  "A retained MCP value no longer exists.",
  "MCP configuration changed elsewhere. Reload and try again.",
  "MCP server no longer exists.",
  "Connection details changed. Replace or remove saved values before saving.",
  "A selected provider is unavailable. Refresh providers before enabling this server.",
  "MCP storage operation failed.",
  "MCP configuration has an active or interrupted update. See README lock recovery before retrying.",
]);

function safeError(error: unknown, fallback: string) {
  return error instanceof Error && safeErrors.has(error.message) ? error.message : fallback;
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

function McpEditor({ t, snapshot, existingNames, providers, providersReady, busy, error, onSave, onCancel }: { t: Tokens; snapshot: EditorSnapshot; existingNames: string[]; providers: McpProvider[]; providersReady: boolean; busy: boolean; error: unknown; onSave(value: McpSave): void; onCancel(): void }) {
  const server = snapshot.server;
  const [name, setName] = useState(server?.name ?? "");
  const [enabled, setEnabled] = useState(server?.enabled ?? false);
  const [selectedProviders, setProviders] = useState(server?.providers ?? []);
  const [transport, setTransport] = useState<McpSave["transport"]>(server?.transport ?? "stdio");
  const [command, setCommand] = useState(server?.command ?? "");
  const [args, setArgs] = useState(() => (server?.args ?? []).map((value, id) => ({ id, value })));
  const nextArgumentId = useRef(args.length);
  const [url, setUrl] = useState(server?.url ?? "");
  const [env, setEnv] = useState<SecretRow[]>((server?.envKeys ?? []).map((key, id) => ({ id, key, value: null })));
  const [headers, setHeaders] = useState<SecretRow[]>((server?.headerKeys ?? []).map((key, id) => ({ id, key, value: null })));
  const [validation, setValidation] = useState<string | null>(null);
  const choices = [...providers, ...selectedProviders.filter((id) => !providers.some((provider) => provider.id === id)).map((id) => ({ id, label: id, available: false, support: "unknown" as const }))];
  const changeTransport = (next: McpSave["transport"]) => {
    if (busy || next === transport) return;
    setTransport(next);
  };
  const submit = () => {
    const rows = transport === "stdio" ? env : headers;
    const argumentValues = args.map((arg) => arg.value);
    if (enabled && selectedProviders.length === 0) return setValidation("Choose at least one provider before enabling this server");
    if (name !== server?.name && existingNames.includes(name)) return setValidation("Choose a unique server name");
    if (new Set(rows.map((row) => transport === "stdio" ? row.key : row.key.toLowerCase())).size !== rows.length) return setValidation("Use each key only once (header keys are case-insensitive)");
    if (transport === "stdio" && rows.some((row) => !/^[A-Za-z_][A-Za-z0-9_]*$/.test(row.key))) return setValidation("Environment variable keys must start with a letter or underscore and contain only letters, numbers or underscores");
    if (transport !== "stdio" && rows.some((row) => !/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(row.key))) return setValidation("Header keys must be valid HTTP names without spaces or colons");
    if (transport === "stdio" && (command.includes("\0") || argumentValues.some((arg) => arg.includes("\0")))) return setValidation("Command and arguments cannot contain null characters");
    const connectionChanged = server && (transport !== server.transport || (transport === "stdio" ? command !== server.command || JSON.stringify(argumentValues) !== JSON.stringify(server.args) : url !== server.url));
    if (connectionChanged && rows.some((row) => row.value === null)) return setValidation("Changing connection details requires replacing or removing saved values.");
    if (transport !== "stdio" && !mcpUrl.safeParse(url).success) return setValidation("Use HTTPS (or loopback HTTP), without credentials, query or fragment");
    const result = mcpSaveSchema.safeParse({
      ...(server ? { id: server.id } : {}), revision: snapshot.revision, name, enabled, providers: selectedProviders, transport,
      command: transport === "stdio" ? command : "", args: transport === "stdio" ? argumentValues : [], url: transport === "stdio" ? "" : url,
      env: transport === "stdio" ? Object.fromEntries(env.map((row) => [row.key, row.value])) : {},
      headers: transport === "stdio" ? {} : Object.fromEntries(headers.map((row) => [row.key, row.value])),
    });
    if (!result.success) return setValidation(result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`).join("\n"));
    if (transport === "stdio" && !command.trim()) return setValidation("Enter a command");
    setValidation(null);
    onSave(result.data);
  };
  return <View style={{ gap: 16, padding: t.inset, borderWidth: 1, borderColor: t.c.border, borderRadius: t.radius.panel }}>
    <Text style={t.text.heading}>{server ? `Edit ${server.name}` : "Add server"}</Text>
    <Field t={t} label="Server name" plain value={name} onChangeText={setName} disabled={busy} maxLength={64} hint="Start with a letter; use letters, numbers, hyphens or underscores" />
    <SettingsCard><SettingsSwitch label="Enabled" value={enabled} onValueChange={setEnabled} disabled={busy} /></SettingsCard>
    <View style={{ gap: 8 }}>
      <Text style={t.text.heading}>Providers</Text>
      {!providersReady ? <Text style={t.text.meta}>Provider list unavailable. Refresh after closing this editor.</Text> : null}
      {choices.length ? <SettingsCard>{choices.map((provider) => <SettingsSwitch key={provider.id} label={provider.label} hint={!provider.available ? "Unavailable" : provider.support === "unknown" ? "Compatibility unknown" : provider.support === "unsupported" ? "Not supported" : "MCP available; transport support varies"} value={selectedProviders.includes(provider.id)} disabled={busy || (!selectedProviders.includes(provider.id) && (!provider.available || provider.support === "unsupported"))} onValueChange={(checked) => setProviders(checked ? [...selectedProviders, provider.id] : selectedProviders.filter((id) => id !== provider.id))} />)}</SettingsCard> : <Text style={t.text.meta}>No providers available</Text>}
      {selectedProviders.length === 0 ? <Text style={t.text.meta}>No providers assigned</Text> : null}
    </View>
    <View style={{ gap: 8 }}><Text style={t.text.label}>Transport</Text><Segmented t={t} label="Transport" value={transport} onChange={changeTransport} options={[{ value: "stdio", label: "Local process" }, { value: "http", label: "HTTP" }, { value: "sse", label: "SSE" }]} /></View>
    <Text style={t.text.meta}>Changing connection details requires replacing or removing saved values.</Text>
    <Text style={t.text.meta}>Put credentials in environment variables or headers, not command arguments or URL.</Text>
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
      <SecretFields key={`env:${transport}`} t={t} title="Environment variables" rows={env} disabled={busy} onChange={setEnv} />
    </> : <>
      <Field t={t} label="Server URL" plain value={url} onChangeText={setUrl} disabled={busy} maxLength={2048} hint="HTTPS or loopback HTTP; no credentials, query or fragment" />
      <SecretFields key={`headers:${transport}`} t={t} title="Headers" rows={headers} disabled={busy} onChange={setHeaders} />
    </>}
    {validation ? <Text accessibilityRole="alert" style={t.text.danger}>{validation}</Text> : null}
    {error ? <Text accessibilityRole="alert" style={t.text.danger}>{safeError(error, "Unable to save server. Your changes are kept. If the configuration changed elsewhere, cancel and refresh before editing again.")}</Text> : null}
    <View style={actionRow}><Button t={t} variant="primary" label={busy ? "Saving..." : "Save changes"} disabled={busy} onPress={submit} /><Button t={t} variant="ghost" label="Cancel" disabled={busy} onPress={onCancel} /></View>
  </View>;
}

function McpManagerBody({ theme, layout, host }: PluginScreenProps) {
  const t = useTokens(theme, layout.compact);
  const readList = useRpc(listMcps);
  const readProviders = useRpc(listMcpProviders);
  const save = useRpc(saveMcp);
  const remove = useRpc(deleteMcp);
  const cache = useQueryClient();
  const queryKey = ["morphise", "mcp-manager", host.id];
  const list = useQuery({ queryKey, queryFn: () => readList({}), retry: false, staleTime: Infinity, refetchOnWindowFocus: false, refetchOnReconnect: false });
  const providers = useQuery({ queryKey: [...queryKey, "providers"], queryFn: () => readProviders({}), retry: false, staleTime: Infinity, refetchOnWindowFocus: false, refetchOnReconnect: false });
  const [editor, setEditor] = useState<EditorSnapshot | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const pending = useRef(false);
  const acceptList = (value: McpList) => cache.setQueryData(queryKey, value);
  const saving = useMutation({ mutationFn: (value: McpSave) => save(value), retry: false, onSuccess: (value) => { acceptList(value); setEditor(null); setNotice("Server saved"); }, onSettled: () => { pending.current = false; } });
  const deleting = useMutation({ mutationFn: (value: { id: string; revision: string }) => remove(value), retry: false, onSuccess: (value) => { acceptList(value); setConfirmDelete(null); setNotice("Server deleted"); }, onSettled: () => { pending.current = false; } });
  const busy = saving.isPending || deleting.isPending;
  const refreshing = list.isFetching || providers.isFetching;
  const locked = busy || refreshing || editor !== null;
  const openEditor = (server: McpServerView | null) => {
    if (!list.data || locked) return;
    saving.reset(); deleting.reset(); setNotice(null); setConfirmDelete(null);
    setEditor({ server, revision: list.data.revision });
  };
  const providerName = (id: string) => providers.data?.find((provider) => provider.id === id)?.label ?? `${id} (unavailable)`;
  return <ScrollView style={{ flex: 1, backgroundColor: t.c.surface0 }} contentContainerStyle={{ padding: t.inset, alignItems: "center" }} keyboardShouldPersistTaps="handled">
    <View style={{ width: "100%", maxWidth: 720, gap: 16 }}>
      <View style={{ ...actionRow, justifyContent: "space-between" }}>
        <Button t={t} label="Add server" icon="Plus" disabled={locked || !list.data} onPress={() => openEditor(null)} />
        <Button t={t} variant="ghost" label={refreshing ? "Refreshing..." : "Refresh"} icon="RotateCcw" disabled={locked} onPress={() => { setNotice(null); deleting.reset(); void list.refetch(); void providers.refetch(); }} />
      </View>
      <Text style={t.text.meta}>Changes apply the next time a chat opens, not to running chats. Native configuration with the same server name may override provider-specific settings. Compatibility may vary by provider.</Text>
      {list.isPending ? <Text style={t.text.meta}>Loading MCP servers...</Text> : null}
      {list.isError ? <Text accessibilityRole="alert" style={t.text.danger}>Unable to load MCP servers. Use Refresh to try again.</Text> : null}
      {providers.isError ? <Text accessibilityRole="alert" style={t.text.danger}>Unable to load providers. Use Refresh to try again.</Text> : null}
      {notice ? <Text accessibilityLiveRegion="polite" style={t.text.meta}>{notice}</Text> : null}
      {deleting.isError ? <Text accessibilityRole="alert" style={t.text.danger}>{safeError(deleting.error, "Unable to delete server. Refresh the list before trying again.")}</Text> : null}
      {list.data?.servers.length === 0 ? <Text style={t.text.meta}>No managed servers yet</Text> : null}
      {list.data?.servers.map((server) => <View key={server.id} style={{ gap: 8, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: t.c.border }}>
        <View style={actionRow}>
          <View style={{ flex: 1, minWidth: 140, gap: 4 }}><Text numberOfLines={2} style={t.text.body}>{server.name}</Text><Text style={t.text.meta}>{transportLabels[server.transport]} · {server.enabled ? "Enabled" : "Disabled"}</Text><Text style={t.text.meta}>{server.providers.length ? server.providers.map(providerName).join(", ") : "No providers assigned"}</Text></View>
          <Button t={t} label="Edit" accessibilityLabel={`Edit ${server.name}`} disabled={locked} onPress={() => openEditor(server)} />
          <Button t={t} label="Delete" accessibilityLabel={`Delete ${server.name}`} disabled={locked} onPress={() => { setConfirmDelete(server.id); setNotice(null); deleting.reset(); }} />
        </View>
        {confirmDelete === server.id ? <View style={{ gap: 8 }}>
          <Text style={t.text.body}>Delete server {server.name}?</Text><Text style={t.text.meta}>This removes its saved configuration and secrets</Text>
          <View style={actionRow}><Button t={t} variant="danger" label={deleting.isPending ? "Deleting..." : `Delete ${server.name}`} disabled={busy || refreshing || !list.data} onPress={() => { if (pending.current || !list.data) return; pending.current = true; deleting.mutate({ id: server.id, revision: list.data.revision }); }} /><Button t={t} label="Cancel" disabled={busy} onPress={() => setConfirmDelete(null)} /></View>
        </View> : null}
        {editor?.server?.id === server.id ? <McpEditor key={server.id} t={t} snapshot={editor} existingNames={list.data?.servers.map((item) => item.name) ?? []} providers={providers.data ?? []} providersReady={providers.isSuccess} busy={saving.isPending} error={saving.error} onSave={(value) => { if (pending.current) return; pending.current = true; saving.mutate(value); }} onCancel={() => setEditor(null)} /> : null}
      </View>)}
      {editor && !editor.server ? <McpEditor key="new" t={t} snapshot={editor} existingNames={list.data?.servers.map((item) => item.name) ?? []} providers={providers.data ?? []} providersReady={providers.isSuccess} busy={saving.isPending} error={saving.error} onSave={(value) => { if (pending.current) return; pending.current = true; saving.mutate(value); }} onCancel={() => setEditor(null)} /> : null}
    </View>
  </ScrollView>;
}

function McpManagerHost(props: PluginScreenProps) {
  const t = useTokens(props.theme, props.layout.compact);
  const [view, setView] = useState<"inventory" | "managed">("inventory");
  const [managedVisited, setManagedVisited] = useState(false);
  return <View style={{ flex: 1, backgroundColor: t.c.surface0 }}>
    <View style={{ padding: t.inset, alignItems: "center" }}>
      <View style={{ width: "100%", maxWidth: 720 }}><Segmented<"inventory" | "managed"> t={t} label="MCP view" value={view} options={[{ value: "inventory", label: "Inventory" }, { value: "managed", label: "Managed" }]} onChange={(next) => { if (next === "managed") setManagedVisited(true); setView(next); }} /></View>
    </View>
    <View style={{ flex: 1, display: view === "inventory" ? "flex" : "none" }}><McpInventoryDashboard {...props} /></View>
    {managedVisited ? <View style={{ flex: 1, display: view === "managed" ? "flex" : "none" }}><McpManagerBody {...props} /></View> : null}
  </View>;
}

export function McpManagerScreen(props: PluginScreenProps) {
  return <McpManagerHost key={props.host.id} {...props} />;
}
