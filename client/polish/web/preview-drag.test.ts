import { expect, it, vi } from "vitest";
import { attachPreviewDrag } from "./preview-drag";
vi.mock("react-native", () => ({ Platform: { OS: "web" } }));

it("moves a preview within viewport bounds and releases its pointer listeners", () => {
  type Event = { button: number; buttons?: number; pointerId?: number; clientX: number; clientY: number; preventDefault(): void };
  const listeners = new Map<string, (event: Event) => void>(), handleListeners = new Map<string, (event: Event) => void>(), styles: Record<string, string> = {};
  vi.stubGlobal("window", { innerWidth: 1000, innerHeight: 800, addEventListener: (type: string, callback: (event: Event) => void) => listeners.set(type, callback), removeEventListener: (type: string) => listeners.delete(type) });
  try {
    const cleanup = attachPreviewDrag({ addEventListener: (type: string, callback: (event: Event) => void) => handleListeners.set(type, callback), removeEventListener: (type: string) => handleListeners.delete(type) }, { style: { setProperty: (key: string, value: string) => { styles[key] = value; } }, getBoundingClientRect: () => ({ left: 100, top: 100, width: 400, height: 300 }) });
    handleListeners.get("pointerdown")!({ button: 0, clientX: 120, clientY: 110, preventDefault() {} });
    listeners.get("pointermove")!({ button: 0, clientX: 150, clientY: 160, preventDefault() {} });
    expect(styles).toEqual({ left: "130px", top: "150px", bottom: "auto" });
    listeners.get("pointermove")!({ button: 0, buttons: 0, clientX: 900, clientY: 700, preventDefault() {} });
    listeners.get("pointermove")!({ button: 0, buttons: 1, clientX: 950, clientY: 750, preventDefault() {} });
    expect(styles).toEqual({ left: "130px", top: "150px", bottom: "auto" });
    cleanup();
    expect(listeners.size).toBe(0);
    expect(handleListeners.size).toBe(0);
  } finally { vi.unstubAllGlobals(); }
});
