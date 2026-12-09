import { openExternalUrl, type PluginScreenProps, useRpc } from "@getpaseo/plugin/client";
import { Modal, ProviderIcon, SettingsCard, SettingsRow, SettingsSection, useToast } from "@getpaseo/plugin/client/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { deleteLegacyMcp, deleteMcpConfig, moveLegacyMcps, readMcpConfig, readMcpStatus, signInMcp, type McpServerStatus, saveMcpConfig, toggleMcpConfig, type McpMoveResult, type McpNativeServer, type McpOverview, type McpProviderConfig, type McpSaveInput, type McpSource, type McpTransport } from "../../shared/mcp-config";
import { Button, ConfirmIconButton, Field, Icon, IconButton, PopoverHost, Segmented, Select, type Tokens, useHover, useTokens } from "../ui/kit";

type SecretRow = { id: number; key: string; value: string | null };
type EditorTarget = { provider: McpProviderConfig; source: McpSource | null; server: McpNativeServer | null };
const transportLabels: Record<McpNativeServer["transport"], string> = { stdio: "Local", http: "HTTP", sse: "SSE", unknown: "Unrecognized" };
const fallbackError = "The change was not saved. Refresh and try again";

function errorText(error: unknown): string {
  // Server errors are written for this screen; anything else (paths, stack text) is replaced.
  return error instanceof Error && error.message && error.message.length <= 300 && !error.message.includes("/") ? error.message.replace(/\.$/, "") : fallbackError;
}
function serverCount(provider: McpProviderConfig) { return provider.sources.reduce((total, source) => total + source.servers.length, 0); }
function detail(server: McpNativeServer) { return server.command ? [server.command, ...server.args].join(" ") : server.url; }

function KeyValueFields({ t, title, rows, disabled, onChange }: { t: Tokens; title: string; rows: SecretRow[]; disabled: boolean; onChange(rows: SecretRow[]): void }) {
  const nextId = useRef(Math.max(0, ...rows.map((row) => row.id)) + 1);
  const noun = title === "Headers" ? "header" : "variable";
  return <View style={{ gap: t.space.sm }}>
    <Text style={t.text.label}>{title}</Text>
    {rows.map((row) => <View key={row.id} style={{ flexDirection: "row", alignItems: "flex-start", gap: t.space.sm }}>
      <View style={{ flex: 2, minWidth: 0 }}><Field t={t} plain value={row.key} accessibilityLabel={`${title} key`} placeholder="KEY" disabled={disabled || row.value === null} onChangeText={(key) => onChange(rows.map((item) => item.id === row.id ? { ...item, key } : item))} /></View>
      <View style={{ flex: 3, minWidth: 0 }}><Field t={t} plain secure value={row.value ?? ""} accessibilityLabel={`Value for ${row.key || "new key"}`} placeholder={row.value === null ? "Saved value, type to replace" : "Value"} disabled={disabled} onChangeText={(value) => onChange(rows.map((item) => item.id === row.id ? { ...item, value: item.value === null && value === "" ? null : value } : item))} /></View>
      <IconButton t={t} icon="X" label={`Remove ${noun} ${row.key || "new key"}`} disabled={disabled} onPress={() => onChange(rows.filter((item) => item.id !== row.id))} />
    </View>)}
    <View style={{ alignSelf: "flex-start" }}><Button t={t} variant="ghost" icon="Plus" size="sm" label={`Add ${noun}`} disabled={disabled || rows.length >= 50} onPress={() => onChange([...rows, { id: nextId.current++, key: "", value: "" }])} /></View>
  </View>;
}

