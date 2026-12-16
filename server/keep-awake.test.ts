import { execFile, spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import { chmodSync, existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { AwakeMode } from "../shared/keep-awake";
import { createKeepAwake, guardLaunch, guardScript, sleepDisabled, type AwakeDeps } from "./keep-awake";

// Stand-ins for pmset and ioreg that log their arguments and read the battery and lid from files, so the real guard script runs here
// without root.
let dir: string;
const tools = () => ({ pmset: join(dir, "pmset"), ioreg: join(dir, "ioreg"), sh: "/bin/sh" });
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "morphise-awake-"));
  writeFileSync(join(dir, "battery"), "Now drawing from 'AC Power'\n -InternalBattery-0 (id=1)\t80%; charging;");
  writeFileSync(join(dir, "lid"), "No");
  writeFileSync(join(dir, "pmset"), `#!/bin/sh\necho "$@" >> '${dir}/log'\n[ "$1" = "-g" ] && [ "$2" = "batt" ] && cat '${dir}/battery'\nexit 0\n`);
  writeFileSync(join(dir, "ioreg"), `#!/bin/sh\necho '"AppleClamshellState" = '$(cat '${dir}/lid')\n`);
  chmodSync(join(dir, "pmset"), 0o755); chmodSync(join(dir, "ioreg"), 0o755);
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));
const log = () => (existsSync(join(dir, "log")) ? readFileSync(join(dir, "log"), "utf8").trim().split("\n").filter((line) => line !== "-g batt") : []);
const run = (script: string) => new Promise<void>((done, reject) => execFile("/bin/sh", ["-c", script], { timeout: 20_000 }, (error) => (error ? reject(error) : done())));
const keeper = () => { const child = spawn("/bin/sleep", ["30"]); return child; };
// Waits until the guard has logged `count` commands (it starts in its own shell, which can be slow under load).
const logged = async (count: number) => { for (let tries = 0; tries < 100 && log().length < count; tries++) await new Promise((wait) => setTimeout(wait, 100)); };

describe("the Cocaine guard (runs as root)", () => {
  it("turns sleep off, and back on as soon as the token is removed", async () => {
    const token = join(dir, "token"); writeFileSync(token, "");
    const alive = keeper();
    const done = run(guardScript({ pid: alive.pid!, token, every: 0.2, tools: tools() }));
    await logged(1);
    expect(log()).toEqual(["-a disablesleep 1"]);
    rmSync(token);
    await done;
    alive.kill();
    expect(log()).toEqual(["-a disablesleep 1", "-a disablesleep 0"]);
  });
  it("turns sleep back on when Morphise's process ends, and puts a Mac with its lid closed to sleep", async () => {
    const token = join(dir, "token"); writeFileSync(token, "");
    writeFileSync(join(dir, "lid"), "Yes");
    const alive = keeper();
    const done = run(guardScript({ pid: alive.pid!, token, every: 0.2, tools: tools() }));
    await logged(1);
    alive.kill();
    await done;
    expect(log()).toEqual(["-a disablesleep 1", "-a disablesleep 0", "sleepnow"]);
  });
  it("turns sleep back on below the battery floor on battery power, but not on mains power", async () => {
    const token = join(dir, "token"); writeFileSync(token, "");
    writeFileSync(join(dir, "battery"), "Now drawing from 'AC Power'\n -InternalBattery-0 (id=1)\t5%; charging;");
    const alive = keeper();
    const done = run(guardScript({ pid: alive.pid!, token, every: 0.2, tools: tools() }));
    await logged(1);
    // Two battery checks on mains power at 5% have passed and sleep is still off.
    await new Promise((wait) => setTimeout(wait, 500));
    expect(log()).toEqual(["-a disablesleep 1"]);
    writeFileSync(join(dir, "battery"), "Now drawing from 'Battery Power'\n -InternalBattery-0 (id=1)\t9%; discharging;");
    await done;
    alive.kill();
    expect(log()).toEqual(["-a disablesleep 1", "-a disablesleep 0"]);
    expect(existsSync(token)).toBe(true);
  });
  it("starts detached through the same script, so the password prompt returns at once", async () => {
    const token = join(dir, "token"); writeFileSync(token, "");
    const alive = keeper();
    const started = Date.now();
    await run(guardLaunch(guardScript({ pid: alive.pid!, token, every: 0.2, tools: tools() })));
    expect(Date.now() - started).toBeLessThan(2000);
    await logged(1);
    expect(log()).toEqual(["-a disablesleep 1"]);
    rmSync(token);
    await logged(2);
    alive.kill();
    expect(log()).toEqual(["-a disablesleep 1", "-a disablesleep 0"]);
  });
  it("refuses anything but a plain process id and path", () => {
    expect(() => guardScript({ pid: 0, token: "/tmp/x" })).toThrow();
    expect(() => guardScript({ pid: 12, token: "/tmp/x'; rm -rf ~; '" })).toThrow();
  });
});

