import { expect, it, vi } from "vitest";
import type { PluginServerContext } from "@getpaseo/plugin/server";
const boundary = vi.hoisted(() => ({ mode: 0, file: true, missing: false, failure: false, launched: [] as unknown[][], revealed: [] as string[] }));
vi.mock("node:fs/promises", () => ({ access: async () => { if (boundary.missing) throw Object.assign(new Error("missing"), { code: "ENOENT" }); }, stat: async () => ({ mode: boundary.mode, isFile: () => boundary.file, isDirectory: () => !boundary.file }) }));
vi.mock("node:child_process", () => ({ execFile: (...args: unknown[]) => { boundary.launched.push(args.slice(0, 3)); (args[3] as (error: Error | null) => void)(boundary.failure ? new Error("launch failed") : null); } }));
vi.mock("./files", () => ({ revealPath: async ({ path }: { path: string }) => { boundary.revealed.push(path); return { ok: true }; } }));
import { editorArguments, editorCliArguments, editorExecutable, registerEditorTargets } from "./editor-targets";

it("discovers only fixed executable names and passes a line target as one argument", async () => {
  expect(await editorExecutable("vscode", "linux", "/usr/bin:/opt/bin", async (path) => path === "/opt/bin/code")).toBe("/opt/bin/code");
  expect(await editorExecutable("cursor", "linux", "/usr/bin", async () => true)).toBeNull();
  expect(await editorExecutable("vscode", "win32", "C:\\bin", async () => true)).toBeNull();
  expect(await editorExecutable("zed", "win32", "C:\\Tools;D:\\Apps", async (path) => path === "D:\\Apps\\zed.exe")).toBe("D:\\Apps\\zed.exe");
  expect(await editorExecutable("vscode", "linux", ".:relative:/missing", async () => false)).toBeNull();
  expect(editorCliArguments("vscode", "/work/a b.txt", 42)).toEqual(["--goto", "/work/a b.txt:42"]);
  expect(editorCliArguments("zed", "/work/a b.txt", 42)).toEqual(["/work/a b.txt:42"]);
});

it("passes paths as one argument and opens TextEdit documents rather than application arguments", () => {
  expect(editorArguments("textedit", "/work/a b.txt")).toEqual(["-a", "/System/Applications/TextEdit.app", "/work/a b.txt"]);
  expect(editorArguments("vscode", "/work/a b.ts", 42)).toEqual(["-a", "/Applications/Visual Studio Code.app", "--args", "--goto", "/work/a b.ts:42"]);
});

it.skipIf(process.platform !== "darwin")("enforces safety and failure outcomes through the registered editor handler", async () => {
  const handlers = new Map<string, (input: object) => Promise<unknown>>();
  registerEditorTargets({ handle: (contract: { name: string }, handler: (input: object) => Promise<unknown>) => handlers.set(contract.name, handler) } as unknown as PluginServerContext);
  const open = handlers.get("files.editor.open")!;
  expect(await open({ path: "/work/notes.txt", target: "textedit" })).toEqual({ opened: true, revealed: false });
  expect(boundary.launched).toHaveLength(1);
  boundary.mode = 0o100;
  expect(await open({ path: "/work/executable", target: "textedit" })).toEqual({ opened: false, revealed: true });
  boundary.mode = 0;
  expect(await open({ path: "/work/code.py", target: "textedit" })).toEqual({ opened: false, revealed: true });
  expect(boundary.launched).toHaveLength(1);
  expect(boundary.revealed).toEqual(["/work/executable", "/work/code.py"]);
  boundary.file = false;
  await expect(open({ path: "/work/folder", target: "textedit" })).rejects.toThrow("regular text file");
  boundary.file = true; boundary.missing = true;
  await expect(open({ path: "/work/notes.txt", target: "textedit" })).rejects.toThrow("not installed");
  boundary.missing = false; boundary.failure = true;
  await expect(open({ path: "/work/notes.txt", target: "textedit" })).rejects.toThrow("launch failed");
});

it.skipIf(process.platform !== "darwin")("opens a project folder in a code editor only when asked for a folder", async () => {
  const handlers = new Map<string, (input: object) => Promise<unknown>>();
  registerEditorTargets({ handle: (contract: { name: string }, handler: (input: object) => Promise<unknown>) => handlers.set(contract.name, handler) } as unknown as PluginServerContext);
  const open = handlers.get("files.editor.open")!;
  Object.assign(boundary, { mode: 0o40755, file: false, missing: false, failure: false, launched: [], revealed: [] });
  expect(await open({ path: "/work/project", target: "vscode", folder: true })).toEqual({ opened: true, revealed: false });
  expect(boundary.launched).toEqual([["/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code", ["/work/project"], { timeout: 10000 }]]);
  await expect(open({ path: "/work/project", target: "textedit", folder: true })).rejects.toThrow("TextEdit cannot open a folder");
  boundary.file = true;
  await expect(open({ path: "/work/notes.txt", target: "vscode", folder: true })).rejects.toThrow("Select a folder");
  expect(boundary.revealed).toEqual([]);
});
