// Whether a shell command ran a project's tests, and how they ended. Only what can be read safely counts: `npm test | tail`
// exits 0 even when a test fails, so there the runner's own summary line decides, and without one the answer is null.

export type TestOutcome = "passed" | "failed";
export interface ShellResult { command: string; output: string; status: "running" | "completed" | "failed" | "canceled"; exitCode: number | null }

const ESCAPES = /\u001b\[[0-9;?]*[ -/]*[@-~]/g;
export const plainText = (value: string) => value.replace(ESCAPES, "");

// A package manager's options before the script's name; the ones that take a value (which package, which folder) take it with them.
const VALUED = String.raw`(?:--(?:filter|prefix|workspace|cwd|dir)|-[FCw])`;
const OPTIONS = String.raw`(?:${VALUED}\s+\S+\s+|workspace\s+\S+\s+|(?!${VALUED}\s)--?\S+\s+)*`;
const PACKAGE_TEST = new RegExp(String.raw`^(?:npm|pnpm|yarn|bun)\s+${OPTIONS}(?:run\s+${OPTIONS})?(?:test|t)(?::[\w:-]+)?(?=\s|$)`);
const RUNNER = /^(?:(?:npx|bunx|pnpm exec|pnpm dlx|yarn dlx|poetry run|uv run|pipenv run|bundle exec|python3? -m)\s+(?:--?\S+\s+)*)?(?:vitest(?=\s|$)|jest(?=\s|$)|pytest(?=\s|$)|rspec(?=\s|$)|phpunit(?=\s|$)|playwright\s+test(?=\s|$)|(?:go|cargo|deno|dotnet|swift|mix)\s+test(?=\s|$)|(?:make|gradle|\.\/gradlew|mvn)\s+test(?=\s|$)|node\s+(?:\S+\s+)*?--test(?=\s|$))/;
const NOT_A_RUN = /\s(?:--help|--version|--list|--listTests|--collect-only|--no-run)(?=\s|$)/;
// Filters that can drop the line naming a failure, so a "passed" line after them proves nothing.
const HIDES_LINES = /^(?:grep|egrep|rg|sed|awk|head|cut|jq)\b/;

// Text handed to a command in place (`cat <<EOF`): it is no command, and a quote in it is only a character.
const HEREDOC = /<<-?\s*(["']?)(\w+)\1([^\n]*)\n(?:[\s\S]*?\n)??[ \t]*\2(?=\s|$)/g;
export const withoutHeredocs = (command: string) => command.replace(HEREDOC, "$3");

interface Parts { segments: string[]; separators: string[]; hidden: boolean }
/** The command's parts and what joins them; quoted text and redirections (`2>&1`) never count as a join. */
function split(command: string): Parts {
  const bare = withoutHeredocs(command).replace(/\\\r?\n/g, " ").replace(/'[^']*'|"(?:\\.|[^"\\])*"/g, "_").replace(/&?[0-9]*>{1,2}(?:&[0-9-]|\s*[^\s|;&]+)?/g, " ");
  const segments: string[] = [], separators: string[] = [];
  let from = 0;
  for (const match of bare.matchAll(/&&|\|\||\|&?|;|&|\r?\n/g)) { segments.push(bare.slice(from, match.index)); separators.push(match[0].trim() || ";"); from = match.index + match[0].length; }
  segments.push(bare.slice(from));
  const parts: Parts = { segments: [], separators: [], hidden: false };
  segments.forEach((segment, index) => {
    // The brackets of a group, a loop's or condition's words, leading variables, and wrappers that hand the exit code on.
    const inner = segment.trim().replace(/^(?:[({\s]|(?:do|then|else|elif|if|while|until)(?=[\s(]))+/, "").replace(/[)\s]+$/, "");
    const text = inner.replace(/^(?:(?:!|[A-Za-z_]\w*=\S*|env|time|command|exec|sudo|timeout\s+(?:-[ks]\s+\S+\s+|--?\S+\s+)*[\d.]+[smhd]?)\s+)+/, "");
    if (!text) return;
    // `!` turns the exit code around, so it hides it like a pipe does.
    if (inner.startsWith("!")) parts.hidden = true;
    if (parts.segments.length) parts.separators.push(separators[index - 1]!);
    parts.segments.push(text);
  });
  // A trailing `&` leaves the command running.
  if (separators.length && !segments.at(-1)!.trim() && separators.at(-1) === "&") parts.separators.push("&");
  return parts;
}
/** Each command a shell line runs, without its variables and wrappers. Quoted text is no command, except what `sh -c` and `$(...)` run. */
export function commandsIn(command: string): string[] {
  const inner: string[] = [];
  const take = (text: string) => { inner.push(text); return " _ "; };
  let text = withoutHeredocs(command)
    .replace(/\b(?:ba|z|da)?sh\s+(?:-\w+\s+)*-\w*c\s+(?:'([^']*)'|"((?:\\.|[^"\\])*)")/g, (_, single?: string, double?: string) => take(single ?? double ?? ""))
    .replace(/'[^']*'|"(?:\\.|[^"\\])*"/g, (quoted) => { if (quoted[0] === '"') inner.push(...quoted.slice(1, -1).split("$(").slice(1)); return "_"; });
  for (let before = ""; before !== text;) { before = text; text = text.replace(/\$\(([^()]*)\)|`([^`]*)`/g, (_, group?: string, ticks?: string) => { inner.push(group ?? ticks ?? ""); return "_"; }); }
  return [...split(text).segments, ...inner.flatMap(commandsIn)];
}
const isRun = (segment: string) => (RUNNER.test(segment) || PACKAGE_TEST.test(segment)) && !NOT_A_RUN.test(segment);

export const runsTests = (command: string) => split(command).segments.some(isRun);

/** What the runner's own last lines say; null when no known summary is there. */
function summaryOf(output: string): TestOutcome | null {
  const text = plainText(output);
  const failed = [
    /^[ \t]*Test (?:Files|Suites:?)\s.*\b[1-9]\d* failed\b/m, /^[ \t]*Tests:?\s.*\b[1-9]\d* failed\b/m, /^[ \t]*Errors\s+[1-9]\d* errors?\b/m,
    /^=+ .*\b[1-9]\d* (?:failed|errors?)\b.* in [\d.]+s/m, /^test result: FAILED/m, /^(?:FAIL|--- FAIL:.*|FAIL\t.*)$/m,
  ];
  if (failed.some((line) => line.test(text))) return "failed";
  const both = /^[ \t]*Test (?:Files|Suites:?)\s.*\b[1-9]\d* passed\b/m.test(text) && /^[ \t]*Tests:?\s.*\b[1-9]\d* passed\b/m.test(text);
  return both || /^=+ .*\b[1-9]\d* passed\b.* in [\d.]+s/m.test(text) || /^test result: ok\. [1-9]/m.test(text) || /^ok\s+\S+\s+(?:[\d.]+s|\(cached\))/m.test(text) ? "passed" : null;
}

/** The exit code, as the provider gave it or as the tool's own text says it (Claude reports "Exit code 1" in the output). */
export function exitCodeOf(result: Pick<ShellResult, "output" | "exitCode">): number | null {
  if (result.exitCode !== null) return result.exitCode;
  const said = /^\s*(?:Error:\s*)?Exit code (\d+)\b/.exec(plainText(result.output));
  return said ? Number(said[1]) : null;
}

// Codes that a shell or `timeout` gives: the command was stopped, or never ran. They say nothing about the tests.
const NOT_THE_TESTS = (code: number) => code >= 124 && code <= 159;

/** How a finished test command ended; null when it ran no tests or its end cannot be read safely. */
export function testOutcome(result: ShellResult): TestOutcome | null {
  if (result.status !== "completed" && result.status !== "failed") return null;
  const { segments, separators, hidden } = split(result.command);
  if (!segments.some(isRun)) return null;
  const summary = summaryOf(result.output);
  if (summary === "failed") return "failed";
  // A command left running has not ended, whatever its call says.
  if (separators.includes("&") || /\brunning in (?:the )?background\b/i.test(result.output.slice(0, 400))) return null;
  const code = exitCodeOf(result) ?? (result.status === "completed" ? 0 : null);
  const chained = !hidden && separators.every((separator) => separator === "&&");
  if (code === 0 && chained) return "passed";
  if (code !== null && code !== 0 && !NOT_THE_TESTS(code) && chained && segments.every((segment) => isRun(segment) || /^cd\s/.test(segment))) return "failed";
  return summary === "passed" && !segments.some((segment) => HIDES_LINES.test(segment)) ? "passed" : null;
}
