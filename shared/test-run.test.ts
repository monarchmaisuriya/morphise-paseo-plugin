import { describe, expect, it } from "vitest";
import { exitCodeOf, runsTests, testOutcome, type ShellResult } from "./test-run";

const ran = (command: string, extra: Partial<ShellResult> = {}): ShellResult => ({ command, output: "", status: "completed", exitCode: 0, ...extra });
const failed = (command: string, extra: Partial<ShellResult> = {}) => ran(command, { status: "failed", exitCode: 1, ...extra });

describe("runsTests", () => {
  it.each(["npm test", "npm run test:unit", "pnpm -s test", "yarn test", "npx vitest run a.test.ts", "CI=1 npx jest", "python3 -m pytest -q", "uv run pytest", "go test ./...", "cargo test", "cd app && npm test 2>&1 | tail -5", "npm ci\nnpm test", "timeout 120 npm test", "timeout -k 5 2m npx vitest run", "pnpm --filter web test", "pnpm --filter=web run test", "pnpm -r test", "npm --prefix client test", "npm test -w web", "yarn workspace web test", "node --test", "node --import tsx --test a.ts", "(npm test)", "(cd web && npm test)", "! npm test"])("sees tests in %s", (command) => expect(runsTests(command)).toBe(true));
  it.each(["npm run build", "cat vitest.config.ts", "git commit -m 'npm test'", "echo \"run npm test\"", "vitest --version", "npm run testimonials", "grep -r jest .", "pnpm --filter test build", "node test.js", "timeout 5 npm run build"])("sees none in %s", (command) => expect(runsTests(command)).toBe(false));
});

describe("a file written in the same call", () => {
  const write = "python3 - <<'E'\n# one of this plugin's tools\nE\n";
  it("does not hide a later test run behind its apostrophe", () => {
    expect(runsTests(`${write}npm test\necho 'done'`)).toBe(true);
    expect(testOutcome(ran(`${write}npx vitest run | tail -3; echo 'done'`, { output: " Test Files  1 passed (1)\n      Tests  5 passed (5)\n" }))).toBe("passed");
  });
  it("is not a test run itself", () => { expect(runsTests("cat > notes.md <<EOF\nnpm test\nEOF")).toBe(false); });
});

describe("testOutcome", () => {
  it("trusts the exit code of a plain command or a && chain", () => {
    expect(testOutcome(ran("npm test"))).toBe("passed");
    expect(testOutcome(ran("npm run typecheck && npm test 2>&1"))).toBe("passed");
    expect(testOutcome(failed("cd app && npm test"))).toBe("failed");
  });
  it("does not blame the tests when another command in the chain may have failed", () => {
    expect(testOutcome(failed("npm run build && npm test"))).toBeNull();
  });
  it("does not trust an exit code that a pipe, ; or || can hide", () => {
    for (const command of ["npm test | tail -5", "npm test; echo done", "npm test || true"]) expect(testOutcome(ran(command))).toBeNull();
  });
  it("reads the runner's summary behind a pipe", () => {
    const vitest = "\u001b[2m Test Files \u001b[22m 1 passed (1)\n      Tests  5 passed (5)\n";
    expect(testOutcome(ran("npx vitest run | tail -6", { output: vitest }))).toBe("passed");
    expect(testOutcome(ran("npx vitest run | tail -6", { output: " Test Files  1 failed | 3 passed (4)\n      Tests  9 passed (9)\n" }))).toBe("failed");
    expect(testOutcome(ran("npx jest || true", { output: "Test Suites: 1 failed, 1 total\nTests:       1 failed, 5 passed, 6 total\n" }))).toBe("failed");
    expect(testOutcome(ran("pytest | tail -1", { output: "===== 2 failed, 3 passed in 0.12s =====" }))).toBe("failed");
    expect(testOutcome(ran("go test ./... | tail", { output: "ok  \ta/b\t0.3s\nFAIL\ta/c\t0.1s\nFAIL\n" }))).toBe("failed");
  });
  it("does not believe a passed line when a filter may have dropped the failed one", () => {
    expect(testOutcome(ran("npx vitest run | grep passed", { output: " Test Files  1 passed (1)\n Tests  5 passed (5)" }))).toBeNull();
    expect(testOutcome(ran("npx vitest run | tail -3", { output: "      Tests  5 passed (5)\n" }))).toBeNull();
  });
  it("gives no answer for a run that has not ended, was refused, or was stopped", () => {
    expect(testOutcome(ran("npm test", { exitCode: null, output: "Command running in background with ID: b1" }))).toBeNull();
    expect(testOutcome(ran("npm test &"))).toBeNull();
    expect(testOutcome(failed("npm test", { exitCode: null, output: "The user doesn't want to proceed with this tool use." }))).toBeNull();
    expect(testOutcome(ran("npm test", { status: "canceled" }))).toBeNull();
    expect(testOutcome(ran("npm test", { status: "running" }))).toBeNull();
  });
  it("reads a wrapped, grouped or filtered run", () => {
    for (const command of ["timeout 120 npm test", "(cd web && npm test)", "pnpm --filter web test"]) { expect(testOutcome(ran(command))).toBe("passed"); expect(testOutcome(failed(command))).toBe("failed"); }
  });
  it("sees a run inside a loop or a condition, and does not call one left running passed", () => {
    const loop = 'for n in 1 2 3; do (npx vitest run --shard=$n/3 > t$n.log 2>&1; echo "$?" >> t$n.log) & done; wait';
    for (const command of [loop, "for p in a b; do npm test; done", "if npm test; then echo ok; fi"]) { expect(runsTests(command)).toBe(true); expect(testOutcome(ran(command))).toBeNull(); }
    expect(runsTests("echo do npm test")).toBe(false);
  });
  it("does not read a negated run's exit code, nor one that says the command never ran or was stopped", () => {
    expect(testOutcome(ran("! npm test"))).toBeNull();
    expect(testOutcome(failed("! npm test"))).toBeNull();
    for (const exitCode of [124, 126, 127, 130, 137, 143]) expect(testOutcome(failed("timeout 5 npm test", { exitCode }))).toBeNull();
  });
  it("reads a long run of blank lines quickly", () => {
    const from = performance.now();
    testOutcome(ran("npm test | tail", { output: "\n".repeat(50_000) }));
    expect(performance.now() - from).toBeLessThan(500);
  });
  it("reads Claude's calls, which carry no exit code of their own", () => {
    expect(testOutcome(ran("npm test", { exitCode: null, output: "all good" }))).toBe("passed");
    expect(testOutcome(failed("npm test", { exitCode: null, output: "Exit code 1\nboom" }))).toBe("failed");
    expect(exitCodeOf({ exitCode: null, output: "Exit code 127\nnot found" })).toBe(127);
  });
});
