// Links to dashboards, logs, traces and runs that a chat's messages name, so they can be opened from Activities.
// Only known hosts count, and a link that gives access by itself (a token, a signature, a public share) is left out.
import { z } from "zod";
import { hideSecrets, looksSecret } from "./secret-text";

export const MAX_EVIDENCE = 8;
export const evidenceSchema = z.object({ id: z.string(), url: z.string(), label: z.string(), kind: z.enum(["dashboard", "logs", "trace", "issue", "run", "other"]), at: z.string().nullable() });
export type Evidence = z.infer<typeof evidenceSchema>;

type Known = { host: RegExp; name: string; path?: RegExp };
const KNOWN: Known[] = [
  // Not the addresses programs send data to or read it from: their paths hold keys, and a person cannot open them.
  { host: /^(?!docs\.|www\.|status\.|p\.|api\.|.*\bintake\b)(?:[a-z0-9-]+\.)*datadoghq\.(?:com|eu)$/, name: "Datadog" },
  { host: /^(?!docs\.|www\.|status\.|develop\.|blog\.)(?:[a-z0-9-]+\.)*sentry\.io$/, name: "Sentry", path: /\/(?:issues|performance|traces|explore|dashboards?|replays)\b/ },
  { host: /^[a-z0-9-]+\.grafana\.net$/, name: "Grafana" },
  { host: /^ui(?:\.eu1)?\.honeycomb\.io$/, name: "Honeycomb" },
  { host: /^one(?:\.eu)?\.newrelic\.com$/, name: "New Relic" },
  { host: /^(?:us|eu|app)\.posthog\.com$/, name: "PostHog" },
  { host: /^app(?:\.eu)?\.amplitude\.com$/, name: "Amplitude" },
  { host: /^(?:[a-z0-9-]+\.)?console\.aws\.amazon\.com$/, name: "CloudWatch", path: /^\/cloudwatch\// },
  { host: /^console\.cloud\.google\.com$/, name: "Google Cloud", path: /^\/(?:logs|monitoring|traces|errors)\b/ },
  { host: /^github\.com$/, name: "GitHub Actions", path: /^\/[^/]+\/[^/]+\/actions\/runs\/\d+/ },
];
const GIVES_ACCESS = /(?:^|[-_.])(?:token|sig|signature|secret|password|passwd|auth|credential|api[-_]?key|access[-_]?key|session[-_]?id|jwt)(?:$|[-_.])|^key$/i;
const PUBLIC_SHARE = /\/(?:share|shared|public|public-dashboards|embed|embedded|snapshot|sb)(?:\/|$)/i;

const LINK = /\[([^\]\n]{1,200})\]\((https:\/\/[^\s)<>]+)\)|(https:\/\/[^\s<>"'`\]]+)/g;

function kindOf(name: string, path: string): Evidence["kind"] {
  if (name === "GitHub Actions") return "run";
  if (/\b(?:traces?|apm|performance)\b/i.test(path)) return "trace";
  if (/\blogs?\b|logsV2|log-groups/i.test(path)) return "logs";
  if (/\b(?:issues|errors)\b/i.test(path)) return "issue";
  return /\b(?:dash|dashboards?|d|boards?|insights|chart)\b/i.test(path) ? "dashboard" : "other";
}
const KIND_TEXT: Record<Evidence["kind"], string> = { dashboard: "dashboard", logs: "logs", trace: "trace", issue: "issue", run: "run", other: "link" };

/** The evidence link a URL is, or null. */
export function readEvidence(raw: string, label: string | null, at: string | null): Evidence | null {
  // Punctuation after a bare link belongs to the sentence; a closing bracket too, unless the link opened one.
  let value = raw.replace(/[.,;:!?*_]+$/, "");
  while (value.endsWith(")") && value.split("(").length < value.split(")").length) value = value.slice(0, -1).replace(/[.,;:!?*_]+$/, "");
  let url: URL;
  try { url = new URL(value); } catch { return null; }
  if (url.protocol !== "https:" || url.username || url.password || value.length > 2000) return null;
  const known = KNOWN.find((entry) => entry.host.test(url.hostname) && (!entry.path || entry.path.test(url.pathname)));
  if (!known || url.pathname === "/" && !url.hash) return null;
  let plain = value;
  try { plain = decodeURIComponent(value); } catch { /* a stray % is kept as it is */ }
  const inHash = new URLSearchParams(url.hash.includes("?") ? url.hash.slice(url.hash.indexOf("?")) : url.hash.slice(1));
  const names = [...url.searchParams.keys(), ...inHash.keys()].map((name) => name.replace(/([a-z])([A-Z])/g, "$1-$2"));
  if (names.some((name) => GIVES_ACCESS.test(name)) || PUBLIC_SHARE.test(url.pathname) || looksSecret(plain) || looksSecret(value)) return null;
  const kind = kindOf(known.name, `${url.pathname}${url.hash}`);
  const words = label && !/^https?:/i.test(label.trim()) ? hideSecrets(label.replace(/[*_`]/g, "").replace(/\s+/g, " ").trim()).slice(0, 120) : "";
  return { id: `evidence:${value}`, url: value, label: words || `${known.name} ${KIND_TEXT[kind]}`, kind, at };
}

/** The evidence in messages (oldest first), newest first, each link once, with the ones already known kept behind. */
export function collectEvidence(messages: readonly { text: string; at: string | null }[], earlier: readonly Evidence[] = []): Evidence[] {
  const found = new Map<string, Evidence>([...earlier].reverse().map((item) => [item.url, item]));
  for (const message of messages) for (const match of message.text.matchAll(LINK)) {
    const item = readEvidence(match[2] ?? match[3]!, match[1] ?? null, message.at);
    if (!item) continue;
    found.delete(item.url);
    found.set(item.url, item);
  }
  return [...found.values()].reverse().slice(0, MAX_EVIDENCE);
}
