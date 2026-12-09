import type { McpTransport } from "../../shared/mcp-config";
import { record } from "./context";

type RecordValue = Record<string, unknown>;
export type KeyPath = string[];
// One change to a parsed configuration document; value undefined removes the key.
export interface Edit { path: KeyPath; value: unknown }
export interface Located { name: string; path: KeyPath; raw: RecordValue; layout?: "v1" | "current" }
export interface Connection { transport: McpTransport; command: string; args: string[]; url: string; env: Record<string, string>; headers: Record<string, string> }
export interface Decoded extends Omit<Connection, "transport"> { transport: McpTransport | "unknown"; editable: boolean; extraKeys: string[] }
export class ConfigError extends Error {}

const known: Record<string, string[]> = {
  claude: ["type", "command", "args", "env", "url", "headers"],
  codex: ["command", "args", "env", "url", "http_headers", "enabled"],
  opencode: ["type", "command", "environment", "url", "headers", "enabled", "disabled"],
  pi: ["type", "command", "args", "env", "url", "headers", "enabled"],
  omp: ["type", "command", "args", "env", "url", "headers", "enabled"],
  copilot: ["type", "command", "args", "env", "url", "headers", "tools"],
  antigravity: ["command", "args", "env", "serverUrl", "url", "headers", "disabled"],
  muse: ["transport", "command", "args", "env", "url", "headers", "enabled"],
};
const opencodeReserved = ["servers", "timeout", "enabled", "disabled", "$schema"];
export function familyKey(family: string): string { return family.startsWith("opencode") ? "opencode" : family; }

function at(root: unknown, path: KeyPath): unknown {
  let value = root;
  for (const key of path) { if (!record(value) || !Object.hasOwn(value, key)) return undefined; value = value[key]; }
  return value;
}
function mapEntries(root: RecordValue, path: KeyPath, layout?: Located["layout"], skip: string[] = []): Located[] {
  const map = at(root, path);
  if (!record(map)) return [];
  return Object.entries(map).filter(([name, raw]) => record(raw) && !skip.includes(name)).map(([name, raw]) => ({ name, path: [...path, name], raw: raw as RecordValue, ...(layout ? { layout } : {}) }));
}
function container(family: string, root: RecordValue): KeyPath {
  switch (familyKey(family)) {
    case "codex": return ["mcp_servers"];
    case "muse": return ["mcp_servers"];
    case "pi": return record(root["mcp-servers"]) && !record(root.mcpServers) ? ["mcp-servers"] : ["mcpServers"];
    default: return ["mcpServers"];
  }
}
export function locate(family: string, root: RecordValue): Located[] {
  if (familyKey(family) === "opencode") {
    return [...mapEntries(root, ["mcp", "servers"], "current"), ...mapEntries(root, ["mcp"], "v1", opencodeReserved)];
  }
  return mapEntries(root, container(family, root));
}

export function newEntryPath(family: string, root: RecordValue, name: string): { path: KeyPath; layout?: Located["layout"] } {
  if (familyKey(family) === "opencode") return record(at(root, ["mcp", "servers"])) ? { path: ["mcp", "servers", name], layout: "current" } : { path: ["mcp", name], layout: "v1" };
  return { path: [...container(family, root), name] };
}

const strings = (value: unknown): value is string[] => Array.isArray(value) && value.every(item => typeof item === "string");
const stringMap = (value: unknown): value is Record<string, string> => record(value) && Object.values(value).every(item => typeof item === "string");

export function decode(family: string, located: Located): Decoded {
  const raw = located.raw, key = familyKey(family);
  let transport: Decoded["transport"] = "unknown", command = "", args: unknown = [], url: unknown = "", env: unknown = {}, headers: unknown = {};
  const kind = key === "muse" ? raw.transport : raw.type;
  if (key === "opencode") {
    transport = kind === "local" ? "stdio" : kind === "remote" ? "http" : Array.isArray(raw.command) ? "stdio" : typeof raw.url === "string" ? "http" : "unknown";
    if (strings(raw.command)) { command = raw.command[0] ?? ""; args = raw.command.slice(1); } else if (raw.command !== undefined) args = null;
    env = raw.environment ?? {};
  } else {
    if (kind === "stdio" || kind === "local") transport = "stdio";
    else if (kind === "http" || kind === "streamable-http" || kind === "streamable_http") transport = "http";
    else if (kind === "sse") transport = key === "codex" || key === "pi" || key === "antigravity" || key === "muse" ? "unknown" : "sse";
    else if (kind === undefined) transport = typeof raw.command === "string" ? "stdio" : typeof (raw.url ?? raw.serverUrl) === "string" && key !== "claude" ? "http" : "unknown";
    if (typeof raw.command === "string") command = raw.command; else if (raw.command !== undefined) args = null;
    if (raw.args !== undefined) args = raw.args;
    env = raw.env ?? {};
  }
  url = key === "antigravity" ? raw.serverUrl ?? raw.url ?? "" : raw.url ?? "";
  headers = (key === "codex" ? raw.http_headers : raw.headers) ?? {};
  const editable = transport !== "unknown" && strings(args) && typeof url === "string" && stringMap(env) && stringMap(headers);
  const extraKeys = Object.keys(raw).filter(name => !known[key].includes(name)).slice(0, 100);
  return { transport, command, args: strings(args) ? args : [], url: typeof url === "string" ? url : "", env: stringMap(env) ? env : {}, headers: stringMap(headers) ? headers : {}, editable, extraKeys };
}

