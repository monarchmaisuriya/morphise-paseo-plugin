import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";
import { translate } from "./polish/i18n";

it("uses Morphise names in product messages in English", () => {
  expect(translate("en", "command.prefix", { action: "Open" })).toBe("Morphise: Open");
  expect(translate("en", "prefs.row.phoneChat")).toBe("Morphise rows");
  expect(translate("en", "nav.update.restarting")).toBe("Restarting Morphise…");
});

it("keeps upstream names only in credits and source provenance in current settings", () => {
  const root = resolve(__dirname, "..");
  const settings = readFileSync(resolve(root, "client/forms/polish-tabs.tsx"), "utf8").split("\n").filter((line) => !line.trim().startsWith("//")).join("\n");
  expect(settings).not.toContain("Chat Polish");
  const tabs = readFileSync(resolve(root, "client/forms/tabs.tsx"), "utf8");
  expect(tabs).toContain('name: "Chat Polish", author: "Hieu Le"');
  expect(tabs).not.toContain('"Dusk (Chat Polish)"');
  expect(readFileSync(resolve(root, "NOTICE.md"), "utf8")).toContain("## Chat Polish");
});

// The upstream plugin's name appears only in credits (NOTICE, README and OVERVIEW tables, Settings credits),
// in each ported file's first-line provenance comment, and as the legacy identifiers older agents and browsers still hold.
it("names the product Morphise in source outside credits, provenance and legacy identifiers", () => {
  const root = resolve(__dirname, "..")
  const upstream = /chat[ _-]?polish/i
  const allowed = [
    /^\/\/ Ported from Chat Polish \(lthieu96\/paseo-chat-polish, MIT, see NOTICE\.md\)/,
    /name: "Chat Polish", author: "Hieu Le"/,
    /^export const LEGACY_HTML_SERVER = "chat_polish"/,
    /^const LEGACY_KEY = "chat-polish\.phoneChat"/,
    // A comment inside Clawd Glass's copied stylesheet (client/clawd-glass/web.ts), kept as written upstream.
    /^\/\* Guard against generic combobox padding from chat-polish on the two-pane wrapper \*\/$/,
  ]
  const files = (dir: string): string[] => readdirSync(join(root, dir), { withFileTypes: true }).flatMap((entry) => entry.isDirectory() ? files(join(dir, entry.name)) : /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name) ? [join(dir, entry.name)] : [])
  const offenders = ["client", "server", "shared", "index.client.tsx", "index.server.ts"].flatMap((path) => path.includes(".") ? [path] : files(path)).flatMap((file) =>
    readFileSync(join(root, file), "utf8").split("\n").flatMap((line, index) => upstream.test(line) && !allowed.some((rule) => rule.test(line.trim())) ? [`${file}:${index + 1}`] : []))
  expect(offenders).toEqual([])
})
