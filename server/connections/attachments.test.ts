import { expect, it } from "vitest";
import { githubAttachments, rasterPreview } from "./attachments";
import { jiraAttachmentPreview } from "../../shared/connections";

it("lists unique GitHub uploads with image labels and file names, excluding lookalikes", () => {
  expect(githubAttachments('![Screenshot](https://github.com/user-attachments/assets/abc) [Log](https://github.com/user-attachments/files/1/debug.log) https://github.com.evil/user-attachments/assets/x https://evil.example/file.png https://github.com/user-attachments/assets/abc')).toEqual({ attachmentCount: 2, attachments: [{ id: "https://github.com/user-attachments/assets/abc", url: "https://github.com/user-attachments/assets/abc", name: "Screenshot", mimeType: "image/unknown", size: null }, { id: "https://github.com/user-attachments/files/1/debug.log", url: "https://github.com/user-attachments/files/1/debug.log", name: "Log", mimeType: "application/octet-stream", size: null }] });
});

it("accepts raster bytes but rejects HTML masquerading as an image and oversize bodies", async () => {
  expect(await rasterPreview(new Response(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))).toBe("data:image/png;base64,iVBORw0KGgo=");
  await expect(rasterPreview(new Response("<svg><script/></svg>", { headers: { "content-type": "image/png" } }))).rejects.toThrow("Preview supports PNG");
  await expect(rasterPreview(new Response("small", { headers: { "content-length": "2097153" } }))).rejects.toThrow("exceeds 2 MiB");
  await expect(rasterPreview(new Response(new Uint8Array(2097153)))).rejects.toThrow("exceeds 2 MiB");
});

it("caps displayed GitHub attachments while retaining an honest total", () => {
  const body = Array.from({ length: 101 }, (_, index) => `https://github.com/user-attachments/files/${index}/file.txt`).join("\n");
  const result = githubAttachments(body);
  expect(result.attachments).toHaveLength(100);
  expect(result.attachmentCount).toBe(101);
});

it("refuses credential-bearing URLs and unsupported or missing preview responses", async () => {
  expect(githubAttachments("https://token@github.com/user-attachments/assets/1 https://github.com:444/user-attachments/assets/2 https://user-images.githubusercontent.com.evil/x.png")).toEqual({ attachments: [], attachmentCount: 0 });
  await expect(rasterPreview(new Response(null, { status: 404 }))).rejects.toThrow("HTTP 404");
  await expect(rasterPreview(new Response(null))).rejects.toThrow("no image data");
});

it("cancels a multi-chunk response as soon as cumulative bytes exceed the limit", async () => {
  let cancelled = false;
  let reads = 0;
  const stream = new ReadableStream<Uint8Array>({ pull(controller) { reads++; controller.enqueue(new Uint8Array(1024 * 1024)); }, cancel() { cancelled = true; } }, { highWaterMark: 0 });
  await expect(rasterPreview(new Response(stream))).rejects.toThrow("exceeds 2 MiB");
  expect(cancelled).toBe(true);
  expect(reads).toBe(3);
});

it("accepts an exact-limit original through the output contract and rejects streamed overflow", async () => {
  const bytes = Buffer.alloc(10 * 1024 * 1024);
  bytes.set([137, 80, 78, 71, 13, 10, 26, 10]);
  const uri = await rasterPreview(new Response(bytes), 10 * 1024 * 1024);
  expect(jiraAttachmentPreview.output.parse({ ok: true, uri }).ok).toBe(true);
  await expect(rasterPreview(new Response(new Uint8Array(10 * 1024 * 1024 + 1)), 10 * 1024 * 1024)).rejects.toThrow("exceeds 10 MiB");
});