function ServerEditor({ t, target, busy, error, onSave, onClose }: { t: Tokens; target: EditorTarget; busy: boolean; error: unknown; onSave(value: McpSaveInput): void; onClose(): void }) {
  const { provider, server } = target;
  const writable = provider.sources.filter((item) => item.writable);
  const [sourceId, setSourceId] = useState(target.source?.id ?? writable[0]?.id ?? "");
  const source = provider.sources.find((item) => item.id === sourceId) ?? null;
  const [name, setName] = useState(server?.name ?? "");
  const [transport, setTransport] = useState<McpTransport>(server && server.transport !== "unknown" ? server.transport : provider.transports[0] ?? "stdio");
  const [command, setCommand] = useState(server?.command ?? "");
  const [args, setArgs] = useState((server?.args ?? []).join("\n"));
  const [url, setUrl] = useState(server?.url ?? "");
  const [env, setEnv] = useState<SecretRow[]>((server?.envKeys ?? []).map((key, id) => ({ id, key, value: null })));
  const [headers, setHeaders] = useState<SecretRow[]>((server?.headerKeys ?? []).map((key, id) => ({ id, key, value: null })));
  const [validation, setValidation] = useState<string | null>(null);
  const argumentValues = args.split("\n").filter((line) => line.trim() !== "");
  const submit = () => {
    const rows = transport === "stdio" ? env : headers;
    if (!source) return setValidation("Choose a file");
    if (!name.trim()) return setValidation("Enter a name");
    if (name !== server?.name && source.servers.some((item) => item.name === name)) return setValidation("A server with this name already exists in this file");
    if (rows.some((row) => !row.key.trim())) return setValidation("Every value needs a key");
    if (new Set(rows.map((row) => transport === "stdio" ? row.key : row.key.toLowerCase())).size !== rows.length) return setValidation("Use each key once");
    if (transport === "stdio" && !command.trim()) return setValidation("Enter a command");
    if (transport !== "stdio" && !url.trim()) return setValidation("Enter a URL");
    const connectionChanged = server && (transport !== server.transport || (transport === "stdio" ? command !== server.command || JSON.stringify(argumentValues) !== JSON.stringify(server.args) : url !== server.url));
    if (connectionChanged && rows.some((row) => row.value === null)) return setValidation("The connection changed, so re-enter or remove the saved values");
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
  const message = validation ?? (error ? errorText(error) : null);
  return <Modal title={server ? `Edit ${server.name}` : `Add server to ${provider.label}`} icon={<ProviderIcon provider={provider.id} size={16} color={t.c.foreground} />} open onOpenChange={(open) => { if (!open && !busy) onClose(); }}>
    <Modal.Content scrollable={false} contentContainerStyle={{ padding: 0, gap: 0, flex: 1 }}>
      <PopoverHost>
        <ScrollView style={{ flex: 1, minHeight: 0 }} contentContainerStyle={{ padding: t.inset, gap: t.space.lg }} keyboardShouldPersistTaps="handled">
          <Field t={t} label="Name" plain value={name} onChangeText={setName} disabled={busy} maxLength={128} autoFocus={!server} placeholder="github" />
          {server ? null : writable.length > 1 ? <View style={{ gap: 4 }}>
            <Text style={t.text.label}>File</Text>
            <Select t={t} label="File" value={sourceId || null} onChange={setSourceId} options={writable.map((item) => ({ value: item.id, label: item.label }))} />
          </View> : <Text style={t.text.meta}>Saved to {source?.label}</Text>}
          {provider.transports.length > 1 ? <View style={{ gap: 4 }}>
            <Text style={t.text.label}>Transport</Text>
            <Segmented t={t} label="Transport" value={transport} onChange={(next) => { if (!busy) setTransport(next); }} options={provider.transports.map((value) => ({ value, label: value === "stdio" ? "Local command" : transportLabels[value] }))} />
          </View> : null}
          {transport === "stdio" ? <>
            <Field t={t} label="Command" plain value={command} onChangeText={setCommand} disabled={busy} maxLength={4096} placeholder="npx" />
            <Field t={t} label="Arguments" hint="One per line" plain multiline value={args} onChangeText={setArgs} disabled={busy} placeholder={"-y\n@modelcontextprotocol/server-github"} />
            <KeyValueFields t={t} title="Environment variables" rows={env} disabled={busy} onChange={setEnv} />
          </> : <>
            <Field t={t} label="URL" plain value={url} onChangeText={setUrl} disabled={busy} maxLength={2048} placeholder="https://example.com/mcp" />
            <KeyValueFields t={t} title="Headers" rows={headers} disabled={busy} onChange={setHeaders} />
          </>}
          <Text style={t.text.meta}>Keep credentials in {transport === "stdio" ? "environment variables" : "headers"}. Saved values stay on this host and are never shown. {"${VAR}"} is written as typed.{server?.extraKeys.length ? ` Other settings in the file are kept: ${server.extraKeys.join(", ")}.` : ""}</Text>
        </ScrollView>
        <View style={{ padding: t.inset, gap: t.space.sm, borderTopWidth: 1, borderTopColor: t.c.border, backgroundColor: t.c.surface0 }}>
          {message ? <Text accessibilityRole="alert" style={t.text.danger}>{message}</Text> : null}
          <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: t.space.sm }}>
            <Button t={t} label="Cancel" disabled={busy} onPress={onClose} />
            <Button t={t} variant="primary" label={busy ? "Saving..." : server ? "Save" : "Add server"} disabled={busy} onPress={submit} />
          </View>
        </View>
      </PopoverHost>
    </Modal.Content>
  </Modal>;
}

