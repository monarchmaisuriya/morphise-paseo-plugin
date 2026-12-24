import { execFile } from "node:child_process";
import { access, stat } from "node:fs/promises";
import { constants } from "node:fs";
import { delimiter, extname, join } from "node:path";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { editorTargets, openInEditor } from "../shared/files";
import { revealPath } from "./files";

const EDITORS = { vscode: { label: "Visual Studio Code", app: "/Applications/Visual Studio Code.app" }, cursor: { label: "Cursor", app: "/Applications/Cursor.app" }, zed: { label: "Zed", app: "/Applications/Zed.app" }, textedit: { label: "TextEdit", app: "/System/Applications/TextEdit.app" } } as const;
export async function editorExecutable(target: keyof typeof EDITORS, platform = process.platform, path = process.env.PATH ?? "", exists: (path: string) => Promise<boolean> = async (path) => { try { await access(path, constants.X_OK); return true; } catch (error) { if (["ENOENT", "EACCES", "ENOTDIR"].includes((error as NodeJS.ErrnoException).code ?? "")) return false; throw error; } }): Promise<string | null> {
  if (target === "textedit") return null;
  const candidates: string[] = [];
  if (platform === "darwin" && target === "vscode") candidates.push("/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code");
  const names = target === "vscode" ? ["code"] : target === "zed" ? ["zed", "zeditor"] : [];
  if (platform !== "win32") for (const directory of path.split(delimiter).filter((entry) => entry.startsWith("/"))) for (const name of names) candidates.push(join(directory, name));
  else if (target === "zed") for (const directory of path.split(";").filter((entry) => /^[a-z]:[\\/]/i.test(entry))) candidates.push(`${directory.replace(/[\\/]$/, "")}\\zed.exe`);
  for (const candidate of candidates) if (await exists(candidate)) return candidate;
  return null;
}
export function editorCliArguments(target: "vscode" | "zed", path: string, line?: number): string[] {
  return target === "vscode" && line ? ["--goto", `${path}:${line}`] : [line ? `${path}:${line}` : path];
}
export function editorArguments(target: keyof typeof EDITORS, path: string, line?: number): string[] {
  const file = line && target !== "textedit" ? `${path}:${line}` : path;
  if (!line || target === "textedit") return ["-a", EDITORS[target].app, path];
  return ["-a", EDITORS[target].app, "--args", ...(target === "vscode" || target === "cursor" ? ["--goto"] : []), file];
}
async function targets() {
  const found = await Promise.all(Object.entries(EDITORS).map(async ([id, editor]) => { if (await editorExecutable(id as keyof typeof EDITORS)) return { id, label: editor.label }; if (process.platform !== "darwin") return null; try { await access(editor.app, constants.R_OK); return { id, label: editor.label }; } catch (error) { if ((error as NodeJS.ErrnoException).code === "ENOENT") return null; throw error; } }));
  return found.filter((value) => value !== null);
}
export function registerEditorTargets(server: PluginServerContext) {
  server.handle(editorTargets, async () => ({ targets: await targets(), location: "daemon" as const }));
  server.handle(openInEditor, async ({ path, target, line, folder }) => {
    if (!(await targets()).some((entry) => entry.id === target)) throw new Error("The selected editor is not installed on this daemon; refresh editor choices");
    const info = await stat(path);
    // A folder (a project's) opens as a whole in a code editor; folders always have execute bits, so the rule below is for files only.
    if (folder) {
      if (!info.isDirectory()) throw new Error("Select a folder to open in an editor");
      if (target === "textedit") throw new Error("TextEdit cannot open a folder");
    } else if (!info.isFile()) throw new Error("Select a regular text file to open in an editor");
    if (!folder && (process.platform !== "win32" && (info.mode & 0o111) !== 0) || /\.(app|exe|com|bat|cmd|ps1|sh|command|js|mjs|cjs|py|rb)$/i.test(extname(path))) {
      const result = await revealPath({ path });
      if (!result.ok) throw new Error(result.reason);
      return { opened: false, revealed: true };
    }
    const executable = await editorExecutable(target);
    if (line && (!executable || target === "textedit")) throw new Error("This editor's line-navigation CLI was not discovered; leave Line empty or install its official CLI");
    const program = executable ?? "/usr/bin/open";
    const args = executable && (target === "vscode" || target === "zed") ? editorCliArguments(target, path, line) : editorArguments(target, path);
    await new Promise<void>((resolve, reject) => execFile(program, args, { timeout: 10000 }, (error) => error ? reject(error) : resolve()));
    return { opened: true, revealed: false };
  });
}
