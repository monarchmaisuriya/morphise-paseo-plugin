import { Platform } from "react-native";
import { zoomImage, type ImageTransform } from "../media/image-gesture";

interface Point { x: number; y: number }
interface Input { pointerId: number; button: number; clientX: number; clientY: number; deltaY: number; target: { closest?(selector: string): unknown }; preventDefault(): void; stopPropagation(): void }
interface Surface {
  style: { touchAction: string };
  getBoundingClientRect(): { left: number; top: number; width: number; height: number };
  addEventListener(type: string, listener: (event: Input) => void, options?: object | boolean): void;
  removeEventListener(type: string, listener: (event: Input) => void, capture?: boolean): void;
}
declare const window: Pick<Surface, "addEventListener" | "removeEventListener">;

export function attachImageGestures(target: unknown, read: () => ImageTransform, update: (view: ImageTransform) => void): () => void {
  if (Platform.OS !== "web" || !target) return () => {};
  const surface = target as Surface, points = new Map<number, Point>();
  const before = surface.style.touchAction;
  surface.style.touchAction = "none";
  let dragged = false;
  const local = (event: Input) => { const rect = surface.getBoundingClientRect(); return { x: event.clientX - rect.left - rect.width / 2, y: event.clientY - rect.top - rect.height / 2 }; };
  const wheel = (event: Input) => { event.preventDefault(); update(zoomImage(read(), Math.exp(-Math.max(-1000, Math.min(1000, event.deltaY)) * 0.002), local(event))); };
  const down = (event: Input) => { if (event.button !== 0 || points.size >= 2) return; if (!points.size) dragged = false; points.set(event.pointerId, local(event)); };
  const move = (event: Input) => {
    const previous = points.get(event.pointerId);
    if (!previous) return;
    const next = local(event), earlier = [...points.values()];
    if (Math.hypot(next.x - previous.x, next.y - previous.y) < 2) return;
    points.set(event.pointerId, next); dragged = true; event.preventDefault();
    if (points.size === 1) { const view = read(); update({ ...view, x: view.x + next.x - previous.x, y: view.y + next.y - previous.y }); return; }
    const current = [...points.values()], midpoint = (pair: Point[]) => ({ x: (pair[0]!.x + pair[1]!.x) / 2, y: (pair[0]!.y + pair[1]!.y) / 2 });
    const oldCenter = midpoint(earlier), center = midpoint(current), distance = (pair: Point[]) => Math.hypot(pair[0]!.x - pair[1]!.x, pair[0]!.y - pair[1]!.y);
    const oldDistance = distance(earlier);
    if (oldDistance < 1) return;
    const view = zoomImage(read(), distance(current) / oldDistance, oldCenter);
    update({ ...view, x: view.x + center.x - oldCenter.x, y: view.y + center.y - oldCenter.y });
  };
  const up = (event: Input) => { points.delete(event.pointerId); };
  const cancel = () => { points.clear(); dragged = false; };
  const click = (event: Input) => { if (dragged) { dragged = false; event.preventDefault(); event.stopPropagation(); } };
  surface.addEventListener("wheel", wheel, { passive: false }); surface.addEventListener("pointerdown", down); surface.addEventListener("click", click, true);
  window.addEventListener("pointermove", move, { passive: false }); window.addEventListener("pointerup", up); window.addEventListener("pointercancel", cancel); window.addEventListener("blur", cancel);
  return () => { cancel(); surface.style.touchAction = before; surface.removeEventListener("wheel", wheel); surface.removeEventListener("pointerdown", down); surface.removeEventListener("click", click, true); window.removeEventListener("pointermove", move); window.removeEventListener("pointerup", up); window.removeEventListener("pointercancel", cancel); window.removeEventListener("blur", cancel); };
}
