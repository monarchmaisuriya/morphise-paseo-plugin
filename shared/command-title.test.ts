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
])("names %j by its telling part", (command, title) => { expect(commandTitle(command)).toBe(title); });

it("reads a long run of assignments quickly", () => {
  const start = Date.now();
  commandTitle(`A=${"$(x)".repeat(3000)}"`); commandTitle(`cd ${"a ".repeat(5000)}"`);
  expect(Date.now() - start).toBeLessThan(500);
});
