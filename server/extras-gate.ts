import type { PluginServerContext } from "@getpaseo/plugin/server";
import type { SettingsState } from "./settings-watch";
import { activeProfile, type ProfileDocument } from "../shared/document";
import { type ExtraKey, extraOn } from "../shared/extras";
import type { PhoneNotifyOptions } from "../shared/phone-notify";

interface ProfileReader {
  read(): Promise<SettingsState<ProfileDocument>>;
}

/** Whether a ported feature's switch is on. An unreadable profile counts as off. */
export function extraEnabled(profile: ProfileReader, key: ExtraKey): () => Promise<boolean> {
  return async () => {
    try {
      const state = await profile.read();
      return state.status === "ready" && extraOn(activeProfile(state.values).chat, key);
    } catch (error) {
      console.error(`[morphise] Could not read the profile to check the ${key} switch`, error);
      return false;
    }
  };
}

/**
 * The server context handed to a ported plugin: its hooks do nothing while the switch is off, so the
 * ported code runs unchanged. Its RPC handlers stay registered, so an open panel still answers.
 */
export function gatedServer(server: PluginServerContext, on: () => Promise<boolean>): PluginServerContext {
  const addHook = ((name: string, handler: (...args: unknown[]) => unknown) =>
    (server.addHook as (name: string, handler: (...args: unknown[]) => unknown) => () => void)(name, async (...args: unknown[]) => ((await on()) ? handler(...args) : undefined))) as PluginServerContext["addHook"];
  return new Proxy(server, {
    get(target, key) {
      if (key === "addHook") return addHook;
      const value = Reflect.get(target, key);
      return typeof value === "function" ? value.bind(target) : value;
    },
  });
}

/** Phone notifications' options from the profile; an unreadable profile turns both off. */
export function phoneNotifyOptions(profile: ProfileReader): () => Promise<PhoneNotifyOptions> {
  return async () => {
    const state = await profile.read().catch(() => null);
    const polish = state?.status === "ready" ? activeProfile(state.values).chat?.polish : undefined;
    return { subagents: polish?.phoneNotifySubagents === true, canceled: polish?.phoneNotifyCanceled === true };
  };
}