const statusLabels: Record<McpServerStatus, string> = { connected: "Connected", "needs-auth": "Sign in needed", failed: "Failed", disabled: "Off" };
const statusIcons: Record<McpServerStatus, string> = { connected: "CircleCheck", "needs-auth": "KeyRound", failed: "CircleAlert", disabled: "CircleMinus" };
function statusColor(t: Tokens, status: McpServerStatus) {
  return status === "connected" ? t.c.statusSuccess : status === "needs-auth" ? t.c.statusWarning : status === "failed" ? t.c.statusDanger : t.c.foregroundMuted;
}

// A quiet on/off: 28 by 16, muted track when off, accent when on (Paseo's switch shape, one step smaller).
function SmallSwitch({ t, label, value, disabled, onChange }: { t: Tokens; label: string; value: boolean; disabled: boolean; onChange(value: boolean): void }) {
  return <Pressable accessibilityRole="switch" accessibilityLabel={label} accessibilityState={{ checked: value, disabled }} aria-checked={value} disabled={disabled} onPress={() => onChange(!value)}
    hitSlop={10} style={{ width: 28, height: 16, padding: 2, borderRadius: 8, justifyContent: "center", backgroundColor: value ? t.c.accent : t.c.surface2, borderWidth: value ? 0 : 1, borderColor: t.c.border, opacity: disabled ? 0.5 : 1 }}>
    <View style={{ width: 12, height: 12, borderRadius: 6, alignSelf: value ? "flex-end" : "flex-start", backgroundColor: value ? t.c.accentForeground : t.c.foregroundMuted }} />
  </Pressable>;
}

// Status is a small icon and one short word at the start of the summary line: the provider's own report.
function StatusTag({ t, status }: { t: Tokens; status: McpServerStatus }) {
  const color = statusColor(t, status);
  return <View accessibilityLabel={`Status: ${statusLabels[status]}`} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
    <Icon name={statusIcons[status]} size={12} color={color} />
    <Text style={[t.text.meta, { color }]}>{statusLabels[status]}</Text>
  </View>;
}