describe("the Keep awake modes", () => {
  const fake = (overrides: Partial<AwakeDeps> = {}) => {
    const calls: string[] = [];
    let disabled = false;
    let saved: AwakeMode | null = null;
    const children: EventEmitter[] = [];
    const deps: AwakeDeps = {
      platform: "darwin", pid: 4242, token: join(dir, "token"),
      startCaffeinate: (pid) => { calls.push(`caffeinate ${pid}`); const child = Object.assign(new EventEmitter(), { kill: () => { calls.push("caffeinate stop"); child.emit("exit"); } }); children.push(child); return child; },
      runAsAdmin: async () => { calls.push("admin"); disabled = true; },
      readPmset: async () => (disabled ? " SleepDisabled\t\t1\n" : " SleepDisabled\t\t0\n"),
      writeToken: async (path) => { calls.push("token on"); writeFileSync(path, ""); },
      removeToken: async (path) => { calls.push("token off"); rmSync(path, { force: true }); disabled = false; },
      readSaved: async () => saved,
      save: async (mode) => { saved = mode; },
      ...overrides,
    };
    return { awake: createKeepAwake(deps), calls, children, setDisabled: (value: boolean) => { disabled = value; }, saved: () => saved, setSaved: (mode: AwakeMode | null) => { saved = mode; } };
  };
  it("Caffeine holds caffeinate on this process, needs no password, and stops it when turned off", async () => {
    const { awake, calls } = fake();
    expect(await awake.set("caffeine")).toEqual({ mode: "caffeine", supported: true });
    expect(await awake.set("off")).toEqual({ mode: "off", supported: true });
    expect(calls).toEqual(["caffeinate 4242", "caffeinate stop"]);
  });
  it("Cocaine writes the token, starts the root guard once, and ends it by removing the token", async () => {
    const { awake, calls } = fake();
    expect(await awake.set("cocaine")).toEqual({ mode: "cocaine", supported: true });
    expect(await awake.read()).toEqual({ mode: "cocaine", supported: true });
    expect(await awake.set("caffeine")).toEqual({ mode: "caffeine", supported: true });
    expect(calls).toEqual(["token on", "admin", "caffeinate 4242", "token off"]);
    expect(existsSync(join(dir, "token"))).toBe(false);
  });
  it("remembers the choice, so a restarted plugin keeps the Mac awake again", async () => {
    const first = fake();
    await first.awake.set("caffeine");
    expect(first.saved()).toBe("caffeine");
    // A reload or update starts a new plugin process; caffeinate ended with the old one.
    const second = fake();
    second.setSaved(first.saved());
    await second.awake.restore();
    expect(await second.awake.read()).toEqual({ mode: "caffeine", supported: true });
    expect(second.calls).toEqual(["caffeinate 4242"]);
    await second.awake.set("off");
    expect(second.saved()).toBe("off");
  });

  it("brings Cocaine back as Caffeine after a restart, and says so, since the closed-lid part needs a new password", async () => {
    const restarted = fake();
    restarted.setSaved("cocaine");
    await restarted.awake.restore();
    expect(restarted.calls).toEqual(["caffeinate 4242"]);
    expect(await restarted.awake.read()).toEqual({
      mode: "caffeine",
      supported: true,
      resumable: "cocaine",
      note: "Paseo restarted, so the Mac is kept awake with the lid open. Turn Cocaine on again to keep it awake with the lid closed; it asks for your password.",
    });
    // Choosing Cocaine again, or anything else, clears the offer.
    await restarted.awake.set("cocaine");
    expect(await restarted.awake.read()).toEqual({ mode: "cocaine", supported: true });
  });

  it("restores nothing when nothing was on, or off a Mac", async () => {
    const off = fake();
    await off.awake.restore();
    expect(off.calls).toEqual([]);
    const linux = fake({ platform: "linux" });
    linux.setSaved("caffeine");
    await linux.awake.restore();
    expect(linux.calls).toEqual([]);
  });

  it("a cancelled password leaves everything as it was", async () => {
    const { awake, calls } = fake({ runAsAdmin: async () => { throw new Error("User canceled. (-128)"); } });
    expect(await awake.set("cocaine")).toEqual({ mode: "off", supported: true, note: "Cocaine needs your Mac password; nothing changed." });
    expect(calls).toEqual(["token on", "token off"]);
  });
  it("reports Cocaine off once the guard turned sleep back on (the battery floor)", async () => {
    const { awake, setDisabled } = fake();
    await awake.set("cocaine");
    setDisabled(false);
    expect(await awake.read()).toMatchObject({ mode: "off", note: expect.stringContaining("battery") });
  });
  it("says so when system sleep is off outside Morphise", async () => {
    const { awake, setDisabled } = fake();
    setDisabled(true);
    expect(await awake.read()).toMatchObject({ mode: "off", note: expect.stringContaining("outside Morphise") });
  });
  it("does nothing off a Mac", async () => {
    const { awake, calls } = fake({ platform: "linux" });
    expect(await awake.set("cocaine")).toMatchObject({ mode: "off", supported: false });
    expect(calls).toEqual([]);
  });
  it("reads pmset's SleepDisabled line", () => {
    expect(sleepDisabled("System-wide power settings:\n SleepDisabled\t\t1\n")).toBe(true);
    expect(sleepDisabled(" SleepDisabled\t\t0\n")).toBe(false);
  });
});