// Entry-level on/off flag. Claude and Copilot keep on/off outside the entry and are handled by the caller.
export function entryEnabled(family: string, located: Located): boolean | null {
  const raw = located.raw, key = familyKey(family);
  if (key === "antigravity") return raw.disabled === true ? false : true;
  if (key === "opencode") {
    if (located.layout === "current") return raw.disabled === true ? false : true;
    return raw.enabled === false ? false : true;
  }
  if (key === "codex" || key === "pi" || key === "omp") return raw.enabled === false ? false : true;
  if (key === "muse") return typeof raw.enabled === "boolean" ? raw.enabled : null;
  return null;
}

export function entryToggle(family: string, located: { path: KeyPath; layout?: Located["layout"] }, enabled: boolean): Edit[] {
  const key = familyKey(family);
  if (key === "antigravity" || (key === "opencode" && located.layout === "current")) return [{ path: [...located.path, "disabled"], value: enabled ? undefined : true }];
  if (key === "opencode" || key === "codex" || key === "pi" || key === "omp" || key === "muse") return [{ path: [...located.path, "enabled"], value: enabled }];
  throw new ConfigError("This provider does not store on/off in this file.");
}

// Structural only: each provider owns its own naming rules, and existing entries must stay editable.
export function validateName(family: string, name: string): void {
  if (!name || name.length > 256 || /[\u0000-\u001f\u007f]/.test(name)) throw new ConfigError("Use 1-256 characters without control characters for the server name.");
  if (["__proto__", "prototype", "constructor"].includes(name) || (familyKey(family) === "opencode" && opencodeReserved.includes(name))) throw new ConfigError("This server name is reserved. Choose another name.");
}

export function validateConnection(family: string, value: Connection, transports: readonly McpTransport[]): void {
  if (!transports.includes(value.transport)) throw new ConfigError("This provider does not support the selected transport.");
  if (value.transport === "stdio" && !value.command.trim()) throw new ConfigError("Enter a command.");
  if (value.transport !== "stdio" && !value.url.trim()) throw new ConfigError("Enter a server URL.");
  if ([value.command, value.url, ...value.args, ...Object.values(value.env), ...Object.values(value.headers)].some(item => item.includes("\0"))) throw new ConfigError("Remove null characters from the server settings.");
  if (/[\r\n]/.test(value.url) || Object.values(value.headers).some(item => /[\r\n]/.test(item))) throw new ConfigError("Remove line breaks from the URL and header values.");
  if (Object.keys(value.env).some(name => !name || /[=\u0000-\u001f\u007f]/.test(name))) throw new ConfigError("Environment variable keys cannot be empty or contain = or control characters.");
  const headerKeys = Object.keys(value.headers);
  if (headerKeys.some(name => !name || /[:\s\u0000-\u001f\u007f]/.test(name)) || new Set(headerKeys.map(name => name.toLowerCase())).size !== headerKeys.length) throw new ConfigError("Header keys must be unique and cannot contain spaces, colons or control characters.");
  if (familyKey(family) === "codex" && value.transport === "stdio" && Object.keys(value.headers).length) throw new ConfigError("Local process servers cannot have headers.");
}

// Field-level edits so comments and unrelated keys inside an existing entry survive.
export function fieldEdits(path: KeyPath, previous: RecordValue | undefined, next: RecordValue): Edit[] {
  if (!previous) return [{ path, value: next }];
  const names = new Set([...Object.keys(previous), ...Object.keys(next)]);
  return [...names].filter(name => JSON.stringify(previous[name]) !== JSON.stringify(next[name])).map(name => ({ path: [...path, name], value: next[name] }));
}

