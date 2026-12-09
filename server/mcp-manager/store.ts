import { createHash, randomUUID } from "node:crypto";
import { constants } from "node:fs";
import { lstat, mkdir, open, rename, unlink } from "node:fs/promises";
import { join, resolve } from "node:path";
import { z } from "zod";
import { mcpSaveSchema, mcpServerSchema, mcpUrl, type McpList, type McpSave, type McpServer } from "../../shared/mcp-manager";

const maxFileBytes = 1024 * 1024;
const maxEntryBytes = 64 * 1024;
const documentSchema = z.object({ version: z.literal(1), servers: z.array(mcpServerSchema).max(100) }).strict();
const removeSchema = z.object({ id: z.string().uuid(), revision: z.string() }).strict();
const queues = new Map<string, Promise<void>>();
class StoreError extends Error {}
const invalid = () => new StoreError("MCP server configuration is invalid.");
const revisionOf = (bytes: Buffer) => createHash("sha256").update(bytes).digest("hex");

function validate(server: McpServer) {
  if (Buffer.byteLength(JSON.stringify(server)) > maxEntryBytes) throw new StoreError("MCP server exceeds the size limit.");
  const providers = new Set(server.providers);
  if (server.providers.some((provider) => !provider.trim()) || providers.size !== server.providers.length || (server.enabled && providers.size === 0)) throw invalid();
  if (server.transport === "stdio") {
    if (!server.command.trim() || server.command.includes("\0") || server.args.some((arg) => arg.includes("\0")) || server.url !== "" || Object.keys(server.headers).length) throw invalid();
  } else {
    if (!mcpUrl.safeParse(server.url).success || server.command !== "" || server.args.length || Object.keys(server.env).length) throw invalid();
    try { new URL(server.url); } catch { throw invalid(); }
  }
  if (Object.keys(server.env).some((key) => !/^[A-Za-z_][A-Za-z0-9_]*$/.test(key) || ["__proto__", "prototype", "constructor"].includes(key))) throw invalid();
  if (Object.values(server.env).some((value) => value.includes("\0")) || Object.values(server.headers).some((value) => /[\0\r\n]/.test(value))) throw invalid();
  const headerKeys = Object.keys(server.headers);
  if (headerKeys.some((key) => !/^[!#$%&'*+.^_`|~0-9A-Za-z-]+$/.test(key)) || new Set(headerKeys.map((key) => key.toLowerCase())).size !== headerKeys.length) throw invalid();
}

function validateServers(servers: McpServer[]) {
  if (servers.length > 100) throw new StoreError("MCP server count exceeds the limit.");
  if (new Set(servers.map((server) => server.id)).size !== servers.length || new Set(servers.map((server) => server.name)).size !== servers.length) throw new StoreError("MCP server names and identifiers must be unique.");
  servers.forEach(validate);
}

function view(revision: string, servers: McpServer[]): McpList {
  return { revision, servers: servers.map(({ env, headers, ...server }) => ({ ...server, envKeys: Object.keys(env), headerKeys: Object.keys(headers) })) };
}

function patchValues(patch: Record<string, string | null>, previous: Record<string, string>) {
  return Object.fromEntries(Object.entries(patch).map(([key, value]) => {
    if (value === null && !Object.hasOwn(previous, key)) throw new StoreError("A retained MCP value no longer exists.");
    return [key, value === null ? previous[key] : value];
  }));
}

export function createMcpStore(directory: string) {
  const dir = resolve(directory), file = join(dir, "servers.json");

  async function secureDirectory() {
    await mkdir(dir, { recursive: true, mode: 0o700 });
    const info = await lstat(dir);
    if (!info.isDirectory() || info.isSymbolicLink()) throw new StoreError("MCP storage directory is unsafe.");
    const handle = await open(dir, constants.O_RDONLY | constants.O_NOFOLLOW | constants.O_DIRECTORY);
    try { await handle.chmod(0o700); } finally { await handle.close(); }
  }

  async function read() {
    await secureDirectory();
    let info;
    try { info = await lstat(file); } catch (error) {
      if ((error as NodeJS.ErrnoException).code === "ENOENT") return { revision: "empty", servers: [] as McpServer[] };
      throw error;
    }
    if (!info.isFile() || info.isSymbolicLink()) throw new StoreError("MCP storage file is unsafe.");
    if (info.size > maxFileBytes) throw new StoreError("MCP storage exceeds the size limit.");
    const handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW);
    let bytes: Buffer;
    try {
      if (!(await handle.stat()).isFile()) throw new StoreError("MCP storage file is unsafe.");
      await handle.chmod(0o600);
      const buffer = Buffer.alloc(maxFileBytes + 1);
      let length = 0;
      while (length < buffer.length) {
        const { bytesRead } = await handle.read(buffer, length, buffer.length - length, null);
        if (bytesRead === 0) break;
        length += bytesRead;
      }
      if (length > maxFileBytes) throw new StoreError("MCP storage exceeds the size limit.");
      bytes = buffer.subarray(0, length);
    } finally { await handle.close(); }
    let raw: unknown;
    try { raw = JSON.parse(bytes.toString("utf8")); } catch { throw new StoreError("MCP storage is corrupt."); }
    const parsed = documentSchema.safeParse(raw);
    if (!parsed.success) throw new StoreError("MCP storage is corrupt.");
    validateServers(parsed.data.servers);
    return { revision: revisionOf(bytes), servers: parsed.data.servers };
  }

  async function write(servers: McpServer[]) {
    validateServers(servers);
    const bytes = Buffer.from(JSON.stringify({ version: 1, servers }));
    if (bytes.length > maxFileBytes) throw new StoreError("MCP storage exceeds the size limit.");
    const temporary = join(dir, `.${randomUUID()}.tmp`);
    const handle = await open(temporary, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
    let renamed = false;
    try {
      try {
        await handle.chmod(0o600);
        await handle.writeFile(bytes);
        await handle.sync();
      } finally { await handle.close(); }
      await rename(temporary, file);
      renamed = true;
    } finally { if (!renamed) await unlink(temporary); }
    return view(revisionOf(bytes), servers);
  }

  async function safe<T>(action: () => Promise<T>): Promise<T> {
    try { return await action(); } catch (error) {
      if (error instanceof StoreError) throw error;
      throw new StoreError("MCP storage operation failed.");
    }
  }

  function mutate(action: () => Promise<McpList>) {
    const result = (queues.get(dir) ?? Promise.resolve()).then(() => safe(async () => {
      await secureDirectory();
      const lockFile = join(dir, "servers.lock");
      let lock;
      try {
        lock = await open(lockFile, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | constants.O_NOFOLLOW, 0o600);
      } catch (error) {
        // A crash leaves this lock in place. Remove it manually only with all owning daemons stopped.
        if ((error as NodeJS.ErrnoException).code === "EEXIST") throw new StoreError("MCP configuration has an active or interrupted update. See README lock recovery before retrying.");
        throw error;
      }
      try { return await action(); } finally {
        try { await lock.close(); } finally { await unlink(lockFile); }
      }
    }));
    const settled = result.then(() => {}, () => {});
    queues.set(dir, settled);
    void settled.then(() => { if (queues.get(dir) === settled) queues.delete(dir); });
    return result;
  }

  return {
    async inventory(): Promise<McpList> {
      return safe(async () => {
        let handle;
        try { handle = await open(file, constants.O_RDONLY | constants.O_NOFOLLOW); }
        catch (error) {
          if ((error as NodeJS.ErrnoException).code === "ENOENT") return { revision: "empty", servers: [] };
          throw error;
        }
        try {
          const info = await handle.stat();
          if (!info.isFile() || info.size > maxFileBytes) throw new StoreError("MCP storage is unsafe or exceeds the size limit.");
          const bytes = Buffer.alloc(maxFileBytes + 1);
          let length = 0;
          while (length < bytes.length) {
            const result = await handle.read(bytes, length, bytes.length - length, null);
            if (!result.bytesRead) break;
            length += result.bytesRead;
          }
          if (length > maxFileBytes) throw new StoreError("MCP storage exceeds the size limit.");
          const source = bytes.subarray(0, length);
          const parsed = documentSchema.safeParse(JSON.parse(source.toString("utf8")));
          if (!parsed.success) throw new StoreError("MCP storage is corrupt.");
          validateServers(parsed.data.servers);
          return view(revisionOf(source), parsed.data.servers);
        } finally { await handle.close(); }
      });
    },
    async list(): Promise<McpList> {
      await queues.get(dir);
      return safe(async () => { const current = await read(); return view(current.revision, current.servers); });
    },
    save(input: McpSave): Promise<McpList> {
      return mutate(async () => {
        const parsed = mcpSaveSchema.safeParse(input);
        if (!parsed.success) throw invalid();
        const data = parsed.data, current = await read();
        if (data.revision !== current.revision) throw new StoreError("MCP configuration changed elsewhere. Reload and try again.");
        const previous = current.servers.find((server) => server.id === data.id);
        if (data.id && !previous) throw new StoreError("MCP server no longer exists.");
        const { revision: _revision, env, headers, ...fields } = data;
        if ((data.transport === "stdio" ? Object.keys(headers) : Object.keys(env)).length) throw invalid();
        if (data.transport === "stdio" ? data.url !== "" : data.command !== "" || data.args.length !== 0) throw invalid();
        const sameTransport = previous?.transport === data.transport;
        // Retention binds to exact keys and connection details, not just the server ID.
        const sameDestination = sameTransport && (data.transport === "stdio"
          ? previous.command === data.command && JSON.stringify(previous.args) === JSON.stringify(data.args)
          : previous.url === data.url);
        if (previous && !sameDestination && [...Object.values(env), ...Object.values(headers)].includes(null)) throw new StoreError("Connection details changed. Replace or remove saved values before saving.");
        const server: McpServer = {
          ...fields, id: data.id ?? randomUUID(),
          command: data.transport === "stdio" ? data.command : "", args: data.transport === "stdio" ? data.args : [], url: data.transport === "stdio" ? "" : data.url,
          env: data.transport === "stdio" ? patchValues(env, sameTransport ? previous!.env : {}) : {},
          headers: data.transport === "stdio" ? {} : patchValues(headers, sameTransport ? previous!.headers : {}),
        };
        const servers = previous ? current.servers.map((entry) => entry.id === server.id ? server : entry) : [...current.servers, server];
        return write(servers);
      });
    },
    remove(input: { id: string; revision: string }): Promise<McpList> {
      return mutate(async () => {
        const parsed = removeSchema.safeParse(input);
        if (!parsed.success) throw invalid();
        const current = await read();
        if (parsed.data.revision !== current.revision) throw new StoreError("MCP configuration changed elsewhere. Reload and try again.");
        if (!current.servers.some((server) => server.id === parsed.data.id)) throw new StoreError("MCP server no longer exists.");
        return write(current.servers.filter((server) => server.id !== parsed.data.id));
      });
    },
    // Drops providers whose native configuration now holds the server; an entry with no providers left is deleted.
    removeProviders(input: { revision: string; moved: { id: string; providers: string[] }[] }): Promise<McpList> {
      return mutate(async () => {
        const current = await read();
        if (input.revision !== current.revision) throw new StoreError("MCP configuration changed elsewhere. Reload and try again.");
        const servers = current.servers.flatMap((server) => {
          const moved = input.moved.find((item) => item.id === server.id);
          if (!moved) return [server];
          const providers = server.providers.filter((provider) => !moved.providers.includes(provider));
          return providers.length ? [{ ...server, providers }] : [];
        });
        return write(servers);
      });
    },
    async definitions(): Promise<McpServer[]> {
      await queues.get(dir);
      return safe(async () => (await read()).servers);
    },
  };
}
