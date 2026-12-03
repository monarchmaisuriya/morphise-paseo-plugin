import { execFile } from "node:child_process";
import { access, stat } from "node:fs/promises";
import { constants } from "node:fs";
import { extname } from "node:path";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { editorTargets, openInEditor } from "../shared/files";
import { revealPath } from "./files";

const EDITORS = { vscode: { label: "Visual Studio Code", app: "/Applications/Visual Studio Code.app" }, cursor: { label: "Cursor", app: "/Applications/Cursor.app" }, zed: { label: "Zed", app: "/Applications/Zed.app" }, textedit: { label: "TextEdit", app: "/System/Applications/TextEdit.app" } } as const;
export function editorArguments(target: keyof typeof EDITORS, path: string, line?: number): string[] {
  const file = line && target !== "textedit" ? `${path}:${line}` : path;
  if (!line || target === "textedit") return ["-a", EDITORS[target].app, path];
  return ["-a", EDITORS[target].app, "--args", ...(target === "vscode" || target === "cursor" ? ["--goto"] : []), file];
}
async function targets() {
  if (process.platform !== "darwin") return [];
  const found = await Promise.all(Object.entries(EDITORS).map(async ([id, editor]) => { try { await access(editor.app, constants.R_OK); return { id, label: editor.label }; } catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return null; throw error; } }));
  return found.filter((value) => value !== null);
}
export function registerEditorTargets(server: PluginServerContext) {
  server.handle(editorTargets, async () => ({ targets: await targets(), location: "daemon" as const }));
  server.handle(openInEditor, async ({ path, target, line }) => {
    if (!(await targets()).some((entry) => entry.id === target)) throw new Error("The selected editor is not installed on this daemon; refresh editor choices");
    const info = await stat(path);
    if (!info.isFile()) throw new Error("Select a regular text file to open in an editor");
    if ((info.mode & 0o111) !== 0 || /\.(app|exe|com|bat|cmd|ps1|sh|command|js|mjs|cjs|py|rb)$/i.test(extname(path))) {
      const result = await revealPath({ path });
      if (!result.ok) throw new Error(result.reason);
      return { opened: false, revealed: true };
    }
    await new Promise<void>((resolve, reject) => execFile("/usr/bin/open", editorArguments(target, path, line), { timeout: 10000 }, (error) => error ? reject(error) : resolve()));
    return { opened: true, revealed: false };
  });
}
