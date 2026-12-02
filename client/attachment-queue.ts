// Bound automatic authenticated image reads across the detail view, not per attachment.
let active = 0;
const waiting: (() => void)[] = [];

export async function loadAttachment<Value>(signal: AbortSignal, read: () => Promise<Value>, priority = false): Promise<Value> {
  await new Promise<void>((resolve, reject) => {
    const start = () => {
      signal.removeEventListener("abort", cancel);
      active++;
      resolve();
    };
    const cancel = () => {
      const index = waiting.indexOf(start);
      if (index >= 0) waiting.splice(index, 1);
      reject(new Error("Attachment load cancelled"));
    };
    if (signal.aborted) { reject(new Error("Attachment load cancelled")); return; }
    if (active < 3) start();
    else { if (priority) waiting.unshift(start); else waiting.push(start); signal.addEventListener("abort", cancel, { once: true }); }
  });
  try {
    if (signal.aborted) throw new Error("Attachment load cancelled");
    return await read();
  } finally {
    active--;
    waiting.shift()?.();
  }
}
