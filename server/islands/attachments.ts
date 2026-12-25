// Ported from Floating Islands (jeroenfrenken/islands, MIT, see NOTICE.md): server/attachments.ts
import { randomUUID } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { MAX_ATTACHMENT_BYTES } from "../../shared/islands/attachments";

/** Files land in the system temp folder, one folder per file so names never collide. */
const ROOT = join(tmpdir(), "morphise-new-workspace");

export async function saveAttachment(input: { fileName: string; mimeType: string; base64: string }) {
  const bytes = Buffer.from(input.base64, "base64");
  if (bytes.length > MAX_ATTACHMENT_BYTES) throw new Error("The file is larger than 10 MB.");
  // Keep only a plain file name: no directories, no leading dots, no control characters.
  const safeName =
    basename(input.fileName)
      .replace(/[\u0000-\u001f/\\]/g, "_")
      .replace(/^\.+/, "")
      .slice(0, 200) || "attachment";
  const id = randomUUID();
  const dir = join(ROOT, id);
  await mkdir(dir, { recursive: true, mode: 0o700 });
  const path = join(dir, safeName);
  await writeFile(path, bytes, { mode: 0o600 });
  return { id, path, size: bytes.length };
}
