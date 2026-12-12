import { expect, it } from "vitest";
import { parseLsofListeners, parsePsCommands, portAddress } from "../shared/listening-ports";
import { listListeningPorts, protectedReason, stopListeningPort } from "./listening-ports";

const LSOF = ["p1513", "crapportd", "f10", "n*:51950", "f11", "n*:51950", "p4100", "cnode", "f20", "n127.0.0.1:5173", "f21", "n[::1]:5173", "p4200", "cpython3.12", "f5", "n*:8000", "p77", "cPaseo Helper", "f9", "n127.0.0.1:6767", ""].join("\n");
const PS = [" 1513 /usr/libexec/rapportd", " 4100 node /Users/me/app/node_modules/.bin/vite", " 4200 python3 -m http.server", "   77 /Applications/Paseo.app/Contents/Frameworks/Paseo Helper.app/Contents/MacOS/Paseo Helper"].join("\n");
const exec = async (command: string) => (command === "lsof" ? LSOF : PS);
const own = { pid: 9999, ppid: 9998 };

it("reads one row per port and process, merging the addresses it listens on, sorted by port", () => {
  expect(parseLsofListeners(LSOF)).toEqual([
    { port: 5173, hosts: ["127.0.0.1", "[::1]"], pid: 4100, name: "node" },
    { port: 6767, hosts: ["127.0.0.1"], pid: 77, name: "Paseo Helper" },
    { port: 8000, hosts: ["*"], pid: 4200, name: "python3.12" },
    { port: 51950, hosts: ["*"], pid: 1513, name: "rapportd" },
  ]);
  expect(parsePsCommands(PS).get(4200)).toBe("python3 -m http.server");
  expect(portAddress({ port: 5173, hosts: ["127.0.0.1", "[::1]"] })).toBe("localhost:5173");
  expect(portAddress({ port: 80, hosts: ["192.168.1.4"] })).toBe("192.168.1.4:80");
});

it("marks Paseo itself, the daemon and macOS services as not stoppable", async () => {
  const { ports } = await listListeningPorts(exec, own);
  expect(ports.map((row) => [row.port, row.protectedReason ?? null])).toEqual([[5173, null], [6767, "This is part of the Paseo app."], [8000, null], [51950, "This is a macOS system service."]]);
  expect(protectedReason({ pid: 9998 }, own)).toBe("This is the Paseo daemon.");
});

it("stops a port's process only when a fresh scan shows that process still holds it", async () => {
  const sent: [number, string][] = [];
  const kill = (pid: number, signal: NodeJS.Signals) => { sent.push([pid, signal]); };
  expect(await stopListeningPort({ pid: 4200, port: 8000 }, exec, kill, own)).toEqual({ ok: true });
  expect(await stopListeningPort({ pid: 4200, port: 5173 }, exec, kill, own)).toEqual({ ok: false, reason: "Nothing with process 4200 is listening on port 5173 any more." });
  expect(await stopListeningPort({ pid: 1513, port: 51950 }, exec, kill, own)).toEqual({ ok: false, reason: "This is a macOS system service." });
  expect(sent).toEqual([[4200, "SIGTERM"]]);
  const gone = Object.assign(new Error("no such process"), { code: "ESRCH" });
  expect(await stopListeningPort({ pid: 4100, port: 5173 }, exec, () => { throw gone; }, own)).toEqual({ ok: true });
});
