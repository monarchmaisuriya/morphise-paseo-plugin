import { readFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join } from "node:path";
import type { PluginHookContext, PluginServerContext } from "@getpaseo/plugin/server";
import { EXPO_PUSH_URL, hiddenPush, type PhoneNotifyOptions, phoneNotifyTest, type Push, pushBody, pushesFor, type PushPhone, pushPhones, type PushReason, READ_PERMISSION } from "../shared/phone-notify";
import { createPendingPermissions } from "./pending-permissions";

type Paseo = PluginHookContext["paseo"];

const home = () => process.env.PASEO_HOME || join(homedir(), ".paseo");

async function serverId(): Promise<string | undefined> {
  if (process.env.PASEO_SERVER_ID) return process.env.PASEO_SERVER_ID;
  return readFile(join(home(), "server-id"), "utf8").then((text) => text.trim() || undefined, () => undefined);
}

async function phonesFor(paseo: Paseo, reason: PushReason | "test"): Promise<PushPhone[]> {
  const text = await readFile(join(home(), "push-tokens.json"), "utf8").catch(() => null);
  if (text === null) return [];
  const { accounts } = await paseo.access.accounts.list();
  const readers = new Set(accounts.filter((account) => account.permissions?.includes(READ_PERMISSION)).map((account) => account.id));
  return pushPhones(JSON.parse(text), reason, Date.now(), readers);
}

/** Posts one message per phone to Expo, which delivers it to the Paseo app. Returns how many phones it went to. */
export async function sendPush(paseo: Paseo, reason: PushReason | "test", push: Push, send: typeof fetch = fetch): Promise<number> {
  const phones = await phonesFor(paseo, reason);
  if (phones.length === 0) return 0;
  const id = await serverId();
  const messages = phones.map(({ token, hidePreviews }) => {
    const { title, body, data } = hidePreviews && reason !== "test" ? hiddenPush(reason, push) : push;
    return { to: token, title, body, sound: "default", priority: "high", data: { ...(id ? { serverId: id } : {}), ...data } };
  });
  const response = await send(EXPO_PUSH_URL, { method: "POST", headers: { "Content-Type": "application/json", Accept: "application/json" }, body: JSON.stringify(messages) });
  if (!response.ok) throw new Error(`Expo push answered ${response.status}`);
  return phones.length;
}

async function lastReply(paseo: Paseo, agentId: string, turnId: string | null): Promise<string> {
  if (turnId === null) return "";
  const page = await paseo.agents.ref(agentId).timeline.refetch({ direction: "tail", limit: 1, wholeTurns: true });
  const texts = page.entries.filter((entry) => entry.turnId === turnId).map((entry) => entry.item as { type?: string; text?: unknown }).filter((item) => item.type === "assistant_message" && typeof item.text === "string");
  return String(texts.at(-1)?.text ?? "");
}

function route(agent: { id: string; workspaceId: string | null }, reason: PushReason): Record<string, string> {
  return { agentId: agent.id, reason, ...(agent.workspaceId ? { workspaceId: agent.workspaceId } : {}) };
}

/**
 * Pushes finished turns, failures and permission requests. Background helpers are skipped; subagents and canceled turns
 * follow their options (pushesFor). One permission push per agent until that request is answered. Hooks arrive through
 * the switch's gate.
 */
export function registerPhoneNotify(server: PluginServerContext, gated: PluginServerContext, options: () => Promise<PhoneNotifyOptions>): () => void {
  const waiting = new Set<string>();
  const pending = createPendingPermissions(() => server.paseo);
  const report = (error: unknown) => console.error("[morphise] Phone notification failed", error);
  const removers = [
    gated.addHook("agent.turn.after", async ({ agent, turnId, outcome }, { paseo }) => {
      if (!pushesFor(agent, await options(), outcome.kind)) return;
      const title = agent.title || "Agent";
      if (outcome.kind === "failed") return void sendPush(paseo, "error", { title, body: pushBody(outcome.error.message) || "The turn failed.", data: route(agent, "error") }).catch(report);
      if (outcome.kind === "canceled") return void sendPush(paseo, "finished", { title, body: "Stopped.", data: route(agent, "finished") }).catch(report);
      const reply = await lastReply(paseo, agent.id, turnId).catch(() => "");
      await sendPush(paseo, "finished", { title, body: pushBody(reply) || "Finished.", data: route(agent, "finished") }).catch(report);
    }),
    // Returns at once: Paseo holds the request back until this answers.
    gated.addHook("agent.permission.before", async ({ agent, request }) => {
      pending.watch(agent.id, request.id, async () => {
        if (waiting.has(agent.id)) return;
        // Marked before anything is awaited, so an answer that arrives meanwhile is seen below.
        waiting.add(agent.id);
        if (!pushesFor(agent, await options())) return void waiting.delete(agent.id);
        if (!waiting.has(agent.id)) return;
        const body = pushBody([request.title ?? request.name, request.description].filter(Boolean).join(": ")) || "Needs your permission.";
        await sendPush(server.paseo, "permission", { title: agent.title || "Agent", body, data: route(agent, "permission") }).catch(report);
      });
    }),
    // Not gated: a request answered after the switch went off still frees the agent.
    server.addHook("agent.permission.after", async ({ agent, requestId }) => { pending.settled(agent.id, requestId); waiting.delete(agent.id); }),
    server.addHook("agent.archive.after", async ({ agent }) => void waiting.delete(agent.id)),
  ];
  server.handle(phoneNotifyTest, async () => {
    try {
      return { phones: await sendPush(server.paseo, "test", { title: "Morphise", body: "Phone notifications from Morphise are working.", data: {} }) };
    } catch (error) {
      return { phones: 0, error: error instanceof Error ? error.message : String(error) };
    }
  });
  return () => { removers.forEach((remove) => remove()); pending.stop(); };
}
