import { Platform } from "react-native";

interface Event { button: number; buttons?: number; pointerId?: number; clientX: number; clientY: number; preventDefault(): void }
interface Target { addEventListener(type: string, callback: (event: Event) => void): void; removeEventListener(type: string, callback: (event: Event) => void): void; setPointerCapture?(id: number): void; releasePointerCapture?(id: number): void; hasPointerCapture?(id: number): boolean }
interface Box { style: { setProperty(key: string, value: string): void }; getBoundingClientRect(): { left: number; top: number; width: number; height: number } }
declare const window: Target & { innerWidth: number; innerHeight: number };

export function attachPreviewDrag(handle: unknown, preview: unknown): () => void {
  if (Platform.OS !== "web" || !handle || !preview) return () => {};
  const target = handle as Target, box = preview as Box;
  let drag: { id?: number; x: number; y: number; left: number; top: number } | null = null;
  const up = () => { const id = drag?.id; drag = null; if (id !== undefined && target.hasPointerCapture?.(id)) target.releasePointerCapture?.(id); };
  const down = (event: Event) => { if (event.button !== 0) return; const rect = box.getBoundingClientRect(); drag = { id: event.pointerId, x: event.clientX, y: event.clientY, left: rect.left, top: rect.top }; if (event.pointerId !== undefined) target.setPointerCapture?.(event.pointerId); event.preventDefault(); };
  const move = (event: Event) => { if (!drag || (drag.id !== undefined && event.pointerId !== drag.id)) return; if (event.buttons === 0) return up(); const rect = box.getBoundingClientRect(); box.style.setProperty("bottom", "auto"); box.style.setProperty("left", `${Math.max(8, Math.min(window.innerWidth - rect.width - 8, drag.left + event.clientX - drag.x))}px`); box.style.setProperty("top", `${Math.max(8, Math.min(window.innerHeight - 44, drag.top + event.clientY - drag.y))}px`); event.preventDefault(); };
  target.addEventListener("pointerdown", down); target.addEventListener("lostpointercapture", up); window.addEventListener("pointermove", move); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", up); window.addEventListener("blur", up);
  return () => { up(); target.removeEventListener("pointerdown", down); target.removeEventListener("lostpointercapture", up); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", up); window.removeEventListener("blur", up); };
}