function ServerRow({ t, server, status, writable, locked, signingIn, onSignIn, onEdit, onDelete, onToggle }: { t: Tokens; server: McpNativeServer; status: McpServerStatus | undefined; writable: boolean; locked: boolean; signingIn: boolean; onSignIn?(): void; onEdit(): void; onDelete(): void; onToggle(enabled: boolean): void }) {
  const off = server.enabled === false;
  const keys = server.envKeys.length + server.headerKeys.length;
  const summary = [transportLabels[server.transport], detail(server), keys ? `${keys} ${keys === 1 ? "secret" : "secrets"}` : "", server.editable || !writable ? "" : "edit in the file"].filter(Boolean).join(" · ");
  const shown = off || status === "disabled" ? undefined : status;
  const hint = <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
    {shown ? <StatusTag t={t} status={shown} /> : null}
    {shown ? <Text style={t.text.meta}>·</Text> : null}
    <Text numberOfLines={1} style={[t.text.meta, { flexShrink: 1 }]}>{summary}</Text>
  </View>;
  return <SettingsRow label={server.name} hint={hint as unknown as string}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: t.space.sm }}>
      {onSignIn && (shown === "needs-auth" || shown === "failed") ? <Button t={t} size="sm" variant="ghost" icon="LogIn" label={signingIn ? "Waiting..." : shown === "failed" ? "Reconnect" : "Sign in"} accessibilityLabel={`${shown === "failed" ? "Reconnect" : "Sign in to"} ${server.name}`} disabled={locked || signingIn} onPress={onSignIn} /> : null}
      {server.canToggle ? <SmallSwitch t={t} label={`${server.name} on`} value={!off} disabled={locked} onChange={onToggle} /> : null}
      {server.editable ? <IconButton t={t} size="sm" icon="Pencil" label={`Edit ${server.name}`} disabled={locked} onPress={onEdit} /> : null}
      {writable ? <ConfirmIconButton t={t} label={`Delete ${server.name}`} confirmLabel={`Press again to delete ${server.name}`} disabled={locked} onConfirm={onDelete} /> : null}
    </View>
  </SettingsRow>;
}

const stateText: Partial<Record<McpSource["state"], string>> = {
  invalid: "This file could not be parsed. Fix it in an editor, then refresh",
  "too-large": "This file is larger than 8 MiB and is not edited here",
  unreadable: "This file could not be read",
};

// One Paseo settings section per configuration file: the first carries the provider's name and the add action,
// so the detail pane reads like any other Paseo settings page.
function ProviderDetail({ t, provider, statuses, locked, signingIn, onSignIn, onAdd, onEdit, onDelete, onToggle }: { t: Tokens; provider: McpProviderConfig; statuses: Record<string, McpServerStatus> | undefined; locked: boolean; signingIn: string | null; onSignIn?(server: McpNativeServer): void; onAdd(): void; onEdit(source: McpSource, server: McpNativeServer): void; onDelete(source: McpSource, server: McpNativeServer): void; onToggle(source: McpSource, server: McpNativeServer, enabled: boolean): void }) {
  const shown = provider.sources.filter((source) => source.state !== "absent" || source.servers.length);
  const canAdd = provider.supported && provider.sources.some((source) => source.writable);
  const notes = provider.notices.filter((notice) => notice !== "Managing MCP servers is not supported for this provider.");
  const add = canAdd ? <Button t={t} icon="Plus" size="sm" label="Add server" accessibilityLabel={`Add server to ${provider.label}`} disabled={locked} onPress={onAdd} /> : undefined;
  const info = (source?: McpSource) => [source ? `${source.label}${source.writable ? "" : " (read only)"}` : "", ...notes].filter(Boolean).join(". ") || undefined;
  if (!provider.supported) return <SettingsSection title={provider.label} info={info()}>
    <SettingsCard><SettingsRow label="Managing MCP servers is not supported for this provider" hint="It has no configuration file Morphise knows how to edit" /></SettingsCard>
  </SettingsSection>;
  if (!shown.length) return <SettingsSection title={provider.label} info={info(provider.sources[0])} trailing={add}>
    <SettingsCard><SettingsRow label="No servers yet" hint={provider.sources[0] ? `Servers you add are saved to ${provider.sources[0].label}` : "No configuration file found"} /></SettingsCard>
  </SettingsSection>;
  return <View style={{ gap: t.space.lg }}>
    {shown.map((source, index) => <SettingsSection key={source.id} title={index === 0 ? provider.label : source.label} info={info(source)} trailing={index === 0 ? add : undefined}>
      <SettingsCard>
        {stateText[source.state] ? <SettingsRow label={source.label} error={stateText[source.state]} /> : null}
        {source.state === "ok" && !source.servers.length ? <SettingsRow label="No servers yet" hint={source.label} /> : null}
        {source.servers.map((server) => <ServerRow key={server.name} t={t} server={server} status={statuses?.[server.name]} writable={source.writable} locked={locked} signingIn={signingIn === server.name} onSignIn={onSignIn && server.transport !== "stdio" ? () => onSignIn(server) : undefined}
          onEdit={() => onEdit(source, server)} onDelete={() => onDelete(source, server)} onToggle={(enabled) => onToggle(source, server, enabled)} />)}
      </SettingsCard>
    </SettingsSection>)}
  </View>;
}

