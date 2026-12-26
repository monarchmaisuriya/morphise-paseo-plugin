import type { Translate } from "./i18n";

export function parseBoardTime(value: string | number | null | undefined): number | null {
  if (typeof value === "number") {
    return Number.isFinite(value) && value > 0 ? value : null;
  }
  if (typeof value !== "string") {
    return null;
  }
  const trimmed = value.trim();
  if (!trimmed) {
    return null;
  }
  const normalized = trimmed.includes("T") ? trimmed : trimmed.replace(" ", "T");
  const parsed = Date.parse(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

const pad = (n: number) => String(n).padStart(2, "0");

export function durationText(t: Translate, ms: number): string {
  const sec = Math.max(0, Math.round((Number.isFinite(ms) ? ms : 0) / 1000));
  if (sec < 60) {
    return t("time.seconds", { s: sec });
  }
  if (sec < 3600) {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return s > 0 ? t("time.minutesSeconds", { m, s: pad(s) }) : t("time.minutes", { m });
  }
  if (sec < 86_400) {
    const h = Math.floor(sec / 3600);
    const m = Math.floor((sec % 3600) / 60);
    return m > 0 ? t("time.hoursMinutes", { h, m: pad(m) }) : t("time.hours", { h });
  }
  const d = Math.floor(sec / 86_400);
  const h = Math.floor((sec % 86_400) / 3600);
  return h > 0 ? t("time.daysHours", { d, h }) : t("time.days", { d });
}

export function relativeText(
  t: Translate,
  value: number | string | null | undefined,
  nowMs: number = Date.now(),
): string {
  const ts = parseBoardTime(value);
  if (ts === null) {
    return "";
  }
  const diffMs = Math.max(0, nowMs - ts);
  if (diffMs < 5_000) {
    return t("time.justNow");
  }
  const sec = Math.round(diffMs / 1000);
  const mins = Math.floor(sec / 60);
  const hrs = Math.floor(mins / 60);
  let duration: string;
  if (sec < 60) duration = t("time.seconds", { s: sec });
  else if (mins < 60) duration = t("time.minutes", { m: mins });
  else if (hrs < 24) duration = t("time.hours", { h: hrs });
  else duration = t("time.days", { d: Math.floor(hrs / 24) });
  return t("time.ago", { duration });
}

export type Clock = (value: number | string | null | undefined) => string;

export function createClock(locale: string): Clock {
  let today: Intl.DateTimeFormat | null = null;
  let otherDay: Intl.DateTimeFormat | null = null;
  try {
    today = new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit" });
    otherDay = new Intl.DateTimeFormat(locale, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  } catch {
    // Some phones ship without Intl data. Format by hand below.
  }
  return (value) => {
    const ts = parseBoardTime(value);
    if (ts === null) {
      return typeof value === "string" ? value : "";
    }
    const date = new Date(ts);
    const isToday = date.toDateString() === new Date().toDateString();
    if (today && otherDay) {
      return (isToday ? today : otherDay).format(date);
    }
    const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`;
    return isToday ? time : `${date.getMonth() + 1}/${date.getDate()} ${time}`;
  };
}

const WIDE = "\\u2e80-\\u9fff\\uac00-\\ud7a3\\uf900-\\ufaff\\uff00-\\uff60";
const CLOSING = "\\u3001\\u3002\\u3009\\u300b\\u300d\\u300f\\u3011\\uff01\\uff09\\uff0c\\uff1a\\uff1b\\uff1f";
const WIDE_CHAR = new RegExp(`[${WIDE}]`);
/** A line can break at a space and around each Chinese, Japanese or Korean character, but not before closing punctuation. */
const PIECES = new RegExp(`(\\s*)([${WIDE}][${CLOSING}]*|[^\\s${WIDE}]+[${CLOSING}]*)`, "g");

/** Width in Latin characters. */
const textWidth = (text: string) => [...text].reduce((sum, char) => sum + (WIDE_CHAR.test(char) ? 1.6 : 1), 0);

/** Shortens one line to fit `max` Latin characters. */
export function clipText(text: string, max: number): string {
  if (textWidth(text) <= max) return text;
  const chars = [...text];
  while (chars.length > 1 && textWidth(chars.join("")) > max - 1) chars.pop();
  return `${chars.join("").trimEnd()}…`;
}

/** Breaks a title into at most two lines of about `max` Latin characters. */
export function wrapTitle(text: string, max: number): string[] {
  const lines: string[] = [];
  let line = "";
  for (const [, space, piece] of text.trim().matchAll(PIECES)) {
    const next = line ? `${line}${space ? " " : ""}${piece}` : piece;
    if (line && textWidth(next) > max) {
      lines.push(line);
      line = piece;
    } else {
      line = next;
    }
  }
  if (line) lines.push(line);
  return lines.length > 2 ? [lines[0], `${lines[1].slice(0, Math.max(1, lines[1].length - 1))}…`] : lines;
}
