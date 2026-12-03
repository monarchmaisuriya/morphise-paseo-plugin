import { execFile } from "node:child_process";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { providerVersions } from "../shared/provider-updates";

const SOURCES = [{ id: "claude", url: "https://registry.npmjs.org/@anthropic-ai%2Fclaude-code/latest", instruction: "Use the installation method documented by Claude Code; Morphise does not install updates." }, { id: "codex", url: "https://registry.npmjs.org/@openai%2Fcodex/latest", instruction: "Use the installation method documented by Codex; Morphise does not install updates." }, { id: "opencode", url: "https://registry.npmjs.org/opencode-ai/latest", instruction: "Use the installation method documented by OpenCode; Morphise does not install updates." }] as const;
export function versionState(installed: string | null, latest: string | null): "current" | "update" | "unknown" | "newer" {
  if (!installed || !latest || !/^\d+\.\d+\.\d+$/.test(installed) || !/^\d+\.\d+\.\d+$/.test(latest)) return "unknown";
  const a = installed.split(".").map(Number), b = latest.split(".").map(Number);
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i]! < b[i]! ? "update" : "newer";
  return "current";
}
export function registerProviderUpdates(server: PluginServerContext) {
  server.handle(providerVersions, async () => ({ checkedAt: new Date().toISOString(), providers: await Promise.all(SOURCES.map(async (source) => {
    const notes: string[] = [];
    const installed = await new Promise<string | null>((resolve) => execFile(source.id, ["--version"], { timeout: 5000, maxBuffer: 32768 }, (error, stdout) => { if (error) { notes.push("Installed version unavailable on daemon PATH."); resolve(null); } else { const version = /\b(\d+\.\d+\.\d+(?:-[\w.-]+)?)\b/.exec(stdout)?.[1] ?? null; if (!version) notes.push("Installed version output was not recognized."); resolve(version); } }));
    let latest: string | null = null;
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
  })) }));
}
