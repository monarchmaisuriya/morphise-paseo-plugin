import { expect, it } from "vitest";
import { LANGUAGES, translate } from "../../shared/polish/i18n";
import { WORDS } from "./selection/strings";
import { currentLanguage } from "./i18n";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

it("ships English messages only and renders English independently of the app locale", () => {
  expect(LANGUAGES).toEqual(["en"]);
  expect(Object.keys(WORDS)).toEqual(["en"]);
  expect(currentLanguage()).toBe("en");
  expect(translate("en", "chat.image")).toBe("Image");
});

it("does not subscribe Morphise product copy to the host locale or ship Chinese message tables", () => {
  const root = resolve(__dirname, "../..");
  expect(readFileSync(resolve(root, "index.client.tsx"), "utf8")).not.toContain("followLocale");
  expect(readFileSync(resolve(root, "client/polish/web.register.ts"), "utf8")).not.toContain("i18n.subscribe");
  expect(readFileSync(resolve(root, "shared/polish/i18n.ts"), "utf8")).not.toMatch(/[\p{Script=Han}]/u);
  expect(readFileSync(resolve(root, "client/polish/selection/strings.ts"), "utf8")).not.toMatch(/[\p{Script=Han}]/u);
});
