import type { McpStatus, McpMoveResult, McpNativeServer, McpOverview, McpProviderConfig, McpSaveInput, McpSource, McpTransport } from "../../shared/mcp-config";
import type { McpList, McpServer } from "../../shared/mcp-manager";
import { claudeEnabled, claudeToggle, ConfigError, sameConnection, valueAt, decode, entryEnabled, entryToggle, encode, familyKey, fieldEdits, listEdits, locate, nameList, newEntryPath, ompListState, ompToggleLists, sameDocumentLists, validateConnection, validateName, type Connection, type Edit, type KeyPath, type Located } from "./codecs";
import { hostContext, record, type Paseo, type ProviderContext } from "./context";
import { loadFile, revisionOf, writeFileChange, type LoadedFile } from "./documents";
import { createStatusReader } from "./status";
import { createSignIn, signInFamilies } from "./sign-in";
import { copilotSettingsPath, familyTransports, homeLabel, sourceSpecs, type SourceSpec } from "./sources";

type RecordValue = Record<string, unknown>;
export interface LegacyStore {
  inventory(): Promise<McpList>;
  definitions(): Promise<McpServer[]>;
  removeProviders(input: { revision: string; moved: { id: string; providers: string[] }[] }): Promise<McpList>;
  remove(input: { id: string; revision: string }): Promise<McpList>;
}
const UNSUPPORTED = "Managing MCP servers is not supported for this provider.";
const transportNames: Record<McpTransport, string> = { stdio: "local process", http: "HTTP", sse: "SSE" };
const togglesAtUserScope = new Set(["codex", "opencode", "pi", "omp", "antigravity", "muse"]);

const lenient = (family: string) => familyKey(family) === "opencode" || familyKey(family) === "copilot";
const sourceId = (spec: SourceSpec) => revisionOf(spec.path).slice(0, 32);

function resolveSecrets(patch: Record<string, string | null>, previous: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(patch).map(([key, value]) => {
    if (value === null && !Object.hasOwn(previous, key)) throw new ConfigError("A kept value no longer exists. Refresh and enter it again.");
    return [key, value ?? previous[key]!];
  }));
}

function listPaths(family: string, root: RecordValue, name: string): KeyPath[] {
  // A Claude project with its own private server of the same name owns that list entry.
  return sameDocumentLists(family, root).filter(path => familyKey(family) !== "claude" || !record(valueAt(root, [path[0]!, path[1]!, "mcpServers", name])));
}

