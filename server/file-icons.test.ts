import { expect, it } from "vitest";
import { iconId, iconTheme } from "./file-icons";

it("names icons as VS Code's Material Icon Theme does: exact name, longest extension, language, then the plain file", async () => {
  const look = (entries: Parameters<typeof iconTheme>[0]) => iconTheme(entries);
  const { svgs, icons } = await look([
    { name: "package.json", kind: "file" }, { name: "app.test.ts", kind: "file" }, { name: "index.ts", kind: "file" }, { name: "main.py", kind: "file" },
    { name: "Dockerfile", kind: "file" }, { name: "notes.unknownext", kind: "file" }, { name: "src", kind: "folder" }, { name: "src", kind: "folder-open" },
    { name: "my-thing", kind: "folder" }, { name: "index.ts", kind: "file" },
  ]);
  expect(icons.every((icon) => icon !== null)).toBe(true);
  expect(icons[2]).toBe(icons[9]);
  expect(new Set(icons).size).toBe(svgs.length);
  for (const svg of svgs) expect(svg.startsWith("<svg")).toBe(true);
  expect(icons[0]).not.toBe(icons[5]);
  expect(icons[1]).not.toBe(icons[2]);
  expect(icons[6]).not.toBe(icons[7]);
  expect(icons[6]).not.toBe(icons[8]);
});

it("matches names case-insensitively and prefers the exact file name over the extension", () => {
  const manifest = { iconDefinitions: {}, file: "file", folder: "folder", folderExpanded: "folder-open", fileExtensions: { json: "json", "test.ts": "test-ts" }, fileNames: { "package.json": "nodejs" }, folderNames: { src: "folder-src" }, folderNamesExpanded: { src: "folder-src-open" }, languageIds: { typescript: "typescript" } };
  expect(iconId(manifest, { name: "PACKAGE.JSON", kind: "file" })).toBe("nodejs");
  expect(iconId(manifest, { name: "x.json", kind: "file" })).toBe("json");
  expect(iconId(manifest, { name: "a.test.ts", kind: "file" })).toBe("test-ts");
  expect(iconId(manifest, { name: "a.ts", kind: "file" })).toBe("typescript");
  expect(iconId(manifest, { name: "README", kind: "file" })).toBe("file");
  expect(iconId(manifest, { name: "Src", kind: "folder-open" })).toBe("folder-src-open");
  expect(iconId(manifest, { name: "other", kind: "folder" })).toBe("folder");
});
