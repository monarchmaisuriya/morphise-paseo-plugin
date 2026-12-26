import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { isBuiltin } from "node:module";
import path from "node:path";
import { test } from "vitest";
import { fileURLToPath } from "node:url";
import ts from "typescript";

const ROOT = fileURLToPath(new URL("../..", import.meta.url));

/** What Paseo's plugin compiler supplies itself. It resolves everything else from the plugin's own folder. */
const HOST = /^(@getpaseo\/plugin(\/(client|client\/ui|server))?|zod|react|react-native|@tanstack\/react-query)$/;

function sources(): string[] {
  const nested = ["client", "server", "shared"].flatMap((folder) =>
    readdirSync(path.join(ROOT, folder, "team"), { recursive: true, encoding: "utf8" }).map((file) => path.join(folder, "team", file)),
  );
  return nested.filter((file) => /\.tsx?$/.test(file));
}

// A gallery or Git install is a bare checkout: npm dependencies are missing, and the compiler rejects
// type imports it cannot resolve. A local checkout has node_modules, so it hides the mistake.
test("plugin code imports only what Paseo provides", () => {
  const files = sources();
  assert.ok(files.length > 10);
  const missing: string[] = [];
  for (const file of files) {
    const source = ts.createSourceFile(file, readFileSync(path.join(ROOT, file), "utf8"), ts.ScriptTarget.Latest, true);
    const check = (specifier: string, typeOnly: boolean) => {
      if (specifier.startsWith(".") || isBuiltin(specifier) || HOST.test(specifier)) return;
      missing.push(`${file}: ${specifier}`);
    };
    const visit = (node: ts.Node): void => {
      if (ts.isImportDeclaration(node)) {
        check((node.moduleSpecifier as ts.StringLiteral).text, node.importClause?.isTypeOnly ?? false);
      } else if (ts.isExportDeclaration(node) && node.moduleSpecifier) {
        check((node.moduleSpecifier as ts.StringLiteral).text, node.isTypeOnly);
      } else if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
        check((node.argument.literal as ts.StringLiteral).text, true);
      } else if (ts.isCallExpression(node) && node.expression.kind === ts.SyntaxKind.ImportKeyword) {
        const [target] = node.arguments;
        if (target && ts.isStringLiteral(target)) check(target.text, false);
      }
      ts.forEachChild(node, visit);
    };
    visit(source);
  }
  assert.deepEqual(missing, []);
});
