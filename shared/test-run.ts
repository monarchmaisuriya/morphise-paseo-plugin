// Whether a shell command ran a project's tests, and how they ended. Only what can be read safely counts: `npm test | tail`
// exits 0 even when a test fails, so there the runner's own summary line decides, and without one the answer is null.

export type TestOutcome = "passed" | "failed";
export interface ShellResult { command: string; output: string; status: "running" | "completed" | "failed" | "canceled"; exitCode: number | null }

const ESCAPES = /\u001b\[[0-9;?]*[ -/]*[@-~]/g;
export const plainText = (value: string) => value.replace(ESCAPES, "");

const RUNNER = /^(?:(?:npx|bunx|pnpm exec|pnpm dlx|yarn dlx|poetry run|uv run|pipenv run|bundle exec|python3? -m)\s+(?:--?\S+\s+)*)?(?:(?:npm|pnpm|yarn|bun)\s+(?:--?\S+\s+)*(?:run\s+)?(?:test|t)(?::[\w:-]+)?(?=\s|$)|vitest(?=\s|$)|jest(?=\s|$)|pytest(?=\s|$)|rspec(?=\s|$)|phpunit(?=\s|$)|playwright\s+test(?=\s|$)|(?:go|cargo|deno|dotnet|swift|mix)\s+test(?=\s|$)|(?:make|gradle|\.\/gradlew|mvn)\s+test(?=\s|$))/;
const NOT_A_RUN = /\s(?:--help|--version|--list|--listTests|--collect-only|--no-run)(?=\s|$)/;
// Filters that can drop the line naming a failure, so a "passed" line after them proves nothing.
const HIDES_LINES = /^(?:grep|egrep|rg|sed|awk|head|cut|jq)\b/;

interface Parts { segments: string[]; separators: string[] }
/** The command's parts and what joins them; quoted text and redirections (`2>&1`) never count as a join. */
function split(command: string): Parts {
  const bare = command.replace(/\\\r?\n/g, " ").replace(/'[^']*'|"(?:\\.|[^"\\])*"/g, "_").replace(/&?[0-9]*>{1,2}(?:&[0-9-]|\s*[^\s|;&]+)?/g, " ");
  const segments: string[] = [], separators: string[] = [];
  let from = 0;
  for (const match of bare.matchAll(/&&|\|\||\|&?|;|&|\r?\n/g)) { segments.push(bare.slice(from, match.index)); separators.push(match[0].trim() || ";"); from = match.index + match[0].length; }
  segments.push(bare.slice(from));
  const parts: Parts = { segments: [], separators: [] };
  segments.forEach((segment, index) => {
    // Leading variables, and wrappers that hand the exit code on.
    const text = segment.trim().replace(/^(?:(?:[A-Za-z_]\w*=\S*|env|time|command|exec|sudo)\s+)+/, "");
    if (!text) return;
    if (parts.segments.length) parts.separators.push(separators[index - 1]!);
    parts.segments.push(text);
  });
  // A trailing `&` leaves the command running.
  if (separators.length && !segments.at(-1)!.trim() && separators.at(-1) === "&") parts.separators.push("&");
  return parts;
}
const isRun = (segment: string) => RUNNER.test(segment) && !NOT_A_RUN.test(segment);

export const runsTests = (command: string) => split(command).segments.some(isRun);

/** What the runner's own last lines say; null when no known summary is there. */
function summaryOf(output: string): TestOutcome | null {
  const text = plainText(output);
  const failed = [
    /^\s*Test (?:Files|Suites:?)\s.*\b[1-9]\d* failed\b/m, /^\s*Tests:?\s.*\b[1-9]\d* failed\b/m, /^\s*Errors\s+[1-9]\d* errors?\b/m,
    /^=+ .*\b[1-9]\d* (?:failed|errors?)\b.* in [\d.]+s/m, /^test result: FAILED/m, /^(?:FAIL|--- FAIL:.*|FAIL\t.*)$/m,
  ];
  if (failed.some((line) => line.test(text))) return "failed";
  const both = /^\s*Test (?:Files|Suites:?)\s.*\b[1-9]\d* passed\b/m.test(text) && /^\s*Tests:?\s.*\b[1-9]\d* passed\b/m.test(text);
  return both || /^=+ .*\b[1-9]\d* passed\b.* in [\d.]+s/m.test(text) || /^test result: ok\. [1-9]/m.test(text) || /^ok\s+\S+\s+(?:[\d.]+s|\(cached\))/m.test(text) ? "passed" : null;
}

/** The exit code, as the provider gave it or as the tool's own text says it (Claude reports "Exit code 1" in the output). */
export function exitCodeOf(result: Pick<ShellResult, "output" | "exitCode">): number | null {
  if (result.exitCode !== null) return result.exitCode;
  const said = /^\s*(?:Error:\s*)?Exit code (\d+)\b/.exec(plainText(result.output));
  return said ? Number(said[1]) : null;
}

/** How a finished test command ended; null when it ran no tests or its end cannot be read safely. */
export function testOutcome(result: ShellResult): TestOutcome | null {
  if (result.status !== "completed" && result.status !== "failed") return null;
  const { segments, separators } = split(result.command);
  if (!segments.some(isRun)) return null;
  const summary = summaryOf(result.output);
  if (summary === "failed") return "failed";
  // A command left running has not ended, whatever its call says.
  if (separators.includes("&") || /\brunning in (?:the )?background\b/i.test(result.output.slice(0, 400))) return null;
  const code = exitCodeOf(result) ?? (result.status === "completed" ? 0 : null);
  const chained = separators.every((separator) => separator === "&&");
  if (code === 0 && chained) return "passed";
  if (code !== null && code !== 0 && chained && segments.every((segment) => isRun(segment) || /^cd\s/.test(segment))) return "failed";
  return summary === "passed" && !segments.some((segment) => HIDES_LINES.test(segment)) ? "passed" : null;
}
