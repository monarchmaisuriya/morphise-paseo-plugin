export interface ImageTransform { scale: number; x: number; y: number }
export function zoomImage(view: ImageTransform, factor: number, anchor: { x: number; y: number }): ImageTransform {
  if (![view.scale, view.x, view.y, factor, anchor.x, anchor.y].every(Number.isFinite) || factor <= 0 || view.scale <= 0) throw new Error("Expected finite image transform and positive zoom factor");
  const scale = Math.max(0.25, Math.min(8, view.scale * factor)), ratio = scale / view.scale;
  return { scale, x: anchor.x - (anchor.x - view.x) * ratio, y: anchor.y - (anchor.y - view.y) * ratio };
}
