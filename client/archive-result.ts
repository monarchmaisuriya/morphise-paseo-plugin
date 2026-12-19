// What Paseo's answer to a workspace archive means. Since Paseo 0.22.0 an archive that would lose work
// (uncommitted changes, a running agent, a plugin's warning) is blocked: nothing changes, archivedAt is
// null, error is null, and warnings say why. Only `force: true` archives it anyway.

export interface ArchiveAnswer {
  archivedAt: string | null;
  error: string | null;
  warnings?: readonly { message: string; plugin?: { name: string } }[];
}

export type ArchiveOutcome = { kind: "archived" } | { kind: "blocked"; reasons: string[] } | { kind: "failed"; error: string };

export function archiveOutcome(answer: ArchiveAnswer): ArchiveOutcome {
  if (answer.error) return { kind: "failed", error: answer.error };
  if (answer.archivedAt) return { kind: "archived" };
  if (answer.warnings?.length) return { kind: "blocked", reasons: answer.warnings.map((warning) => (warning.plugin ? `${warning.plugin.name}: ${warning.message}` : warning.message)) };
  return { kind: "failed", error: "Paseo did not archive it and gave no reason." };
}

export function blockedMessage(name: string, reasons: readonly string[]): string {
  return `Paseo kept ${name} open: ${reasons.join(" ")}`;
}
