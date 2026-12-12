import { expect, it } from "vitest";
import { parseCwds, parseLsofListeners, portAddress, startedUnderDaemon, workspaceFor } from "../shared/listening-ports";
import { listAgentPorts, parseProcessTable, stopAgentPort, workspaceFolders } from "./listening-ports";

// The daemon (65798) runs agents (948 claude), plugin hosts (66397) and provider servers (69619 opencode) as its children.
// An agent's shell (5000 zsh) started a dev server (5001 node, port 5173); a script detached from its shell (5100, parent 1)
// serves port 8080 from a workspace folder. Docker, VS Code and the Paseo daemon itself also listen.
const PS = [
  "    1     0 /sbin/launchd",
  "65798 97422 /Applications/Paseo.app/Contents/Frameworks/Paseo Helper.app/Contents/MacOS/Paseo Helper Paseo Daemon",
  "  948 65798 /Users/me/.local/bin/claude --output-format stream-json",
  " 5000   948 /bin/zsh -c npm run dev",
  " 5001  5000 node /Users/me/Develop/app/node_modules/.bin/vite",
  "66397 65798 /Applications/Paseo.app/Contents/Frameworks/Paseo Helper.app/Contents/MacOS/Paseo Helper plugin-process",
  "66500 66397 /Applications/Paseo.app/Contents/Frameworks/Paseo Helper.app/Contents/MacOS/Paseo Helper worker",
  "69619 65798 opencode serve --hostname 127.0.0.1 --port 0",
  " 5100     1 ./storefront-forms-backend -environment testing",
  "82700 82694 /Applications/Docker.app/Contents/MacOS/com.docker.backend",
  " 1567 75997 /Applications/Visual Studio Code.app/Contents/Frameworks/Code Helper (Plugin).app/Contents/MacOS/Code Helper (Plugin)",
].join("\n");
const LSOF = ["p5001", "cnode", "n127.0.0.1:5173", "n[::1]:5173", "p5100", "cstorefront-for", "n*:8080", "p65798", "cPaseo Helper", "n127.0.0.1:6767", "p66500", "cPaseo Helper", "n*:6791", "p69619", "copencode", "n127.0.0.1:64879", "p82700", "ccom.docker.backend", "n*:5432", "p1567", "cCode Helper (Plugin)", "n127.0.0.1:60967", ""].join("\n");
const CWD = ["p5001", "fcwd", "n/Users/me/Develop/app", "p5100", "fcwd", "n/Users/me/Develop/storefront", "p69619", "fcwd", "n/Users/me/.paseo/opencode-home", "p82700", "fcwd", "n/Users/me/Library/Containers/com.docker.docker/Data", "p1567", "fcwd", "n/", ""].join("\n");
const exec = async (command: string, args: string[]) => (command === "ps" ? PS : args.includes("cwd") ? CWD : LSOF);
const own = { pid: 66397, daemon: 65798 };
const workspaces = [{ directory: "/Users/me/Develop", name: "Develop" }, { directory: "/Users/me/Develop/storefront", name: "Storefront forms" }];

it("reads one row per port and process, merging addresses, and each process's working folder", () => {
  expect(parseLsofListeners(LSOF)[0]).toEqual({ port: 5173, hosts: ["127.0.0.1", "[::1]"], pid: 5001, name: "node" });
  expect(parseCwds(CWD).get(5100)).toBe("/Users/me/Develop/storefront");
  expect(portAddress({ port: 5173, hosts: ["127.0.0.1", "[::1]"] })).toBe("localhost:5173");
});

it("tells an agent's process from the daemon's own children and from unrelated processes", () => {
  const parents = new Map([...parseProcessTable(PS)].map(([pid, value]) => [pid, value.ppid]));
  expect(startedUnderDaemon(5001, 65798, parents)).toBe(true);
  expect(startedUnderDaemon(948, 65798, parents)).toBe(false);
  expect(startedUnderDaemon(82700, 65798, parents)).toBe(false);
  expect(workspaceFor("/Users/me/Develop/storefront/api", workspaces)?.name).toBe("Storefront forms");
  expect(workspaceFor("/Users/me/Developer", workspaces)).toBeUndefined();
});

it("lists only ports agents started: under an agent, or running in a workspace folder; never Paseo, Docker or VS Code", async () => {
  const { ports } = await listAgentPorts(workspaces, exec, own);
  expect(ports.map((row) => [row.port, row.name, row.workspace ?? null])).toEqual([[5173, "node", "Develop"], [8080, "storefront-for", "Storefront forms"]]);
});

it("stops an agent port's process only when a fresh scan shows that process still holds it", async () => {
  const sent: [number, string][] = [];
  const kill = (pid: number, signal: NodeJS.Signals) => { sent.push([pid, signal]); };
  expect(await stopAgentPort({ pid: 5001, port: 5173 }, workspaces, exec, kill, own)).toEqual({ ok: true });
  expect(await stopAgentPort({ pid: 5001, port: 8080 }, workspaces, exec, kill, own)).toEqual({ ok: false, reason: "No agent process 5001 is listening on port 8080 any more." });
  expect(await stopAgentPort({ pid: 82700, port: 5432 }, workspaces, exec, kill, own)).toEqual({ ok: false, reason: "No agent process 82700 is listening on port 5432 any more." });
  expect(await stopAgentPort({ pid: 65798, port: 6767 }, workspaces, exec, kill, own)).toMatchObject({ ok: false });
  expect(sent).toEqual([[5001, "SIGTERM"]]);
  const gone = Object.assign(new Error("no such process"), { code: "ESRCH" });
  expect(await stopAgentPort({ pid: 5100, port: 8080 }, workspaces, exec, () => { throw gone; }, own)).toEqual({ ok: true });
});

it("reads every open workspace folder across pages, skipping ones being archived, and names a folder chats share by its project", async () => {
  const pages = [
    { entries: [{ workspaceDirectory: "/a", title: "A" }, { directory: "/b", name: "b", archivingAt: "2026-12-12T00:00:00Z" }], pageInfo: { hasMore: true, nextCursor: "next" } },
    { entries: [{ directory: "/c", projectDisplayName: "C" }, { directory: "/d", title: "Chat one", projectDisplayName: "Develop" }, { directory: "/d", title: "Chat two", projectDisplayName: "Develop" }], pageInfo: { hasMore: false } },
  ];
  const seen: (string | undefined)[] = [];
  const folders = await workspaceFolders({ workspaces: { list: async ({ page }) => { seen.push(page.cursor); return pages[seen.length - 1]!; } } });
  expect(folders).toEqual([{ directory: "/a", name: "A" }, { directory: "/c", name: "C" }, { directory: "/d", name: "Develop" }]);
  expect(seen).toEqual([undefined, "next"]);
});
