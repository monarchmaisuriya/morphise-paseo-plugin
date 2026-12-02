import type { RemoteAttachment } from "../../shared/connections";

export const ATTACHMENT_LIMIT = 100;
export const PREVIEW_BYTES = 2 * 1024 * 1024;

export function githubAttachments(body: string): { attachments: RemoteAttachment[]; attachmentCount: number } {
  const found = new Map<string, RemoteAttachment>();
  for (const match of body.matchAll(/https:\/\/[^\s<>"')\]]+/gi)) {
    let url: URL;
    try { url = new URL(match[0]); } catch { continue; }
    if (url.username || url.password || url.port || url.protocol !== "https:") continue;
    const upload = url.hostname === "github.com" && /^\/user-attachments\/(?:assets|files)\//.test(url.pathname);
    if (!upload && url.hostname !== "user-images.githubusercontent.com" && url.hostname !== "private-user-images.githubusercontent.com") continue;
    if (found.has(url.href)) continue;
    const path = url.pathname.split("/").filter(Boolean);
    const raw = path[path.length - 1] ?? "Attachment";
    let name: string;
    try { name = decodeURIComponent(raw); } catch { name = raw; }
    const before = body.slice(Math.max(0, match.index! - 250), match.index);
    const label = /!?\[([^\]\n]{1,200})\]\($/.exec(before)?.[1];
    const image = /!\[[^\]\n]*\]\($/.test(before) || /<img\b[^>]*\bsrc\s*=\s*["']?$/i.test(before) || /\.(png|jpe?g|gif|webp)$/i.test(url.pathname);
    found.set(url.href, { id: url.href, name: label || name, url: url.href, mimeType: image ? "image/unknown" : "application/octet-stream", size: null });
  }
  return { attachments: [...found.values()].slice(0, ATTACHMENT_LIMIT), attachmentCount: found.size };
}

export async function rasterPreview(response: Response, maxBytes = PREVIEW_BYTES): Promise<string> {
  if (!response.ok) throw new Error(`Attachment preview answered HTTP ${response.status}`);
  if (Number(response.headers.get("content-length") ?? 0) > maxBytes) { await response.body?.cancel(); throw new Error(`Attachment preview exceeds ${maxBytes / (1024 * 1024)} MiB`); }
  const reader = response.body?.getReader();
  if (!reader) throw new Error("Attachment preview returned no image data");
  const chunks: Uint8Array[] = [];
  let length = 0;
  try {
    while (true) {
      const next = await reader.read();
      if (next.done) break;
      length += next.value.byteLength;
      if (length > maxBytes) { await reader.cancel(); throw new Error(`Attachment preview exceeds ${maxBytes / (1024 * 1024)} MiB`); }
      chunks.push(next.value);
    }
  } finally { reader.releaseLock(); }
  const bytes = Buffer.concat(chunks);
  const mime = bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])) ? "image/png" : bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255 ? "image/jpeg" : /^GIF8[79]a$/.test(bytes.toString("ascii", 0, 6)) ? "image/gif" : bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP" ? "image/webp" : null;
  if (!mime) throw new Error("Preview supports PNG, JPEG, GIF and WebP images only. Open the file to view this attachment.");
  return `data:${mime};base64,${bytes.toString("base64")}`;
}
