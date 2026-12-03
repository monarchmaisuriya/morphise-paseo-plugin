import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";
import { translate } from "./polish/i18n";

it("uses Morphise names in product messages in both languages", () => {
  expect(translate("en", "command.prefix", { action: "Open" })).toBe("Morphise: Open");
  expect(translate("zh", "command.prefix", { action: "打开" })).toBe("Morphise：打开");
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
