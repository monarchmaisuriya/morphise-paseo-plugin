// The part of a shell command that says what it does: without the folder changes, variables and comments before it, and
// with long paths cut to their last name.

const LEADING = [
  /^#[^\n]*(?:\n|$)/,
  /^(?:cd|export|set|unset)\b(?:"[^"\n]*"|'[^'\n]*'|[^\n;&'"|])*(?:&&|;|\n)/,
  /^[A-Za-z_]\w*=(?:"[^"\n]*"|'[^'\n]*'|\$?\([^()\n]*\)|`[^`\n]*`|\$(?!\()|[^\s;&|"'`()$])*(?:[ \t]*(?:&&|;|\n)|[ \t]+)/,
];
const LONG_PATH = /(?<![\w…:.$}/@~-])(?:~|\/[\w.@%+-]+)(?:\/[\w.@%+-]+)+\/([\w.@%+-]+)/g;
const TITLE_CUT = 160;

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
  const title = first.replace(/^git\s+-C\s+(?:"[^"]*"|'[^']*'|\S+)\s+/, "git ").replace(rest ? LONG_PATH : /$^/, "…/$1").trim();
  const line = more.some((value) => value.trim()) ? `${title} …` : title;
  return line.length > TITLE_CUT ? `${line.slice(0, TITLE_CUT - 1)}…` : line;
}
