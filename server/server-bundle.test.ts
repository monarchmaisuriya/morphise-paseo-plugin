import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { join, resolve } from "node:path";
import { build } from "esbuild";
import { expect, it } from "vitest";

// Mirrors the daemon's server compile (Paseo packages/server/src/server/plugins/compiler-build.ts):
// cjs, platform node, no mainFields override, so a dependency whose `main` esbuild cannot follow fails here first.
it("bundles and loads the server entry the way Paseo compiles plugin servers", async () => {
  const root = resolve(__dirname, "..");
  const result = await build({
    absWorkingDir: root, entryPoints: [join(root, "index.server.ts")], bundle: true, format: "cjs", platform: "node", target: "node20", jsx: "automatic",
    loader: { ".svg": "text" }, write: false, logLevel: "silent", external: ["@getpaseo/plugin", "@getpaseo/plugin/*", "sharp", "@img/*"],
  });
  // Written inside the package so externals resolve from its node_modules, as they do for the daemon.
  const dir = await mkdtemp(join(root, "node_modules", ".server-bundle-"));
  try {
    const file = join(dir, "server.cjs");
    await writeFile(file, result.outputFiles[0]!.text);
    // The plugin SDK and native image modules are provided by the daemon at runtime; here they resolve from devDependencies.
    expect(typeof createRequire(join(root, "package.json"))(file)).toBe("object");
  } finally { await rm(dir, { recursive: true, force: true }); }
}, 60_000);
