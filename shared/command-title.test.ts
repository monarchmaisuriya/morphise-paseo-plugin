import { expect, it } from "vitest";
import { commandTitle } from "./command-title";

it.each([
  ["npm run lint", "npm run lint"],
  ["cd ~/.claude/skills/orchestrator && grep -n x craft.md", "grep -n x craft.md"],
  ["cd /w; npm test", "npm test"],
  ["S=/private/tmp/x\nexport A=1 B=\"two words\"\n# note\nnpx vitest run a.test.ts", "npx vitest run a.test.ts"],
  ["CI=1 npm test", "npm test"],
  ["git -C /Users/me/work/repo merge --ff-only origin/main", "git merge --ff-only origin/main"],
  ["rmdir /Users/me/work/repo/.claude/worktrees", "rmdir …/worktrees"],
  ["curl https://example.com/a/b/c", "curl https://example.com/a/b/c"],
  ["cat server/deep/folder/file.ts", "cat server/deep/folder/file.ts"],
  ["npm ci\nnpm test", "npm ci …"],
  ["cd /w/app", "cd /w/app"],
  ["A=1", "A=1"],
  ["python3 - <<'E'\nimport json, os\npath = 'a.json'\nfor row in json.load(open(path)): print(row)\nE", "python3: for row in json.load(open(path)): print(row)"],
  ["cd /w && python3 -I - <<'PY'\n# Count the rows\nprint(1)\nPY\nnpm test", "python3 -I: Count the rows"],
  ["node <<EOF\nconst fs = require('fs')\nfs.rmSync('x')\nEOF", "node: fs.rmSync('x')"],
  ["python3 - <<'E'\nimport os\nE", "python3 …"],
  ["cat > notes.md <<'E'\n# Title\nE", "cat > notes.md …"],
])("names %j by its telling part", (command, title) => { expect(commandTitle(command)).toBe(title); });

it("has no title for an empty command", () => { expect([commandTitle(""), commandTitle("  \n ")]).toEqual(["", ""]); });

it("reads a long run of assignments quickly", () => {
  const start = Date.now();
  commandTitle(`A=${"$(x)".repeat(3000)}"`); commandTitle(`cd ${"a ".repeat(5000)}"`);
  expect(Date.now() - start).toBeLessThan(500);
});
