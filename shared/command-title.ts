// The part of a shell command that says what it does: without the folder changes, variables and comments before it, and
// with long paths cut to their last name.

const LEADING = [
  /^#[^\n]*(?:\n|$)/,
  /^(?:cd|export|set|unset)\b(?:"[^"\n]*"|'[^'\n]*'|[^\n;&'"|])*(?:&&|;|\n)/,
  /^[A-Za-z_]\w*=(?:"[^"\n]*"|'[^'\n]*'|\$?\([^()\n]*\)|`[^`\n]*`|\$(?!\()|[^\s;&|"'`()$])*(?:[ \t]*(?:&&|;|\n)|[ \t]+)/,
];
const LONG_PATH = /(?<![\w…:.$}/@~-])(?:~|\/[\w.@%+-]+)(?:\/[\w.@%+-]+)+\/([\w.@%+-]+)/g;
const TITLE_CUT = 160;
const HEREDOC = /\s*(?:(?<=\s)-\s*)?<<-?\s*(['"]?)(\w+)\1/;
const RUNS_SCRIPT = /^(?:python[\d.]*|node|bun|deno|ruby|perl|php|bash|zsh|sh)\b/;
const SETUP = /^(?:import\b|from\s+\S+\s+import\b|(?:const|let|var)\s.*\brequire\(|require\b|use\s|set\s+-|#!)/;
const PLAIN_VALUE = /^(?:(?:const|let|var)\s+)?[\w$]+\s*=\s*(?:"[^"]*"|'[^']*'|[\d.]+);?$/;

/** The line of a script typed into a command that says what it does: its opening comment, else its first line past the imports and plain values. */
function scriptLine(body: readonly string[], end: string): string {
  const stop = body.findIndex((line) => line.trim() === end);
  const lines = (stop < 0 ? body : body.slice(0, stop)).map((line) => line.trim()).filter((line) => line && !SETUP.test(line));
  const comment = /^(?:#|\/\/)\s*(.+)$/.exec(lines[0] ?? "");
  return comment ? comment[1]! : lines.find((line) => !PLAIN_VALUE.test(line) && !/^(?:#|\/\/)/.test(line)) ?? lines[0] ?? "";
}

export function commandTitle(command: string): string {
  const whole = command.trim();
  let rest = whole.slice(0, 2000);
  for (let found = true; found;) {
    found = false;
    for (const pattern of LEADING) {
      const next = rest.replace(pattern, "").trimStart();
      if (next !== rest) { rest = next; found = true; }
    }
  }
  const [first = "", ...more] = (rest || whole).split("\n");
  const title = first.replace(/^git\s+-C\s+(?:"[^"]*"|'[^']*'|\S+)\s+/, "git ").replace(LONG_PATH, rest ? "…/$1" : "$&").trim();
  const heredoc = HEREDOC.exec(title);
  const script = heredoc && RUNS_SCRIPT.test(title) ? scriptLine(more, heredoc[2]!) : "";
  const named = heredoc ? title.replace(HEREDOC, "") : title;
  const line = script ? `${named}: ${script}` : more.some((value) => value.trim()) ? `${named} …` : title;
  return line.length > TITLE_CUT ? `${line.slice(0, TITLE_CUT - 1)}…` : line;
}
