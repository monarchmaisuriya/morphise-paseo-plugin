/// <reference types="node" />
import { execFile, spawn, type ChildProcess } from "node:child_process";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { AWAKE_MODES, awakeSet, awakeState, BATTERY_FLOOR, type AwakeMode, type AwakeState } from "../shared/keep-awake";

// The daemon side of shared/keep-awake.ts.
//
// Caffeine: `caffeinate -d -i -m -w <this process>`, which holds display, idle and disk sleep off and ends by itself when this
// process ends.
//
// Cocaine: the same, plus system sleep off (`pmset -a disablesleep 1`), which is the only setting macOS honours on lid close. That
// needs root, so macOS asks for an administrator password once per start. Root then runs a small guard (guardScript) that holds sleep
// off only while three things stay true: this process is alive, a token file Morphise owns still exists, and the Mac is not on battery
// below BATTERY_FLOOR. When any stops being true it turns sleep back on, and puts a Mac whose lid is closed to sleep. Morphise ends
// Cocaine by deleting the token: removing a file only ever ends the guard, so nothing the user's account writes can widen what root does.
//
// The chosen mode is saved, so a reload or update of the plugin (a new process, which ends the old caffeinate and guard) brings it back.
// Caffeine comes back as it was. Cocaine comes back as Caffeine with an offer to turn it on again: it needs a new password, and asking for
// one unprompted at start-up would be a surprise.

export interface Tools { pmset: string; ioreg: string; sh: string }
const MAC_TOOLS: Tools = { pmset: "/usr/bin/pmset", ioreg: "/usr/sbin/ioreg", sh: "/bin/sh" };

/** The root guard: sleep off while `pid` lives, `token` exists and the battery holds; then sleep back on, and sleep if the lid is shut. */
export function guardScript({ pid, token, floor = BATTERY_FLOOR, every = 5, tools = MAC_TOOLS }: { pid: number; token: string; floor?: number; every?: number; tools?: Tools }) {
  if (!Number.isInteger(pid) || pid <= 0 || !/^[A-Za-z0-9/._ -]+$/.test(token)) throw new Error("Refusing an unexpected process id or token path");
  return [
    `${tools.pmset} -a disablesleep 1`,
    `while kill -0 ${pid} 2>/dev/null && [ -e '${token}' ]; do`,
    `  b=$(${tools.pmset} -g batt)`,
    `  case $b in *'Battery Power'*) p=$(echo $b | grep -o '[0-9]*%' | head -1 | tr -d %); [ -n "$p" ] && [ "$p" -lt ${floor} ] && break;; esac`,
    `  sleep ${every}`,
    `done`,
    `${tools.pmset} -a disablesleep 0`,
    `if ${tools.ioreg} -r -k AppleClamshellState -d 1 | grep -q 'AppleClamshellState. = Yes'; then ${tools.pmset} sleepnow; fi`,
    "",
  ].join("\n");
}

/** The shell line that starts the guard detached, so the password prompt returns at once. Base64 keeps the script free of quoting. */
export function guardLaunch(script: string, sh = MAC_TOOLS.sh) {
  return `nohup ${sh} -c 'echo ${Buffer.from(script).toString("base64")} | /usr/bin/base64 -D | ${sh}' >/dev/null 2>&1 &`;
}

/** Whether system sleep is off right now (`pmset -g` lists `SleepDisabled 1`). */
export const sleepDisabled = (pmsetOutput: string) => /^\s*SleepDisabled\s+1\b/m.test(pmsetOutput);

export interface AwakeDeps {
  platform: string;
  pid: number;
  token: string;
  startCaffeinate(pid: number): ChildProcess | { kill(): unknown; once(event: "exit", listener: () => void): unknown };
  // Runs one shell line as root, through macOS's administrator password prompt. Rejects when the user cancels.
  runAsAdmin(line: string): Promise<void>;
  readPmset(): Promise<string>;
  writeToken(path: string): Promise<void>;
  removeToken(path: string): Promise<void>;
  // The mode last chosen, across plugin restarts; null when none was saved or it cannot be read.
  readSaved(): Promise<AwakeMode | null>;
  save(mode: AwakeMode): Promise<void>;
  tools?: Tools;
}