// Rows of Paseo's settings sidebar: muted label, foreground when selected, a filled selection.
function ProviderRow({ t, provider, selected, onPress }: { t: Tokens; provider: McpProviderConfig; selected: boolean; onPress(): void }) {
  const hover = useHover();
  return <Pressable accessibilityRole="tab" accessibilityState={{ selected }} accessibilityLabel={`${provider.label}, ${provider.supported ? serverCount(provider) : "not supported"}`}
    onPress={onPress} onHoverIn={hover.onHoverIn} onHoverOut={hover.onHoverOut}
    style={({ pressed }) => ({ flexDirection: "row", alignItems: "center", gap: t.space.sm, minHeight: t.compact ? 52 : t.row, paddingHorizontal: t.compact ? t.space.lg : t.space.sm, borderRadius: t.compact ? 0 : t.radius.row, backgroundColor: selected || pressed ? t.c.surface2 : hover.hovered ? t.c.surface1 : t.compact ? t.c.surface1 : "transparent" })}>
    <ProviderIcon provider={provider.id} size={16} color={selected ? t.c.foreground : t.c.foregroundMuted} />
    <Text numberOfLines={1} style={{ flex: 1, color: selected ? t.c.foreground : t.c.foregroundMuted, fontSize: t.text.row.fontSize }}>{provider.label}</Text>
    <Text style={[t.text.meta, { fontVariant: ["tabular-nums"] }]}>{provider.supported ? serverCount(provider) : "Not supported"}</Text>
  </Pressable>;
}

function ProviderList({ t, providers, selected, onSelect }: { t: Tokens; providers: McpProviderConfig[]; selected: string | null; onSelect(id: string): void }) {
  return <View accessibilityRole="tablist" accessibilityLabel="Providers" style={t.compact ? { gap: 2, borderRadius: 16, overflow: "hidden" } : { gap: 2 }}>
    {providers.map((provider) => <ProviderRow key={provider.id} t={t} provider={provider} selected={provider.id === selected} onPress={() => onSelect(provider.id)} />)}
  </View>;
}

function MoveCard({ t, legacy, busy, onMove, onDelete }: { t: Tokens; legacy: NonNullable<McpOverview["legacy"]>; busy: boolean; onMove(): void; onDelete(id: string): void }) {
  const assigned = legacy.servers.filter((server) => server.providers.length);
  return <SettingsSection title="Servers from an earlier Morphise version" info="Morphise still adds these to new chats. Moving writes each one into its providers' own configuration files, so they appear in the lists below. A provider that cannot take a server keeps getting it from Morphise.">
    <SettingsCard>
      {legacy.servers.map((server) => <SettingsRow key={server.id} label={server.name} hint={server.providers.length ? server.providers.join(", ") : "Not assigned to any provider"}>
        {server.providers.length ? null : <Button t={t} label="Delete" accessibilityLabel={`Delete saved server ${server.name}`} disabled={busy} onPress={() => onDelete(server.id)} />}
      </SettingsRow>)}
      {assigned.length ? <SettingsRow label="Move into provider files" hint={`${assigned.length} ${assigned.length === 1 ? "server" : "servers"} · each file is backed up first`}>
        <Button t={t} label={busy ? "Moving..." : "Move"} accessibilityLabel="Move into provider files" disabled={busy} onPress={onMove} />
      </SettingsRow> : null}
    </SettingsCard>
  </SettingsSection>;
}

