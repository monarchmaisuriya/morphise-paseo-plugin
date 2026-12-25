// The git worktrees a chat made, read from the shell commands it ran. A command that cannot be read for certain (a
// variable set elsewhere, a loop, an add that may have failed) gives nothing: what is read here is offered for removal.
import { z } from "zod";
import { exitCodeOf, plainText, withoutHeredocs, type ShellResult } from "./test-run";

export const createdWorktreeSchema = z.object({
  /** As the command names it: a full path, one from the home folder (`~/`), or one from `from`. */
  path: z.string(),
  /** The folder git ran in, when the command says it; else the chat's own folder. */
  from: z.string().nullable(),
  /** The branch made with the worktree by name (`-b`); null when it may have been there before. */
  branch: z.string().nullable(),
});
export type CreatedWorktree = z.infer<typeof createdWorktreeSchema>;
export const MAX_WORKTREES = 20;

const KEYWORDS = new Set(["if", "then", "else", "elif", "fi", "for", "while", "until", "do", "done", "case", "esac", "!", "{", "}", "function"]);
/** One simple command: its words (null: not known without running it), and what joins it to its neighbours. */
interface Command { words: (string | null)[]; before: string; after: string; depth: number }

function commands(text: string): Command[] {
  const out: Command[] = [];
  let words: (string | null)[] = [], word: string | null = null, known = true, quoted = false, drop = false, before = "", depth = 0;
  const endWord = () => {
    if (word === null) return;
    if (drop) drop = false; else words.push(known ? word : null);
    word = null; known = true; quoted = false;
  };
  const endCommand = (join: string) => {
    endWord(); drop = false;
    if (words.length) { out.push({ words, before, after: join, depth }); words = []; before = join; }
    else if (join !== "\n") before = join;
  };
  // Variables are left as `$NAME` in a word, marked with a NUL, and filled in when the command is read.
  const expansion = (at: number): number => {
    const name = /^\$(?:([A-Za-z_]\w*)|\{([A-Za-z_]\w*)\})/.exec(text.slice(at, at + 200));
    if (name) { word = `${word ?? ""}\0${name[1] ?? name[2]}\0`; return at + name[0].length; }
    word ??= ""; known = false;
    if (text[at + 1] !== "(" && text[at + 1] !== "{") return at + 1;
    const open = text[at + 1]!, close = open === "(" ? ")" : "}";
    let level = 0, end = at + 1;
    for (; end < text.length; end++) { if (text[end] === open) level++; else if (text[end] === close && --level === 0) break; }
    return end + 1;
  };
  for (let at = 0; at < text.length;) {
    const char = text[at]!;
    if (char === "\\") { if (text[at + 1] !== "\n") word = (word ?? "") + (text[at + 1] ?? ""); at += 2; }
    else if (char === "'") { const end = text.indexOf("'", at + 1); if (end < 0) return []; word = (word ?? "") + text.slice(at + 1, end); quoted = true; at = end + 1; }
    else if (char === '"') {
      word ??= ""; quoted = true; at++;
      while (at < text.length && text[at] !== '"') {
        if (text[at] === "\\") { word += text[at + 1] ?? ""; at += 2; }
        else if (text[at] === "$") at = expansion(at);
        else { if (text[at] === "`") known = false; word += text[at]; at++; }
      }
      if (at >= text.length) return [];
      at++;
    }
    else if (char === "$") at = expansion(at);
    else if (char === "`") { const end = text.indexOf("`", at + 1); if (end < 0) return []; word ??= ""; known = false; at = end + 1; }
    else if (char === "#" && word === null) { const end = text.indexOf("\n", at); at = end < 0 ? text.length : end; }
    else if (char === "<" || char === ">" || (char === "&" && text[at + 1] === ">")) {
      if (word !== null && !quoted && /^\d+$/.test(word)) word = null;
      endWord();
      at += /^&?[<>]+[&|]?/.exec(text.slice(at, at + 5))![0].length; drop = true;
    }
    else if (char === "\n") { endCommand("\n"); at++; }
    else if (/\s/.test(char)) { endWord(); at++; }
    else if (char === "(" || char === ")") { const join: string = char === "(" ? before : ")"; endCommand(join); depth += char === "(" ? 1 : -1; at++; }
    else if (char === ";" || char === "&" || char === "|") { const join = /^(?:&&|\|\||\|&|;;|.)/.exec(text.slice(at, at + 2))![0]; endCommand(join); if (out.length && out.at(-1)!.after === ")") out.at(-1)!.after = join; at += join.length; }
    else { if (/[*?[\]{}]/.test(char)) known = false; word = (word ?? "") + char; at++; }
  }
  endCommand("");
  return out;
}

const isFull = (path: string) => /^(?:\/|~(?:\/|$))/.test(path);
const below = (folder: string | null, path: string) => (isFull(path) || folder === null ? path : `${folder}/${path}`);