export function createKeepAwake(deps: AwakeDeps) {
  let mode: AwakeMode = "off";
  let note: string | undefined;
  let resumable: "cocaine" | undefined;
  let caffeinate: ReturnType<AwakeDeps["startCaffeinate"]> | null = null;
  const supported = deps.platform === "darwin";
  const stopCaffeinate = () => { const running = caffeinate; caffeinate = null; running?.kill(); };
  const startCaffeinate = () => {
    if (caffeinate) return;
    const child = deps.startCaffeinate(deps.pid);
    caffeinate = child;
    // caffeinate ends only when stopped, or when something killed it: then the mode is no longer true.
    child.once("exit", () => { if (caffeinate === child) { caffeinate = null; if (mode !== "off") { mode = "off"; note = "Keep awake stopped: its caffeinate process ended."; } } });
  };
  const endCocaine = async () => { await deps.removeToken(deps.token).catch(() => {}); };

  const read = async (): Promise<AwakeState> => {
    if (!supported) return { mode: "off", supported };
    if (mode === "cocaine" && !sleepDisabled(await deps.readPmset().catch(() => ""))) {
      // The guard turned sleep back on by itself: the battery fell below the floor.
      await endCocaine();
      stopCaffeinate();
      mode = "off";
      note = `Cocaine turned off: the battery fell below ${BATTERY_FLOOR}%.`;
    }
    // Sleep off while Morphise holds no Cocaine: another app, a manual pmset, or a guard stopped by force. Only root can undo it.
    if (mode !== "cocaine" && !note && sleepDisabled(await deps.readPmset().catch(() => ""))) return { mode, supported, note: "System sleep is turned off outside Morphise (pmset disablesleep), so the lid will not sleep this Mac. Run `sudo pmset -a disablesleep 0` to undo it." };
    return { mode, supported, ...(resumable ? { resumable } : {}), ...(note ? { note } : {}) };
  };
  const remember = (next: AwakeMode) => deps.save(next).catch((error: unknown) => console.warn(`[morphise] keep awake: could not save the mode: ${error instanceof Error ? error.message : String(error)}`));

  const set = async (next: AwakeMode): Promise<AwakeState> => {
    if (!supported) return { mode: "off", supported, note: "Keep awake works only on a Mac." };
    note = undefined;
    resumable = undefined;
    if (next === mode) return read();
    if (next === "cocaine") {
      await deps.writeToken(deps.token);
      try {
        await deps.runAsAdmin(guardLaunch(guardScript({ pid: deps.pid, token: deps.token, tools: deps.tools }), deps.tools?.sh));
      } catch (error) {
        await endCocaine();
        note = /cancel/i.test(String(error)) ? "Cocaine needs your Mac password; nothing changed." : `Cocaine could not start: ${error instanceof Error ? error.message : String(error)}`;
        return { mode, supported, note };
      }
      startCaffeinate();
      mode = "cocaine";
      await remember(mode);
      return { mode, supported };
    }
    if (mode === "cocaine") await endCocaine();
    if (next === "caffeine") startCaffeinate(); else stopCaffeinate();
    mode = next;
    await remember(mode);
    return { mode, supported };
  };

  /** At start-up: the mode saved before the last restart, as far as it can come back without asking for anything. */
  const restore = async () => {
    if (!supported) return;
    const saved = await deps.readSaved().catch(() => null);
    if (saved !== "caffeine" && saved !== "cocaine") return;
    startCaffeinate();
    mode = "caffeine";
    if (saved === "cocaine") {
      resumable = "cocaine";
      note = "Paseo restarted, so the Mac is kept awake with the lid open. Turn Cocaine on again to keep it awake with the lid closed; it asks for your password.";
    }
  };

  // The plugin stopping (a reload, an update, the daemon quitting) ends what runs; the saved mode stays for the next start.
  const stop = async () => { if (mode === "cocaine") await endCocaine(); stopCaffeinate(); mode = "off"; };
  return { read, set, stop, restore };
}

const appleScriptString = (text: string) => `"${text.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;

export function registerKeepAwake(server: PluginServerContext) {
  const folder = join(process.env.PASEO_HOME || join(homedir(), ".paseo"), "plugin-data", "morphise", "keep-awake");
  const awake = createKeepAwake({
    platform: process.platform,
    pid: process.pid,
    token: join(folder, "cocaine"),
    startCaffeinate: (pid) => spawn("/usr/bin/caffeinate", ["-d", "-i", "-m", "-w", String(pid)], { stdio: "ignore" }),
    runAsAdmin: (line) => new Promise((resolve, reject) => execFile("/usr/bin/osascript", ["-e", `do shell script ${appleScriptString(line)} with administrator privileges with prompt "Morphise needs your password to keep this Mac awake with the lid closed (Cocaine)."`], { timeout: 120_000 }, (error, _out, stderr) => (error ? reject(new Error(stderr.trim() || error.message)) : resolve()))),
    readPmset: () => new Promise((resolve, reject) => execFile("/usr/bin/pmset", ["-g"], { timeout: 5000 }, (error, stdout) => (error ? reject(error) : resolve(stdout)))),
    writeToken: async (path) => { await mkdir(folder, { recursive: true, mode: 0o700 }); await writeFile(path, "", { mode: 0o600 }); },
    removeToken: (path) => rm(path, { force: true }),
    readSaved: async () => {
      const text = (await readFile(join(folder, "mode"), "utf8").catch(() => "")).trim();
      return (AWAKE_MODES as readonly string[]).includes(text) ? (text as AwakeMode) : null;
    },
    save: async (mode) => { await mkdir(folder, { recursive: true, mode: 0o700 }); await writeFile(join(folder, "mode"), `${mode}\n`, { mode: 0o600 }); },
  });
  // A token left by a Morphise process that ended without cleaning up: removing it ends any guard still waiting on it. Then the saved
  // mode comes back.
  void rm(join(folder, "cocaine"), { force: true }).then(() => awake.restore());
  server.handle(awakeState, () => awake.read());
  server.handle(awakeSet, ({ mode }) => awake.set(mode));
  return () => void awake.stop();
}
