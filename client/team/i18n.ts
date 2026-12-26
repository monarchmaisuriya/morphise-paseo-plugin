import { defineTranslations, useTranslation } from "@getpaseo/plugin/client";
import { useMemo } from "react";
import { type Clock, createClock, durationText, relativeText } from "./format";
import { en } from "./locales/en";
import { zhCN } from "./locales/zh-CN";

export const messages = defineTranslations({ resources: { en, "zh-CN": zhCN } });

export type Translate = ReturnType<typeof useTranslation<typeof en>>["t"];

export interface I18n {
  t: Translate;
  /** 2m 05s */
  duration: (ms: number) => string;
  /** 5m ago */
  relative: (value: number | string | null | undefined, nowMs?: number) => string;
  /** 14:05, with the date when it is not today */
  clock: Clock;
}

/** Follows the app's language. Mounted components re-render when it changes. */
export function useI18n(): I18n {
  const { t, locale } = useTranslation(messages);
  return useMemo(
    () => ({
      t,
      duration: (ms) => durationText(t, ms),
      relative: (value, nowMs) => relativeText(t, value, nowMs),
      clock: createClock(locale),
    }),
    [t, locale],
  );
}

const ROLES = ["coordinator", "worker", "monitor", "narrator"] as const;

export function roleText(t: Translate, role: string): string {
  const known = ROLES.find((name) => name === role);
  return known ? t(`role.${known}`) : role;
}

const STATUSES = ["working", "waiting", "killed"] as const;

export function statusText(t: Translate, status: string): string {
  const known = STATUSES.find((name) => name === status);
  return known ? t(`status.${known}`) : status;
}
