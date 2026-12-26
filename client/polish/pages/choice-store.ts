import { sha256HexClient } from "../../folder/crypto";

declare const localStorage: { getItem(key: string): string | null; setItem(key: string, value: string): void };

const KEY = "morphise:choices:v1";
const TTL = 30 * 86400000;
const LIMIT = 100;
type Entry = { id: string; saved: number; values: number[] };

// Keep host identity and control labels out of the device's storage.
export const choiceDigest = sha256HexClient;
function identity(scope: string) {
  if (!scope) throw new Error("Missing choice scope");
  return choiceDigest(scope);
}

function valid(values: unknown): values is number[] {
  // Up to 32 inputs plus two numbers identifying the HTML control layout.
  return Array.isArray(values) && values.length > 0 && values.length <= 34 && Array.from(values).every(Number.isFinite);
}

function read(): Entry[] {
  const raw = localStorage.getItem(KEY);
  if (!raw) return [];
  let parsed: unknown;
  try { parsed = JSON.parse(raw); } catch (error) {
    if (error instanceof SyntaxError) return [];
    throw error;
  }
  if (!Array.isArray(parsed)) return [];
  const now = Date.now();
  const entries = parsed.slice(-LIMIT).filter((e) => e && typeof e.id === "string" && /^[a-f0-9]{64}$/.test(e.id)
    && Number.isSafeInteger(e.saved) && e.saved <= now && now - e.saved < TTL && valid(e.values))
    .map(({ id, saved, values }) => ({ id, saved, values }));
  if (entries.length !== parsed.length) localStorage.setItem(KEY, JSON.stringify(entries));
  return entries;
}

export function loadChoices(scope: string): number[] | null {
  const id = identity(scope);
  return read().find((entry) => entry.id === id)?.values ?? null;
}

export function saveChoices(scope: string, values: number[]): void {
  if (!valid(values)) throw new Error("Invalid choice values");
  const id = identity(scope);
  const entries = read().filter((entry) => entry.id !== id).slice(1 - LIMIT);
  entries.push({ id, saved: Date.now(), values });
  localStorage.setItem(KEY, JSON.stringify(entries));
}

export function forgetChoices(scope: string): void {
  const id = identity(scope);
  localStorage.setItem(KEY, JSON.stringify(read().filter((entry) => entry.id !== id)));
}
