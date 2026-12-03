export interface ProviderSummary { title: string; rows: Array<{ label: string; value: string }> }
const record = (value: unknown): Record<string, unknown> | undefined => value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : undefined;
const scalar = (value: unknown): string | undefined => typeof value === "string" && value.length <= 2000 ? value : typeof value === "number" && Number.isFinite(value) ? String(value) : typeof value === "boolean" ? String(value) : undefined;

/** Presentation only: recognized provider records never become executable controls. */
export function providerSummary(name: string, input: unknown, output: unknown): ProviderSummary | undefined {
  if (name !== "hub" && name !== "github") return undefined;
  const raw = [typeof input === "string" ? input : JSON.stringify(input, null, 2) ?? "", typeof output === "string" ? output : JSON.stringify(output, null, 2) ?? ""];
  if (raw.some((text) => text.length > 40000 || text.split("\n").length > 1000 || text !== text.trimEnd())) return undefined;
  const request = record(input), envelope = record(output), details = record(envelope?.details) ?? envelope;
  const rows: ProviderSummary["rows"] = [];
  if (name === "github" && request) {
    const op = scalar(request.op);
    if (!op || !/^[a-z_]{1,80}$/.test(op)) return undefined;
    for (const key of ["repo", "path", "query", "pr", "run", "base", "head", "title"] as const) { const value = scalar(request[key]); if (request[key] !== undefined && value === undefined) return undefined; if (value !== undefined) rows.push({ label: key, value }); }
    return rows.length ? { title: `GitHub: ${op.replaceAll("_", " ")}`, rows } : undefined;
  }
  if (name !== "hub" || !details) return undefined;
  for (const key of ["jobs", "peers", "receipts"] as const) {
    const list = details[key];
    if (list === undefined) continue;
    if (!Array.isArray(list) || list.length > 100) return undefined;
    for (const [index, value] of list.entries()) {
      const item = record(value);
      if (!item) return undefined;
      if (["id", "name", "agent", "to", "status", "outcome", "error"].some((field) => item[field] !== undefined && scalar(item[field]) === undefined)) return undefined;
      const facts = ["id", "name", "agent", "to", "status", "outcome", "error"].flatMap((field) => { const value = scalar(item[field]); return value === undefined ? [] : [`${field}: ${value}`]; });
      if (!facts.length) return undefined;
      rows.push({ label: `${key.slice(0, -1)} ${index + 1}`, value: facts.join(" · ") });
    }
    if (!list.length) rows.push({ label: key, value: "Empty recorded list" });
  }
  return rows.length && rows.length <= 100 ? { title: "Recorded Hub result", rows } : undefined;
}
