// Missing timestamps are not evidence of recent use. Running/selected rows are supplied as protected keys by the caller.
export function recentActivity(values: readonly (string | null | undefined)[], now: number, hours: number): boolean {
  return values.some((value) => { const time = value ? Date.parse(value) : NaN; return Number.isFinite(time) && time >= now - hours * 3600000; });
}

export function recentRows<Ref extends { key: string }>(refs: readonly Ref[], recent: ReadonlySet<string>, protectedKeys: ReadonlySet<string>, expanded: boolean) {
  const rows = expanded ? [...refs] : refs.filter((ref) => recent.has(ref.key) || protectedKeys.has(ref.key));
  return { rows, hidden: refs.length - rows.length };
}
