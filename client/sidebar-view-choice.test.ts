import { describe, expect, it, vi } from "vitest";
import { showMorphiseSidebar, SIDEBAR_VIEW_ID, sidebarToggleItem, sidebarViewOf } from "./sidebar-view-choice";

const controller = () => ({ isActive: vi.fn(() => false), select: vi.fn(async () => {}), selectDefault: vi.fn(async () => {}), toggle: vi.fn(async () => {}), subscribe: vi.fn(() => () => {}) });

describe("choosing the sidebar view", () => {
  it("uses Paseo's control when the host has one, and nothing on older hosts", () => {
    const control = controller();
    expect(sidebarViewOf({ sidebarView: control })).toBe(control);
    expect(sidebarViewOf({})).toBeNull();
    expect(sidebarViewOf({ sidebarView: { isActive: () => false } })).toBeNull();
  });

  it("selects Morphise's view when turned on and Paseo's own when turned off", async () => {
    const control = controller();
    await showMorphiseSidebar(control, true);
    expect(control.select).toHaveBeenCalledWith(SIDEBAR_VIEW_ID);
    await showMorphiseSidebar(control, false);
    expect(control.selectDefault).toHaveBeenCalledTimes(1);
  });

  it("offers a Command Center item that toggles Morphise's sidebar view", async () => {
    const control = controller();
    const item = sidebarToggleItem(control);
    expect(item.title).toBe("Toggle Morphise sidebar");
    await item.onSelect();
    expect(control.toggle).toHaveBeenCalledWith(SIDEBAR_VIEW_ID);
  });
});
