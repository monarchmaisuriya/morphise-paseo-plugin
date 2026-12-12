import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { expect, it } from "vitest";

// Morphise's web restyles find Paseo's own parts by their test IDs. When Paseo renames or removes one, the restyle silently stops
// applying. Given a Paseo checkout of the release Morphise targets (PASEO_SOURCE), this lists every exact ID the restyles query
// and fails on any the app no longer draws.
const PASEO_SOURCE = process.env.PASEO_SOURCE;
const WEB = resolve(__dirname);
const ROOT = resolve(__dirname, "../../..");
const SOURCES = [WEB, join(ROOT, "client/nav-buttons.ts")];
// IDs Morphise or other plugins render themselves, or that only exist inside Morphise's own fixtures.
const OWN = /^(morphise|botwise|datawise|memorise|contextualise|computerise|quick-chat|workbench|tasks|plugin-sidebar)-/;

function files(path: string): string[] {
  if (statSync(path).isFile()) return [path];
  return readdirSync(path).flatMap((name) => files(join(path, name))).filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file));
}

function queried(): string[] {
  const ids = new Set<string>();
  for (const file of SOURCES.flatMap(files)) for (const match of readFileSync(file, "utf8").matchAll(/data-testid="([A-Za-z0-9_-]+)"/g)) if (!OWN.test(match[1]!)) ids.add(match[1]!);
  return [...ids].sort();
}

function drawn(root: string): string {
  return files(join(root, "packages/app/src")).map((file) => readFileSync(file, "utf8")).join("\n");
}

it("finds the Paseo IDs the web restyles query", () => {
  expect(queried()).toEqual(expect.arrayContaining(["sidebar-footer", "sidebar-nav-scroll", "left-sidebar-resize-handle"]));
});

it.skipIf(!PASEO_SOURCE)("every Paseo test ID the web restyles query still exists in the targeted Paseo source", () => {
  const app = drawn(PASEO_SOURCE!);
  const literal = (id: string) => app.includes(`"${id}"`) || app.includes(`\`${id}\``) || app.includes(`'${id}'`);
  // Paseo derives some IDs from a component's own (`${testID}-panel`): the base must exist and the suffix must be composed.
  const composed = (id: string) => [...id.matchAll(/-/g)].some(({ index }) => literal(id.slice(0, index)) && app.includes(`}${id.slice(index)}\``));
  const missing = queried().filter((id) => !literal(id) && !composed(id));
  expect(missing).toEqual([]);
});
