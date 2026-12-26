import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { test } from "vitest";
import { fileURLToPath } from "node:url";
import { en } from "../../client/team/locales/en";
import { zhCN } from "../../client/team/locales/zh-CN";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

function flatten(tree: object, prefix = ""): Map<string, string> {
  const flat = new Map<string, string>();
  for (const [key, value] of Object.entries(tree)) {
    if (typeof value === "string") flat.set(prefix + key, value);
    else for (const entry of flatten(value, `${prefix}${key}.`)) flat.set(...entry);
  }
  return flat;
}

const placeholders = (text: string) => [...new Set(text.match(/\{\{\w+\}\}/g))].sort();

function source(folder: string): string {
  return readdirSync(path.join(ROOT, folder, "team"), { recursive: true, encoding: "utf8" })
    .filter((file) => /\.tsx?$/.test(file))
    .map((file) => readFileSync(path.join(ROOT, folder, "team", file), "utf8"))
    .join("\n");
}

test("Chinese covers every English string", () => {
  const english = flatten(en);
  const chinese = flatten(zhCN);
  // Chinese has one plural form, `_other`.
  const expected = [...english.keys()].filter((key) => !key.endsWith("_one")).sort();
  assert.deepEqual([...chinese.keys()].sort(), expected);
  for (const [key, text] of chinese) assert.deepEqual(placeholders(text), placeholders(english.get(key)!), key);
});

// Paseo throws on an unknown key only when it draws that text.
test("every translation key in the client exists, and every string is used", () => {
  const english = flatten(en);
  const known = new Set([...english.keys()].map((key) => key.replace(/_(one|other)$/, "")));
  const client = source("client");
  const used = [...client.matchAll(/(?:\bt|messages\.message)\(\s*"([\w.]+)"/g)].map(([, key]) => key);
  assert.ok(used.length > 200);
  assert.deepEqual([...new Set(used)].filter((key) => !known.has(key)), []);
  // Keys such as `status.${name}` are built at run time, so their last part is enough.
  const code = client.replace(/export const (en|zhCN) = [\s\S]*?\n\}(?: as const)?;/g, "");
  const unused = [...known].filter((key) => {
    if (code.includes(`"${key}"`)) return false;
    const group = key.slice(0, key.lastIndexOf(".") + 1);
    return !group || !code.includes(`\`${group}`);
  });
  assert.deepEqual(unused, []);
});

// client/server-text.ts recognizes these by their English wording.
test("the server still sends the wording the client translates", () => {
  const server = source("server") + source("shared");
  const table = readFileSync(path.join(ROOT, "client/team/server-text.ts"), "utf8");
  const fixed = table.slice(table.indexOf("FIXED_ACTIVITY"), table.indexOf("TOOL_VERBS"));
  const activities = [...fixed.matchAll(/^ {2}"?([^":\n]+)"?: "activity\./gm)].map(([, text]) => text);
  assert.ok(activities.length > 5);
  const errors = [...table.matchAll(/^ {2}\[\/(.+?)\/,/gm)].flatMap(([, pattern]) =>
    pattern.replaceAll("\\.", ".").split(/\(\.\+\)|\(\\S\+\)/),
  );
  assert.ok(errors.length > 5);
  assert.deepEqual([...activities, ...errors].filter((text) => !server.includes(text)), []);
});
