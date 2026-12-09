import { type PluginScreenProps, useRpc } from "@getpaseo/plugin/client";
import { useQuery } from "@tanstack/react-query";
import { ScrollView, Text, View } from "react-native";
import { readMcpInventory, type McpInventoryProvider } from "../../shared/mcp-inventory";
import { Button, type Tokens, useTokens } from "../ui/kit";

const transportLabels = { stdio: "Local process", http: "HTTP", sse: "SSE", unknown: "Unknown" };
const scopeLabels = { user: "User", project: "Project", managed: "Managed", inline: "Inline" };
const configuredLabels = { enabled: "Enabled", disabled: "Disabled", unknown: "Unknown" };
const coverageLabels = { inspected: "Inspected", partial: "Partial inspection", unsupported: "Inspection unsupported", failed: "Inspection failed" };

function ProviderGroup({ t, provider }: { t: Tokens; provider: McpInventoryProvider }) {
  return <View style={{ gap: 8 }}>
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", gap: 8 }}>
      <Text style={t.text.heading}>{provider.label}</Text>
      <Text style={t.text.meta}>{provider.entries.length} declarations · {coverageLabels[provider.coverage]}{provider.available ? "" : " · Provider unavailable"}</Text>
    </View>
    {provider.coverage === "partial" ? <Text style={t.text.meta}>Inventory incomplete. Some configuration sources could not be inspected.</Text> : null}
    {provider.coverage === "unsupported" ? <Text style={t.text.meta}>Configuration inspection is not supported for this provider. This does not mean no MCP servers are configured.</Text> : null}
    {provider.coverage === "failed" ? <Text accessibilityRole="alert" style={t.text.danger}>Unable to inspect this provider. Use Refresh to try again.</Text> : null}
    {provider.notices.map((notice, index) => <Text key={index} style={t.text.meta}>{notice}</Text>)}
    {provider.entries.length === 0 && provider.coverage === "inspected" ? <Text style={t.text.meta}>No configured servers found in inspected sources.</Text> : null}
    {provider.entries.map((entry, index) => <View key={index} style={{ gap: 4, paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: t.c.border }}>
      <Text style={t.text.body}>{entry.name}</Text>
      <Text style={t.text.meta}>Transport: {transportLabels[entry.transport]} · Scope: {scopeLabels[entry.scope]}</Text>
      <Text selectable style={t.text.meta}>Source: {entry.source}</Text>
      <Text style={t.text.meta}>Configured state: {configuredLabels[entry.configured]}</Text>
      <Text style={t.text.meta}>Connection status: Not exposed by host</Text>
    </View>)}
  </View>;
}

export function McpInventoryDashboard({ theme, layout, host }: PluginScreenProps) {
  const t = useTokens(theme, layout.compact);
  const read = useRpc(readMcpInventory);
  const inventory = useQuery({ queryKey: ["morphise", "mcp-inventory", host.id], queryFn: () => read({}), retry: false, staleTime: Infinity, refetchOnWindowFocus: false, refetchOnReconnect: false });
  return <ScrollView style={{ flex: 1, backgroundColor: t.c.surface0 }} contentContainerStyle={{ padding: t.inset, alignItems: "center" }}>
    <View style={{ width: "100%", maxWidth: 720, gap: 16 }}>
      <View style={{ alignSelf: "flex-end" }}><Button t={t} variant="ghost" label={inventory.isFetching ? "Refreshing..." : "Refresh"} icon="RotateCcw" disabled={inventory.isFetching} onPress={() => { void inventory.refetch(); }} /></View>
      <View style={{ gap: 4 }}>
        <Text style={t.text.heading}>Inventory coverage</Text>
        <Text style={t.text.meta}>Read-only configuration declarations, not a list of active connections. Coverage varies by provider and source.</Text>
        <Text style={t.text.meta}>Not exposed by host: saved-agent MCP configuration; other plugins' session-only MCP servers; internal host servers; live connections.</Text>
        <Text style={t.text.meta}>Connection status: Not exposed by host</Text>
      </View>
      {inventory.isPending ? <Text style={t.text.meta}>Loading MCP inventory...</Text> : null}
      {inventory.isError ? <Text accessibilityRole="alert" style={t.text.danger}>{inventory.data ? "Unable to refresh MCP inventory. Showing stale results from the last successful scan. Use Refresh to try again." : "Unable to load MCP inventory. Use Refresh to try again."}</Text> : null}
      {inventory.data ? <>
        <Text style={t.text.meta}>{inventory.isError ? "Stale inventory" : "Last scan"}: {inventory.data.scannedAt}</Text>
        {inventory.data.notices.map((notice, index) => <Text key={index} style={t.text.meta}>{notice}</Text>)}
        {inventory.data.providers.length === 0 ? <Text style={t.text.meta}>No provider coverage was returned. MCP configuration outside this inventory may still exist.</Text> : null}
        {inventory.data.providers.map((provider) => <ProviderGroup key={provider.id} t={t} provider={provider} />)}
      </> : null}
    </View>
  </ScrollView>;
}