export function encode(family: string, target: { layout?: Located["layout"] }, previous: RecordValue | undefined, value: Connection): RecordValue {
  const key = familyKey(family), next: RecordValue = { ...(previous ?? {}) };
  const stdio = value.transport === "stdio";
  const set = (name: string, item: unknown) => { if (item === undefined) delete next[name]; else next[name] = item; };
  const map = (item: Record<string, string>) => Object.keys(item).length ? item : undefined;
  if (key === "opencode") {
    set("type", stdio ? "local" : "remote");
    set("command", stdio ? [value.command, ...value.args] : undefined);
    set("environment", stdio ? map(value.env) : undefined);
    set("url", stdio ? undefined : value.url);
    set("headers", stdio ? undefined : map(value.headers));
    if (!previous) set(target.layout === "current" ? "disabled" : "enabled", target.layout === "current" ? false : true);
  } else if (key === "muse") {
    set("transport", stdio ? "stdio" : "streamable_http");
    set("command", stdio ? value.command : undefined); set("args", stdio ? value.args : undefined); set("env", stdio ? map(value.env) : undefined);
    set("url", stdio ? undefined : value.url); set("headers", stdio ? undefined : map(value.headers));
    if (!previous) set("enabled", true);
  } else {
    const typed = key === "claude" || key === "copilot" || key === "omp" || (key === "pi" && previous?.type !== undefined);
    if (key === "copilot") set("type", stdio ? (previous?.type === "local" ? "local" : "stdio") : value.transport);
    else if (typed) set("type", stdio ? (previous?.type === undefined ? undefined : "stdio") : value.transport);
    else if (key === "codex" || key === "antigravity") set("type", undefined);
    set("command", stdio ? value.command : undefined);
    set("args", stdio ? (key === "copilot" || value.args.length || previous?.args !== undefined ? value.args : undefined) : undefined);
    set("env", stdio ? map(value.env) : undefined);
    const urlKey = key === "antigravity" ? (previous?.url !== undefined && previous.serverUrl === undefined ? "url" : "serverUrl") : "url";
    set("url", undefined); set("serverUrl", undefined);
    if (!stdio) set(urlKey, value.url);
    const headerKey = key === "codex" ? "http_headers" : "headers";
    set(headerKey, stdio ? undefined : map(value.headers));
    if (key === "copilot" && next.tools === undefined) set("tools", ["*"]);
  }
  return next;
}

// Renames or removes a server name inside string lists that live in the same document.
export function listEdits(root: RecordValue, lists: KeyPath[], from: string, to: string | undefined): Edit[] {
  const edits: Edit[] = [];
  for (const path of lists) {
    const list = at(root, path);
    if (!Array.isArray(list) || !list.includes(from)) continue;
    const next = list.flatMap(item => item === from ? (to === undefined || list.includes(to) ? [] : [to]) : [item]);
    edits.push({ path, value: next });
  }
  return edits;
}

// Name lists that refer to user-level servers in the same file; a rename or delete keeps them in step.
export function sameDocumentLists(family: string, root: RecordValue): KeyPath[] {
  const key = familyKey(family);
  if (key === "omp") return [["disabledServers"], ["enabledServers"]];
  // A project with its own private server of the same name owns that list entry.
  if (key === "claude" && record(root.projects)) return Object.keys(root.projects).map(project => ["projects", project, "disabledMcpServers"]);
  return [];
}

export function ompListState(root: RecordValue, name: string): boolean | undefined {
  if (Array.isArray(root.disabledServers) && root.disabledServers.includes(name)) return false;
  if (Array.isArray(root.enabledServers) && root.enabledServers.includes(name)) return true;
  return undefined;
}

export function ompToggleLists(root: RecordValue, name: string, enabled: boolean): Edit[] {
  const remove = enabled ? "disabledServers" : "enabledServers";
  const list = root[remove];
  return Array.isArray(list) && list.includes(name) ? [{ path: [remove], value: list.filter(item => item !== name) }] : [];
}

export function nameList(root: unknown, path: KeyPath): string[] {
  const list = at(root, path);
  return Array.isArray(list) ? list.filter((item): item is string => typeof item === "string") : [];
}
export { at as valueAt };

export function sameConnection(decoded: Decoded, value: Connection): boolean {
  return decoded.transport === value.transport && decoded.command === value.command && decoded.url === value.url
    && JSON.stringify(decoded.args) === JSON.stringify(value.args) && JSON.stringify(decoded.env) === JSON.stringify(value.env) && JSON.stringify(decoded.headers) === JSON.stringify(value.headers);
}

// Claude keeps on/off per project (https://code.claude.com/docs/en/mcp, "Disable a server without removing it"):
// `projects[<path>].disabledMcpServers`. A user-level server counts as off when every project that does not define
// its own server of that name lists it, and switching it applies to all of those projects.
function claudeProjects(root: RecordValue, name: string): string[] {
  const projects = root.projects;
  if (!record(projects)) return [];
  return Object.keys(projects).filter(project => !record(at(root, ["projects", project, "mcpServers", name])));
}
export function claudeEnabled(root: RecordValue, name: string): boolean {
  const projects = claudeProjects(root, name);
  if (!projects.length) return true;
  return !projects.every(project => nameList(root, ["projects", project, "disabledMcpServers"]).includes(name));
}
export function claudeToggle(root: RecordValue, name: string, enabled: boolean): Edit[] {
  return claudeProjects(root, name).flatMap(project => {
    const path = ["projects", project, "disabledMcpServers"], list = nameList(root, path);
    if (enabled) return list.includes(name) ? [{ path, value: list.filter(item => item !== name) }] : [];
    return list.includes(name) ? [] : [{ path, value: [...list, name] }];
  });
}
