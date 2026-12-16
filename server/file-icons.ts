/// <reference types="node" />
import { readFile } from "node:fs/promises";
import { basename, join } from "node:path";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { type IconEntry, readFileIcons } from "../shared/file-icons";
import { dependencyFolder } from "./polish/media/plugin-require";

// The daemon side of shared/file-icons.ts: Material Icon Theme's manifest, matched the way VS Code matches it, and its SVGs, read once each.

export interface IconManifest {
  iconDefinitions: Record<string, { iconPath: string }>;
  file: string;
  folder: string;
  folderExpanded: string;
  fileExtensions: Record<string, string>;
  fileNames: Record<string, string>;
  folderNames: Record<string, string>;
  folderNamesExpanded: Record<string, string>;
  languageIds: Record<string, string>;
}

// VS Code assigns these extensions to a language rather than naming an icon for them, so the theme lists them under languageIds.
const LANGUAGE_OF: Record<string, string> = {
  ts: "typescript", mts: "typescript", cts: "typescript", js: "javascript", cjs: "javascript", yml: "yaml", yaml: "yaml", html: "html",
  php: "php", ps1: "powershell", sh: "shellscript", bat: "bat", cmd: "bat", txt: "plaintext", rb: "ruby", py: "python", sql: "sql",
  xml: "xml", md: "markdown", json: "json", jsonc: "jsonc", css: "css", scss: "scss", less: "less", java: "java", c: "c", cpp: "cpp",
  cs: "csharp", go: "go", rs: "rust", swift: "swift", kt: "kotlin", lua: "lua", r: "r", dockerfile: "dockerfile", vue: "vue",
};

/** The theme's icon id for a file or folder name, as VS Code picks it: the exact name, then the longest extension, then the language. */
export function iconId(manifest: IconManifest, { name, kind }: IconEntry): string | null {
  const lower = name.toLowerCase();
  if (kind !== "file") {
    const named = (kind === "folder-open" ? manifest.folderNamesExpanded : manifest.folderNames)[lower];
    return named ?? (kind === "folder-open" ? manifest.folderExpanded : manifest.folder);
  }
  const exact = manifest.fileNames[lower];
  if (exact) return exact;
  const parts = lower.split(".");
  for (let index = 1; index < parts.length; index++) {
    const extension = parts.slice(index).join(".");
    const byExtension = manifest.fileExtensions[extension];
    if (byExtension) return byExtension;
  }
  const language = LANGUAGE_OF[parts.length > 1 ? parts.at(-1)! : lower];
  return (language && manifest.languageIds[language]) || manifest.file;
}

/** Reads the theme from its package folder: the manifest once, each SVG on first use. */
export function createIconTheme(folder: () => Promise<string>) {
  let manifest: Promise<IconManifest> | null = null;
  const svgs = new Map<string, Promise<string | null>>();
  const load = () => (manifest ??= folder().then(async (dir) => JSON.parse(await readFile(join(dir, "dist", "material-icons.json"), "utf8")) as IconManifest));
  const svg = async (id: string) => {
    if (!svgs.has(id)) svgs.set(id, (async () => {
      const [dir, theme] = await Promise.all([folder(), load()]);
      const path = theme.iconDefinitions[id]?.iconPath;
      // Only a file inside the theme's own icons folder.
      return path ? readFile(join(dir, "icons", basename(path)), "utf8").catch(() => null) : null;
    })());
    return svgs.get(id)!;
  };
  return async (entries: readonly IconEntry[]) => {
    const theme = await load();
    const index = new Map<string, number>();
    const out: string[] = [];
    const icons: (number | null)[] = [];
    for (const entry of entries) {
      const id = iconId(theme, entry);
      if (!id) { icons.push(null); continue; }
      if (!index.has(id)) {
        const markup = await svg(id);
        if (!markup) { icons.push(null); continue; }
        index.set(id, out.length);
        out.push(markup);
      }
      icons.push(index.get(id)!);
    }
    return { svgs: out, icons };
  };
}

export const iconTheme = createIconTheme(async () => dependencyFolder("material-icon-theme"));

export function registerFileIcons(server: PluginServerContext) {
  server.handle(readFileIcons, ({ entries }) => iconTheme(entries));
}
