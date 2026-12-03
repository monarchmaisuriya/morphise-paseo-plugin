import { execFile } from "node:child_process";
import { mkdir, readFile, rename, stat, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { randomUUID } from "node:crypto";
import { z } from "zod";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { lastProviderCheck, providerUpdateSettings, providerVersions } from "../shared/provider-updates";
import { createProviderCheckSchedule } from "./provider-check-schedule";

const SOURCES = [{ id: "claude", url: "https://registry.npmjs.org/@anthropic-ai%2Fclaude-code/latest", instruction: "Use the installation method documented by Claude Code; Morphise does not install updates." }, { id: "codex", url: "https://registry.npmjs.org/@openai%2Fcodex/latest", instruction: "Use the installation method documented by Codex; Morphise does not install updates." }, { id: "opencode", url: "https://registry.npmjs.org/opencode-ai/latest", instruction: "Use the installation method documented by OpenCode; Morphise does not install updates." }] as const;
export function versionState(installed: string | null, latest: string | null): "current" | "update" | "unknown" | "newer" {
  if (!installed || !latest || !/^\d+\.\d+\.\d+$/.test(installed) || !/^\d+\.\d+\.\d+$/.test(latest)) return "unknown";
  const a = installed.split(".").map(Number), b = latest.split(".").map(Number);
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i]! < b[i]! ? "update" : "newer";
  return "current";
}
export function registerProviderUpdates(server: PluginServerContext) {
  const check = async (authorized: () => Promise<boolean> = async () => true) => ({ checkedAt: new Date().toISOString(), providers: await Promise.all(SOURCES.map(async (source) => {
    const notes: string[] = [];
    const installed = await new Promise<string | null>((resolve) => execFile(source.id, ["--version"], { timeout: 5000, maxBuffer: 32768 }, (error, stdout) => { if (error) { notes.push("Installed version unavailable on daemon PATH."); resolve(null); } else { const version = /\b(\d+\.\d+\.\d+(?:-[\w.-]+)?)\b/.exec(stdout)?.[1] ?? null; if (!version) notes.push("Installed version output was not recognized."); resolve(version); } }));
    let latest: string | null = null;
    if (!await authorized()) return { id: source.id, installed, latest, state: "unknown" as const, note: "Scheduled check authorization was revoked before the registry request.", instruction: source.instruction };
    try {
      const response = await fetch(source.url, { redirect: "error", signal: AbortSignal.timeout(5000) as RequestInit["signal"], headers: { Accept: "application/json" } });
      if (!response.ok) throw new Error(`Registry HTTP ${response.status}`);
      const reader = response.body?.getReader();
      if (!reader) throw new Error("Registry returned no body");
      let text = "", size = 0;
      try { for (;;) { const { done, value } = await reader.read(); if (done) break; size += value.byteLength; if (size > 262144) throw new Error("Registry metadata exceeded 256 KiB"); text += new TextDecoder().decode(value); } } finally { await reader.cancel(); }
      const data: unknown = JSON.parse(text);
      if (!data || typeof data !== "object" || !("version" in data) || typeof data.version !== "string" || !/^\d+\.\d+\.\d+$/.test(data.version)) throw new Error("Registry returned an unsupported version");
      latest = data.version;
    } catch (error) { notes.push(error instanceof Error ? error.message : String(error)); }
    return { id: source.id, installed, latest, state: versionState(installed, latest), note: notes.join(" ") || "Daemon PATH version compared with the npm stable channel; custom provider binaries may differ.", instruction: source.instruction };
  })) });
  server.handle(providerVersions, () => check());
  return check;
}

export function registerDailyProviderChecks(server: PluginServerContext, check: (authorized: () => Promise<boolean>) => Promise<unknown>) {
  const settings = server.registerSettings(providerUpdateSettings);
  const file = join(process.env.PASEO_HOME || join(homedir(), ".paseo"), "plugin-cache", "morphise", "provider-checks.json");
  const schema = z.object({ attemptedAt: z.number().finite().nonnegative(), result: z.unknown().optional() });
  let stopped = false;
  const authorized = async () => { const state = await settings.read(); return !stopped && state.status === "ready" && state.values.daily; };
  const read = async () => { try { if ((await stat(file)).size > 524288) throw new Error("Provider check state exceeds 512 KiB; scheduled checks stopped"); return schema.parse(JSON.parse(await readFile(file, "utf8"))); } catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return null; throw error; } };
  server.handle(lastProviderCheck, async () => { const record = await read(); return { attemptedAt: record?.attemptedAt ?? null, result: record?.result === undefined ? null : JSON.stringify(record.result) }; });
  const schedule = createProviderCheckSchedule({
    enabled: authorized,
    now: Date.now,
    read,
    write: async (record) => { const text = JSON.stringify(record); if (Buffer.byteLength(text) > 524288) throw new Error("Provider check result exceeds 512 KiB; result was not stored"); await mkdir(dirname(file), { recursive: true, mode: 0o700 }); const temporary = `${file}.${randomUUID()}.tmp`; await writeFile(temporary, text, { mode: 0o600 }); await rename(temporary, file); },
    check: () => check(authorized),
  });
  const tick = () => { if (!stopped) void schedule.tick().catch((error: unknown) => console.error("[morphise] Daily provider check failed", error)); };
  const unsubscribe = settings.subscribe(tick);
  const timer = setInterval(tick, 3600000);
  tick();
  return () => { stopped = true; clearInterval(timer); unsubscribe(); };
}
