// Adapted from Machine Cleaner by dutchakdev (MIT, v1.2.0, commit 62f34eded9088a0869cd40b2e1889606605e3329); see NOTICE.md.
import type { Artifact, DiskUsage } from "../../shared/machine-cleaner/cleanup";

const LOW_SPACE_CAP = 20 * 1024 ** 3;

export function isLowSpace({ availableBytes, totalBytes }: Pick<DiskUsage, "availableBytes" | "totalBytes">) {
  return availableBytes <= Math.min(totalBytes * 0.1, LOW_SPACE_CAP);
}

/** The selection can span drives. Only measured items count toward either estimate. */
export function estimateSelection(items: readonly Pick<Artifact, "kind" | "bytes" | "bytesKnown">[]) {
  let immediateBytes = 0;
  let trashBytes = 0;
  let unknownCount = 0;
  for (const item of items) {
    if (!item.bytesKnown) unknownCount++;
    else if (item.kind === "large-file") trashBytes += item.bytes;
    else immediateBytes += item.bytes;
  }
  const measured = (bytes: number) => unknownCount > 0 && bytes === 0 ? null : bytes;
  return {
    selectedBytes: measured(immediateBytes + trashBytes),
    immediateBytes: measured(immediateBytes),
    trashBytes,
    unknownCount,
  };
}