export function createNativeConfig(options: { store: LegacyStore; backupDirectory: string; home?: string; env?: Record<string, string | undefined>; timeoutMs?: number; status?: ReturnType<typeof createStatusReader>; signIn?: ReturnType<typeof createSignIn> }) {
  const timeout = options.timeoutMs ?? 10_000;
  const statusReader = options.status ?? createStatusReader();
  const signInRunner = options.signIn ?? createSignIn({ home: options.home });

  async function context(paseo: Paseo, extraProviders: string[] = []) {
    return hostContext(paseo, { home: options.home, env: options.env, deadline: Date.now() + timeout, extraProviders });
  }
  async function specsFor(provider: ProviderContext, notices: string[]) {
    return sourceSpecs({ family: provider.family!, home: provider.home, env: provider.env!, notices });
  }

  function describeSource(provider: ProviderContext, spec: SourceSpec, file: LoadedFile, copilotSettings: LoadedFile | undefined): McpSource {
    const family = provider.family!, key = familyKey(family);
    const label = homeLabel(provider.home, spec.path);
    const writable = spec.writable && (file.state === "ok" || file.state === "absent");
    const servers: McpNativeServer[] = file.state !== "ok" ? [] : locate(family, file.value).slice(0, 2000).map((entry): McpNativeServer => {
      const decoded = decode(family, entry);
      let enabled = entryEnabled(family, entry), canToggle = writable && togglesAtUserScope.has(key);
      if (key === "omp") enabled = ompListState(file.value, entry.name) ?? enabled;
      if (key === "claude") {
        // With no projects recorded yet there is nowhere to store "off".
        canToggle = writable && record(file.value.projects) && Object.keys(file.value.projects).length > 0;
        enabled = claudeEnabled(file.value, entry.name);
      }
      if (key === "copilot") {
        canToggle = writable && copilotSettings !== undefined && (copilotSettings.state === "ok" || copilotSettings.state === "absent");
        enabled = copilotSettings?.state === "ok" ? !nameList(copilotSettings.value, ["disabledMcpServers"]).includes(entry.name) : copilotSettings?.state === "absent" ? true : null;
      }
      return {
        name: entry.name, transport: decoded.transport, command: decoded.command, args: decoded.args, url: decoded.url,
        envKeys: Object.keys(decoded.env).slice(0, 50), headerKeys: Object.keys(decoded.headers).slice(0, 50),
        enabled, canToggle, editable: writable && decoded.editable, extraKeys: decoded.extraKeys,
      };
    });
    const state = spec.writable || file.state !== "ok" ? file.state : "ok";
    return { id: sourceId(spec), label, state, writable, revision: file.revision, toggleRevision: key === "copilot" ? copilotSettings?.revision ?? file.revision : file.revision, servers };
  }

  async function list(paseo: Paseo): Promise<McpOverview> {
    const notices: string[] = [];
    let legacy: McpOverview["legacy"] = null;
    try {
      const stored = await options.store.inventory();
      if (stored.servers.length) legacy = { revision: stored.revision, servers: stored.servers.map(({ id, name, transport, enabled, providers }) => ({ id, name, transport, enabled, providers })) };
    } catch { notices.push("Servers saved by an earlier Morphise version could not be read."); }
    const host = await context(paseo, legacy?.servers.flatMap(server => server.providers) ?? []);
    notices.push(...host.notices);
    const providers: McpProviderConfig[] = [];
    for (const provider of host.providers) {
      const group: McpProviderConfig = { id: provider.id, label: provider.label, available: provider.available, supported: Boolean(provider.family), transports: provider.family ? familyTransports[provider.family]! : [], sources: [], notices: [...provider.notices] };
      providers.push(group);
      if (!provider.family) { group.notices.unshift(UNSUPPORTED); continue; }
      try {
        const files = new Map<string, LoadedFile>();
        const load = async (path: string) => files.get(path) ?? files.set(path, await loadFile(path, path.endsWith(".toml") ? "toml" : "json", lenient(provider.family!))).get(path)!;
        const copilotSettings = familyKey(provider.family) === "copilot" ? await loadFile(copilotSettingsPath(provider.home, provider.env!), "json", true) : undefined;
        for (const spec of await specsFor(provider, group.notices)) {
          const file = await load(spec.path);
          if (file.state === "absent" && !spec.primary) continue;
          const source = describeSource(provider, spec, file, copilotSettings);
          group.sources.push(source);
        }
        if (copilotSettings && copilotSettings.state !== "ok" && copilotSettings.state !== "absent") group.notices.push("Copilot settings.json could not be read, so on/off cannot be changed here.");
      } catch { group.notices.push("This provider's configuration files could not be read. Use Refresh to try again."); }
      group.notices = [...new Set(group.notices)].slice(0, 100).map(item => item.slice(0, 500));
    }
    return { providers, legacy, notices: [...new Set(notices)].slice(0, 100), backupDirectory: homeLabel(options.home ?? process.env.HOME ?? "", options.backupDirectory), scannedAt: new Date().toISOString() };
  }

  async function target(paseo: Paseo, providerId: string, id: string) {
    const host = await context(paseo);
    const provider = host.providers.find(item => item.id === providerId);
    if (!provider?.family) throw new ConfigError(UNSUPPORTED);
    const spec = (await specsFor(provider, [])).find(item => sourceId(item) === id);
    if (!spec) throw new ConfigError("This configuration file is no longer available. Refresh and try again.");
    if (!spec.writable) throw new ConfigError("This configuration file is shown for reference and is not edited by this provider.");
    return { provider, family: provider.family, spec };
  }

  function write(t: Awaited<ReturnType<typeof target>>, expected: string, edit: (value: RecordValue) => Edit[], verify: (value: RecordValue) => void) {
    return writeFileChange({
      path: t.spec.path, format: t.spec.format, lenient: lenient(t.family), expected, backupDirectory: options.backupDirectory,
      initial: t.spec.initial, edit, verify,
    });
  }

  async function copilotList(t: Awaited<ReturnType<typeof target>>, change: (list: string[]) => string[] | null, expected?: string): Promise<string | undefined> {
    const path = copilotSettingsPath(t.provider.home, t.provider.env!);
    const settings = await loadFile(path, "json", true);
    if (settings.state !== "ok" && settings.state !== "absent") throw new ConfigError("Copilot settings.json could not be read, so on/off was not changed.");
    const next = change(nameList(settings.value, ["disabledMcpServers"]));
    if (!next) return undefined;
    return writeFileChange({
      path, format: "json", lenient: true, expected: expected ?? settings.revision, backupDirectory: options.backupDirectory,
      edit: () => [{ path: ["disabledMcpServers"], value: next }],
      verify: value => { if (JSON.stringify(nameList(value, ["disabledMcpServers"])) !== JSON.stringify(next)) throw new ConfigError("Copilot settings were not updated."); },
    });
  }

  function find(family: string, root: RecordValue, name: string): Located {
    const entry = locate(family, root).find(item => item.name === name);
    if (!entry) throw new ConfigError("This server no longer exists in the file. Refresh and try again.");
    return entry;
  }

  async function save(paseo: Paseo, input: McpSaveInput) {
    const t = await target(paseo, input.provider, input.sourceId);
    validateName(t.family, input.name);
    const renamed = input.originalName !== undefined && input.originalName !== input.name;
    const revision = await write(t, input.revision, root => {
      const entries = locate(t.family, root);
      const existing = input.originalName === undefined ? undefined : find(t.family, root, input.originalName);
      if ((existing === undefined || renamed) && entries.some(item => item.name === input.name)) throw new ConfigError("A server with this name already exists in this file.");
      const previous = existing ? decode(t.family, existing) : undefined;
      if (previous && !previous.editable) throw new ConfigError("This server uses settings this screen cannot edit. Change it in the file directly.");
      const value: Connection = { transport: input.server.transport, command: input.server.command, args: input.server.args, url: input.server.url, env: {}, headers: {} };
      const sameDestination = previous !== undefined && previous.transport === value.transport && (value.transport === "stdio" ? previous.command === value.command && JSON.stringify(previous.args) === JSON.stringify(value.args) : previous.url === value.url);
      const kept = [...Object.values(input.server.env), ...Object.values(input.server.headers)].includes(null);
      if (previous && kept && !sameDestination) throw new ConfigError("Connection details changed. Replace or remove saved values before saving.");
      value.env = value.transport === "stdio" ? resolveSecrets(input.server.env, previous?.env ?? {}) : {};
      value.headers = value.transport === "stdio" ? {} : resolveSecrets(input.server.headers, previous?.headers ?? {});
      validateConnection(t.family, value, familyTransports[t.family]!);
      const place = existing && !renamed ? { path: existing.path, layout: existing.layout } : existing ? { path: [...existing.path.slice(0, -1), input.name], layout: existing.layout } : newEntryPath(t.family, root, input.name);
      const next = encode(t.family, place, existing?.raw, value);
      if (!existing) return [{ path: place.path, value: next }];
      if (!renamed) return fieldEdits(existing.path, existing.raw, next);
      const lists = listPaths(t.family, root, existing.name);
      return [{ path: existing.path, value: undefined }, { path: place.path, value: next }, ...listEdits(root, lists, existing.name, input.name)];
    }, root => {
      const saved = locate(t.family, root).find(item => item.name === input.name);
      if (!saved || decode(t.family, saved).transport !== input.server.transport) throw new ConfigError("The change could not be verified, so it was not saved.");
    });
    if (renamed && familyKey(t.family) === "copilot") {
      try { await copilotList(t, list => list.includes(input.originalName!) ? list.map(item => item === input.originalName ? input.name : item) : null); }
      catch { return { revision, notice: "The server was renamed, but its off state in Copilot settings.json was not updated. Switch it off again if needed." }; }
    }
    return { revision };
  }

  async function remove(paseo: Paseo, input: { provider: string; sourceId: string; revision: string; name: string }) {
    const t = await target(paseo, input.provider, input.sourceId);
    const revision = await write(t, input.revision, root => {
      const existing = find(t.family, root, input.name);
      const lists = listPaths(t.family, root, existing.name);
      return [{ path: existing.path, value: undefined }, ...listEdits(root, lists, existing.name, undefined)];
    }, root => { if (locate(t.family, root).some(item => item.name === input.name)) throw new ConfigError("The server could not be removed."); });
    if (familyKey(t.family) === "copilot") {
      try { await copilotList(t, list => list.includes(input.name) ? list.filter(item => item !== input.name) : null); } catch { /* A stale name in disabledMcpServers has no effect once the server is gone. */ }
    }
    return { revision };
  }

  async function toggle(paseo: Paseo, input: { provider: string; sourceId: string; revision: string; name: string; enabled: boolean }) {
    const t = await target(paseo, input.provider, input.sourceId), key = familyKey(t.family);
    if (key === "copilot") {
      // Copilot keeps on/off in settings.json, so the revision the screen holds is that file's.
      const file = await loadFile(t.spec.path, t.spec.format, true);
      find(t.family, file.value, input.name);
      const revision = await copilotList(t, list => input.enabled ? list.filter(item => item !== input.name) : list.includes(input.name) ? null : [...list, input.name], input.revision);
      return { revision: revision ?? input.revision };
    }
    const revision = await write(t, input.revision, root => {
      const existing = find(t.family, root, input.name);
      if (key === "claude") {
        const edits = claudeToggle(root, input.name, input.enabled);
        if (!edits.length && !input.enabled) throw new ConfigError("Claude has no projects to store this setting in yet. Open Claude once, then try again.");
        return edits;
      }
      return [...entryToggle(t.family, existing, input.enabled), ...(key === "omp" ? ompToggleLists(root, input.name, input.enabled) : [])];
    }, root => { if (key === "claude" && claudeEnabled(root, input.name) !== input.enabled) throw new ConfigError("The change could not be verified, so it was not saved."); });
    return { revision };
  }

  // Each (server, provider) pair is committed to the earlier store right after its native write, so a later
  // failure never leaves a pair both in a provider file and on the injected list.
  async function move(paseo: Paseo, input: { revision: string }): Promise<McpMoveResult> {
    let revision = (await options.store.inventory()).revision;
    if (revision !== input.revision) throw new ConfigError("Saved Morphise servers changed elsewhere. Refresh and try again.");
    const definitions = await options.store.definitions();
    const host = await context(paseo, definitions.flatMap(server => server.providers));
    const results: McpMoveResult["results"] = [];
    for (const server of definitions) {
      for (const providerId of server.providers) {
        const provider = host.providers.find(item => item.id === providerId);
        const label = provider?.label ?? providerId;
        const skip = (reason: string) => results.push({ server: server.name, provider: label, moved: false, reason });
        if (!provider?.family) { skip(UNSUPPORTED); continue; }
        const family = provider.family;
        if (!familyTransports[family]!.includes(server.transport)) { skip(`${label} does not support ${transportNames[server.transport]} servers.`); continue; }
        if (!server.enabled && !togglesAtUserScope.has(familyKey(family))) { skip(`${label} cannot store a switched-off server in its user file.`); continue; }
        const spec = (await specsFor(provider, [])).find(item => item.primary);
        if (!spec) { skip("The user configuration file could not be located."); continue; }
        const value: Connection = { transport: server.transport, command: server.command, args: server.args, url: server.url, env: server.env, headers: server.headers };
        try {
          validateName(family, server.name);
          validateConnection(family, value, familyTransports[family]!);
          const file = await loadFile(spec.path, spec.format, lenient(family));
          if (file.state !== "ok" && file.state !== "absent") throw new ConfigError("The user configuration file could not be read.");
          const existing = locate(family, file.value).find(item => item.name === server.name);
          if (existing) {
            // Already present with the same connection (an earlier interrupted move, or a provider sharing this file).
            if (!sameConnection(decode(family, existing), value)) throw new ConfigError(`A different server named ${server.name} already exists in this file.`);
          } else {
            await write({ provider, family, spec }, file.revision, root => {
              if (locate(family, root).some(item => item.name === server.name)) throw new ConfigError(`A server named ${server.name} already exists in this file.`);
              const place = newEntryPath(family, root, server.name);
              const entry = encode(family, place, undefined, value);
              if (!server.enabled) for (const edit of entryToggle(family, place, false)) entry[edit.path[edit.path.length - 1]!] = edit.value;
              return [{ path: place.path, value: entry }];
            }, root => { if (!locate(family, root).some(item => item.name === server.name)) throw new ConfigError("The server could not be verified after writing."); });
          }
        } catch (error) { skip(error instanceof ConfigError ? error.message : "The user configuration file could not be written."); continue; }
        try {
          revision = (await options.store.removeProviders({ revision, moved: [{ id: server.id, providers: [providerId] }] })).revision;
          results.push({ server: server.name, provider: label, moved: true, reason: `In ${homeLabel(provider.home, spec.path)}.` });
        } catch {
          skip(`Written to ${homeLabel(provider.home, spec.path)}, but the earlier Morphise entry could not be updated. Refresh and move again.`);
          return { results };
        }
      }
    }
    return { results: results.slice(0, 10000) };
  }

  async function deleteLegacy(input: { id: string; revision: string }) {
    const stored = await options.store.inventory();
    if (stored.revision !== input.revision) throw new ConfigError("Saved Morphise servers changed elsewhere. Refresh and try again.");
    const server = stored.servers.find(item => item.id === input.id);
    if (!server) throw new ConfigError("This saved server no longer exists. Refresh and try again.");
    if (server.providers.length) throw new ConfigError("Move this server into provider files before deleting it.");
    return { revision: (await options.store.remove(input)).revision, notice: "Saved server deleted." };
  }

  // Only providers whose family has a status command and the daemon's default configuration location are asked,
  // because the CLI reads its own default files, not a custom provider's overridden ones.
  async function status(paseo: Paseo, input: { refresh: boolean }): Promise<McpStatus> {
    const host = await context(paseo);
    const providers: McpStatus["providers"] = {};
    await Promise.all(host.providers.map(async provider => {
      if (!provider.family || !["claude", "codex", "opencode", "opencode-v1", "opencode-v2"].includes(provider.family) || Object.keys(provider.env ?? {}).some(key => key !== "HOME")) return;
      const found = await statusReader.get(provider.family, input.refresh);
      if (found.size) providers[provider.id] = Object.fromEntries([...found].slice(0, 2000));
    }));
    return { providers };
  }

  // Same scope as status: the CLI signs in against its own default configuration, so only those providers.
  async function signIn(paseo: Paseo, input: { provider: string; name: string }) {
    const provider = (await context(paseo)).providers.find(item => item.id === input.provider);
    if (!provider?.family || !signInFamilies.has(provider.family) || Object.keys(provider.env ?? {}).some(key => key !== "HOME")) throw new ConfigError("Sign in to this server from the provider itself.");
    const spec = (await specsFor(provider, [])).find(item => item.primary);
    const file = spec ? await loadFile(spec.path, spec.format, lenient(provider.family)) : undefined;
    if (!file || file.state !== "ok" || !locate(provider.family, file.value).some(item => item.name === input.name)) throw new ConfigError("This server is not in the provider's configuration. Refresh and try again.");
    const started = await signInRunner.start(provider.family, input.name);
    if ("error" in started) throw new ConfigError(started.error);
    statusReader.forget(provider.family);
    return started;
  }

  return { list, save, remove, toggle, move, deleteLegacy, status, signIn, stop: signInRunner.stopAll };
}