function MoveResults({ t, result }: { t: Tokens; result: McpMoveResult }) {
  return <SettingsSection title="Move results">
    <SettingsCard>{result.results.map((item, index) => <SettingsRow key={index} label={`${item.server} → ${item.provider}`} hint={item.moved ? item.reason : undefined} error={item.moved ? null : item.reason} />)}</SettingsCard>
  </SettingsSection>;
}

function McpManagerBody({ theme, layout, host }: PluginScreenProps) {
  const t = useTokens(theme, layout.compact);
  const toast = useToast();
  const readStatus = useRpc(readMcpStatus);
  const signIn = useRpc(signInMcp);
  const read = useRpc(readMcpConfig), save = useRpc(saveMcpConfig), remove = useRpc(deleteMcpConfig), toggle = useRpc(toggleMcpConfig), move = useRpc(moveLegacyMcps), deleteLegacy = useRpc(deleteLegacyMcp);
  const cache = useQueryClient();
  const queryKey = ["morphise", "mcp-config", host.id];
  const overview = useQuery({ queryKey, queryFn: () => read({}), retry: false, staleTime: Infinity, refetchOnWindowFocus: false, refetchOnReconnect: false });
  const statusRefresh = useRef(false);
  // Separate from the list so files show at once; the provider CLIs take several seconds to check every server.
  const liveStatus = useQuery({ queryKey: [...queryKey, "status"], queryFn: () => { const refresh = statusRefresh.current; statusRefresh.current = false; return readStatus({ refresh }); }, retry: false, staleTime: 60_000, refetchOnWindowFocus: false, refetchOnReconnect: false });
  const [editor, setEditor] = useState<EditorTarget | null>(null);
  const [signingIn, setSigningIn] = useState<string | null>(null);
  // The provider's login command waits for the browser to call back; after that, status is read again.
  const startSignIn = async (provider: string, name: string) => {
    setSigningIn(name);
    try {
      const { url } = await signIn({ provider, name });
      await openExternalUrl(url);
      toast.show(`Finish signing in to ${name} in your browser, then refresh`, { variant: "info" });
    } catch (error) { toast.error(errorText(error)); }
    finally { setSigningIn(null); }
  };
  const [selected, setSelected] = useState<string | null>(null);
  const [showList, setShowList] = useState(true);
  const refresh = () => cache.invalidateQueries({ queryKey });
  const done = (message: string) => (result: { notice?: string }) => { toast.show(result.notice ?? message, { variant: "success" }); setEditor(null); void refresh(); };
  const saving = useMutation({ mutationFn: save, retry: false, onSuccess: done("Server saved") });
  const changing = useMutation({ mutationFn: (action: () => Promise<{ notice?: string }>) => action(), retry: false, onSuccess: done("Change saved"), onError: (error) => toast.error(errorText(error)) });
  const moving = useMutation({ mutationFn: move, retry: false, onSettled: () => { void refresh(); }, onError: (error) => toast.error(errorText(error)) });
  const busy = saving.isPending || changing.isPending || moving.isPending;
  const locked = busy || overview.isFetching || editor !== null;
  const data = overview.data;
  const providers = data?.providers ?? [];
  const current = providers.find((item) => item.id === selected) ?? providers.find((item) => item.supported && serverCount(item)) ?? providers[0] ?? null;
  const open = (target: EditorTarget) => { saving.reset(); setEditor(target); };
  const pick = (id: string) => { setSelected(id); setShowList(false); };
  const detailView = current ? <ProviderDetail t={t} provider={current} statuses={liveStatus.data?.providers[current.id]} locked={locked} signingIn={signingIn} onSignIn={liveStatus.data?.providers[current.id] ? (server) => void startSignIn(current.id, server.name) : undefined}
    onAdd={() => open({ provider: current, source: null, server: null })}
    onEdit={(source, server) => open({ provider: current, source, server })}
    onDelete={(source, server) => changing.mutate(() => remove({ provider: current.id, sourceId: source.id, revision: source.revision, name: server.name }))}
    onToggle={(source, server, enabled) => changing.mutate(() => toggle({ provider: current.id, sourceId: source.id, revision: source.toggleRevision, name: server.name, enabled }))} /> : null;
  const refreshButton = <IconButton t={t} icon="RotateCcw" label={overview.isFetching ? "Refreshing" : "Refresh"} disabled={locked} onPress={() => { moving.reset(); void overview.refetch(); statusRefresh.current = true; void liveStatus.refetch(); }} />;
  const banners = <>
    {overview.isError ? <SettingsCard><SettingsRow label={data ? "Could not refresh" : "Could not load MCP servers"} error={data ? "Showing the last loaded list" : "Use Refresh to try again"} /></SettingsCard> : null}
    {data?.notices.length ? <SettingsCard>{data.notices.map((notice) => <SettingsRow key={notice} label={notice} />)}</SettingsCard> : null}
    {data?.legacy ? <MoveCard t={t} legacy={data.legacy} busy={busy} onMove={() => { if (!busy && data.legacy) moving.mutate({ revision: data.legacy.revision }); }} onDelete={(id) => { if (!busy && data.legacy) { const revision = data.legacy.revision; changing.mutate(() => deleteLegacy({ id, revision })); } }} /> : null}
    {moving.data ? <MoveResults t={t} result={moving.data} /> : null}
  </>;
  const footer = data ? <Text style={t.text.meta}>Changes apply to new chats. Each file is backed up to {data.backupDirectory} first.</Text> : null;
  const status = <>
    {overview.isPending ? <Text style={t.text.meta}>Loading...</Text> : null}
    {data && !providers.length ? <SettingsCard><SettingsRow label="No providers on this host" hint="Connect a provider in Paseo's settings" /></SettingsCard> : null}
  </>;
  const editorView = editor ? <ServerEditor key={`${editor.provider.id}:${editor.source?.id}:${editor.server?.name}`} t={t} target={editor} busy={saving.isPending} error={saving.error} onSave={(value) => { if (!saving.isPending) saving.mutate(value); }} onClose={() => setEditor(null)} /> : null;
  if (layout.compact) return <View style={{ flex: 1, backgroundColor: t.c.surface0 }}>
    <ScrollView style={{ flex: 1 }} contentContainerStyle={{ padding: t.inset, gap: t.space.lg }} keyboardShouldPersistTaps="handled">
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between" }}>
        {showList ? <View /> : <IconButton t={t} icon="ChevronLeft" label="All providers" onPress={() => setShowList(true)} />}
        {refreshButton}
      </View>
      {status}
      {showList ? <>{banners}{providers.length ? <ProviderList t={t} providers={providers} selected={null} onSelect={pick} /> : null}{footer}</> : detailView}
    </ScrollView>
    {editorView}
  </View>;
  return <View style={{ flex: 1, flexDirection: "row", backgroundColor: t.c.surface0 }}>
    <ScrollView style={{ width: 280, flexGrow: 0, flexShrink: 1, borderRightWidth: 1, borderRightColor: t.c.border, backgroundColor: t.c.surface0 }} contentContainerStyle={{ padding: t.space.sm, gap: t.space.sm }}>
      <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", minHeight: t.row, paddingLeft: t.space.sm }}>
        <Text style={t.text.label}>Providers</Text>
        {refreshButton}
      </View>
      {providers.length ? <ProviderList t={t} providers={providers} selected={current?.id ?? null} onSelect={setSelected} /> : null}
    </ScrollView>
    <ScrollView style={{ flex: 1, minWidth: 0 }} contentContainerStyle={{ padding: t.space.xl, alignItems: "center" }} keyboardShouldPersistTaps="handled">
      <View style={{ width: "100%", maxWidth: 720, gap: t.space.xl }}>
        {status}
        {banners}
        {detailView}
        {footer}
      </View>
    </ScrollView>
    {editorView}
  </View>;
}

export function McpManagerScreen(props: PluginScreenProps) {
  return <McpManagerBody key={props.host.id} {...props} />;
}