/** What `git worktree add` was told, from the words after `add`; null when a word of it is not known. */
function added(words: readonly (string | null)[]): { path: string; branch: string | null } | null {
  let branch: string | null = null, path: string | null = null;
  for (let index = 0, options = true; index < words.length; index++) {
    const word = words[index];
    if (word === null || word === undefined) return null;
    if (options && word === "--") options = false;
    else if (options && (word === "-b" || word === "-B" || word === "--reason")) { const value = words[++index]; if (!value) return null; if (word === "-b") branch = value; }
    else if (options && word.startsWith("-")) continue;
    else path ??= word;
  }
  return path ? { path, branch } : null;
}

export function worktreesAdded(result: ShellResult, folder: string | null = null): CreatedWorktree[] {
  if (result.status !== "completed" || (exitCodeOf(result) ?? 0) !== 0 || !/\bworktree\s+add\b/.test(result.command)) return [];
  const all = commands(withoutHeredocs(result.command));
  // Git's own word that it made one; `-q` and a hidden error output leave it out.
  const output = plainText(result.output), said = /^Preparing worktree/m.test(output) && !/^fatal:/m.test(output);
  const values = new Map<string, string | null>([["HOME", "~"]]);
  const folders: { depth: number; at: string | null | undefined }[] = [{ depth: 0, at: folder }];
  const found: CreatedWorktree[] = [];
  let conditional = false;
  all.forEach((command, index) => {
    while (folders.length > 1 && folders.at(-1)!.depth > command.depth) folders.pop();
    if (folders.at(-1)!.depth < command.depth) folders.push({ depth: command.depth, at: folders.at(-1)!.at });
    const here = folders.at(-1)!;
    const words = command.words.map((word) => {
      let missing = false;
      const filled = word?.replace(/\0(\w+)\0/g, (_, name: string) => { const value = values.get(name); if (value === undefined || value === null) missing = true; return value ?? ""; });
      return filled === undefined || missing ? null : filled;
    });
    if (words[0] === "for" && words[1]) values.set(words[1], null);
    while (words[0] && KEYWORDS.has(words[0])) { conditional = true; words.shift(); }
    if (words[0] === "export" || words[0] === "local" || words[0] === "readonly") words.shift();
    const raw = command.words.slice(command.words.length - words.length);
    const assigned = raw.findIndex((word) => !/^[A-Za-z_]\w*=/.test(word ?? ""));
    if (assigned !== 0) {
      const count = assigned < 0 ? words.length : assigned;
      // Before a command they are that command's own.
      if (assigned < 0) for (let at = 0; at < count; at++) { const name = raw[at]!.split("=")[0]!; values.set(name, conditional ? null : words[at]?.slice(name.length + 1) ?? null); }
      words.splice(0, count);
    } else if (raw.some((word) => word === null)) for (const word of raw) { const name = /^([A-Za-z_]\w*)=/.exec(word ?? "")?.[1]; if (name) values.set(name, null); }
    if (words[0] === "cd") { const to = words.length === 2 ? words[1] : null; here.at = to && to !== "-" ? (here.at === undefined && !isFull(to) ? undefined : below(here.at ?? null, to)) : undefined; return; }
    if (words[0] === "pushd" || words[0] === "popd") { here.at = undefined; return; }
    if (words.shift() !== "git") return;
    let from = here.at;
    while (words[0] === "-C" || words[0] === "-c") {
      const [option, value] = words.splice(0, 2);
      if (option === "-C") from = value ? (from === undefined && !isFull(value) ? undefined : below(from ?? null, value)) : undefined;
    }
    if (words[0] !== "worktree" || words[1] !== "add") return;
    const made = added(words.slice(2));
    if (!made || (from === undefined && !isFull(made.path))) return;
    // Exit code 0 speaks for this command only when nothing after it could hide its failure, and nothing before skip it.
    const proven = !conditional && command.before !== "||" && all.slice(index).every((next, offset) => next.after === "&&" || next.after === ")" || (index + offset === all.length - 1 && /^[;\n]?$/.test(next.after)));
    if (!proven && !said) return;
    found.push({ path: made.path, from: from ?? null, branch: made.branch });
  });
  return found;
}

/** Claude's own tool for it says where the worktree is. */
export function worktreeEntered(output: string): CreatedWorktree | null {
  const made = /Created worktree at ["“]?(\/.+?)["”]? on branch ["“]?([^\s"”]+)/.exec(output);
  return made ? { path: made[1]!, from: /^(.+)\/\.claude\/worktrees\//.exec(made[1]!)?.[1] ?? null, branch: made[2]! } : null;
}

/** Oldest first, each once: the latest word on a path counts. */
export function joinWorktrees(older: readonly CreatedWorktree[], newer: readonly CreatedWorktree[]): CreatedWorktree[] {
  const key = (made: CreatedWorktree) => (isFull(made.path) ? made.path : `${made.from ?? ""}\0${made.path}`);
  const all = new Map<string, CreatedWorktree>();
  for (const made of [...older, ...newer]) { all.delete(key(made)); all.set(key(made), made); }
  return [...all.values()].slice(-MAX_WORKTREES);
}
