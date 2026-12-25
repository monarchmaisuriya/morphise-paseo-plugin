import { describe, expect, it } from "vitest";
import { sidebarLook, viewStateSettings } from "./view-state";

const defaults = viewStateSettings.schema.parse({});

describe("sidebarLook", () => {
  it("draws one fixed look: 44px rows, 14px text, bold group names, folder icons and avatars, no branch lines", () => {
    expect(sidebarLook(defaults, false)).toEqual({ height: 44, childHeight: 36, textSize: 14, groupGap: 14, rowPad: 8, boldGroups: true, projectIcons: true, githubAvatars: true, muteInactive: true, mutedRowOpacity: 0.75, mutedMonochrome: true, branchLines: false, branchRadius: 0, branchMark: "dot" });
    expect(sidebarLook(defaults, true)).toMatchObject({ height: 44, childHeight: 40 });
  });

  it("mutes inactive rows unless this device turns it off", () => {
    expect(defaults.muteInactive).toBe(true);
    expect(sidebarLook(viewStateSettings.schema.parse({ muteInactive: false }), false).muteInactive).toBe(false);
  });

  it("draws muted rows monochrome unless this device keeps their colour", () => {
    expect(defaults.mutedMonochrome).toBe(true);
    expect(sidebarLook(viewStateSettings.schema.parse({ mutedMonochrome: false }), false).mutedMonochrome).toBe(false);
  });

  it("reads a device record that still holds the earlier look options, ignoring them", () => {
    const saved = viewStateSettings.schema.parse({ textSize: 11, groupSpacing: "xlarge", branchLines: true, mutedRowOpacity: 50, recentActivityHours: 24 });
    expect(sidebarLook(saved, false)).toEqual(sidebarLook(defaults, false));
    expect(saved).not.toHaveProperty("textSize");
  });
});
