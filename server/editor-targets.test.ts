import { expect, it, vi } from "vitest";
import type { PluginServerContext } from "@getpaseo/plugin/server";
const boundary = vi.hoisted(() => ({ mode: 0, file: true, missing: false, failure: false, launched: [] as unknown[][], revealed: [] as string[] }));
vi.mock("node:fs/promises", () => ({ access: async () => { if (boundary.missing) throw Object.assign(new Error("missing"), { code: "ENOENT" }); }, stat: async () => ({ mode: boundary.mode, isFile: () => boundary.file }) }));
vi.mock("node:child_process", () => ({ execFile: (...args: unknown[]) => { boundary.launched.push(args.slice(0, 3)); (args[3] as (error: Error | null) => void)(boundary.failure ? new Error("launch failed") : null); } }));
vi.mock("./files", () => ({ revealPath: async ({ path }: { path: string }) => { boundary.revealed.push(path); return { ok: true }; } }));
import { editorArguments, registerEditorTargets } from "./editor-targets";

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
