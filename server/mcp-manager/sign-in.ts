import { spawn, type ChildProcess } from "node:child_process";
import { homedir } from "node:os";

// Sign-in runs the provider's own login command, the same one a user would type:
// `claude mcp login <name> --no-browser`, `codex mcp login <name> --no-browser`, `opencode mcp auth <name>`.
// Each prints an authorization URL and then waits for the browser to call back on a local port, so the URL
// is handed to the screen to open and the command is left running until the callback arrives or it times out.
// Claude and OpenCode refuse to start outside a terminal, so commands run under `script`, which gives them one.
// OpenCode asks "Re-authenticate?" only when it already holds valid credentials; that is reported as signed in.
export type SignInStart = { url: string } | { error: string };
type Launch = (file: string, args: string[], cwd: string) => ChildProcess;

const LOGIN_TIMEOUT_MS = 5 * 60_000;
const URL_TIMEOUT_MS = 20_000;
const commands: Record<string, (name: string) => [string, string[]]> = {
  claude: (name) => ["claude", ["mcp", "login", name, "--no-browser"]],
  codex: (name) => ["codex", ["mcp", "login", name, "--no-browser"]],
  opencode: (name) => ["opencode", ["mcp", "auth", name]],
};
export const signInFamilies = new Set(["claude", "codex", "opencode", "opencode-v1", "opencode-v2"]);

// `script` needs its standard input to be a terminal or a file, not a socket, so it gets none.
const launchInTerminal: Launch = (file, args, cwd) => {
  const env = { ...process.env, TERM: "dumb", NO_COLOR: "1" };
  return process.platform === "darwin"
    ? spawn("script", ["-q", "/dev/null", file, ...args], { cwd, stdio: ["ignore", "pipe", "pipe"], env })
    : spawn("script", ["-q", "-c", [file, ...args].map(quote).join(" "), "/dev/null"], { cwd, stdio: ["ignore", "pipe", "pipe"], env });
};

function quote(value: string) { return `'${value.replace(/'/g, `'\\''`)}'`; }

// Only an https authorization address that sends the browser back to this computer is accepted.
export function authorizationUrl(output: string): string | null {
  const text = output.replace(/\x1b\[[0-9;?]*[a-zA-Z]/g, "").replace(/\x1b\][^\x07]*\x07/g, "");
  for (const candidate of text.match(/https:\/\/[^\s"'<>]+/g) ?? []) {
    try {
      const url = new URL(candidate);
      const back = url.searchParams.get("redirect_uri");
      if (!back) continue;
      const host = new URL(back).hostname;
      if (host === "localhost" || host === "127.0.0.1" || host === "[::1]") return url.href;
    } catch { /* Not a complete address yet. */ }
  }
  return null;
}

export function createSignIn(options: { launch?: Launch; home?: string; urlTimeoutMs?: number; loginTimeoutMs?: number } = {}) {
  const launch = options.launch ?? launchInTerminal;
  const running = new Map<string, ChildProcess>();
  return {
    start(family: string, name: string): Promise<SignInStart> {
      const key = family.startsWith("opencode") ? "opencode" : family;
      const command = commands[key];
      if (!command) return Promise.resolve({ error: "This provider has no sign-in command." });
      const id = `${key}\0${name}`;
      running.get(id)?.kill("SIGTERM");
      const [file, args] = command(name);
      return new Promise((resolve) => {
        let output = "", answered = false;
        let child: ChildProcess;
        try { child = launch(file, args, options.home ?? homedir()); }
        catch { return resolve({ error: "The provider's command line tool could not be started." }); }
        running.set(id, child);
        const answer = (value: SignInStart) => { if (!answered) { answered = true; clearTimeout(urlTimer); resolve(value); } };
        const urlTimer = setTimeout(() => { answer({ error: "The provider did not offer a sign-in link." }); child.kill("SIGTERM"); }, options.urlTimeoutMs ?? URL_TIMEOUT_MS);
        const loginTimer = setTimeout(() => child.kill("SIGTERM"), options.loginTimeoutMs ?? LOGIN_TIMEOUT_MS);
        const read = (chunk: Buffer) => {
          if (answered || output.length > 256 * 1024) return;
          output += chunk.toString("utf8");
          const url = authorizationUrl(output);
          if (url) answer({ url });
          else if (/alreadyhasvalidcredentials/.test(output.replace(/\s+/g, ""))) { answer({ error: "Already signed in. Refresh to check again." }); child.kill("SIGTERM"); }
        };
        child.stdout?.on("data", read);
        child.stderr?.on("data", read);
        child.on("error", () => answer({ error: "The provider's command line tool could not be started." }));
        child.on("exit", () => {
          clearTimeout(loginTimer);
          if (running.get(id) === child) running.delete(id);
          answer({ error: "The provider did not offer a sign-in link. It may not use browser sign-in." });
        });
      });
    },
    stopAll() { for (const child of running.values()) child.kill("SIGTERM"); running.clear(); },
  };
}
