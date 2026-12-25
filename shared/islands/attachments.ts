// Ported from Floating Islands (jeroenfrenken/islands, MIT, see NOTICE.md): shared/attachments.ts
import { defineRpc } from "@getpaseo/plugin";
import { z } from "zod";

/** Largest file the dialog sends to the host, before base64. */
export const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024;

/**
 * Stores a file from the New workspace dialog on the daemon machine, so the first agent can read it.
 * Images travel with the prompt instead; this is for everything else (PDFs, logs, archives).
 */
export const saveAttachmentRpc = defineRpc({
  name: "morphise.islands.attachment",
  input: z.object({
    fileName: z.string().min(1).max(255),
    mimeType: z.string().max(255),
    /** File contents, base64 without a data: prefix. */
    base64: z.string().max(Math.ceil((MAX_ATTACHMENT_BYTES * 4) / 3) + 4),
  }),
  output: z.object({ id: z.string(), path: z.string(), size: z.number() }),
});
