import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { activeProfile, documentSchema, EMPTY_DOCUMENT, migrateDocument, REMOVED_PROFILE_OPTIONS } from "./document";
import { EMPTY_PROFILE, profileSchema } from "./profile";

function issues(input: unknown): string[] {
  const result = documentSchema.safeParse(input);
  if (result.success) return [];
  return result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`);
}

// A profile as Morphise 0.1.0 saved it: every 0.1 key present, nothing newer.
const savedByVersionOne = {
  theme: null,
  sidebar: {
    headerRows: [],
    footerRows: [{ id: "edit-layout", label: "Edit layout", icon: "Palette", action: { kind: "open-editor" } }],
    view: { enabled: true, groupBy: "status", orderBy: "name", density: "comfortable", showAgents: true },
  },
  header: { buttons: [] },
  composer: { pills: [], controls: [] },
  slashCommands: [],
  commandCenter: [],
  newWorkspace: { presets: [] },
  timeline: { hide: ["reasoning"] },
  style: { enabled: false, hideTestIds: [], css: "" },
};

describe("documentSchema", () => {
  it("parses an empty document to one default layout that changes nothing", () => {
    expect(EMPTY_DOCUMENT).toEqual({
      activeLayout: "default",
      layouts: [{ id: "default", name: "Default", profile: EMPTY_PROFILE }],
      prompts: [],
    });
  });

  it("refuses an active layout that names no layout", () => {
    expect(issues({ activeLayout: "focus" })).toEqual(['activeLayout: No layout has the id "focus"']);
  });

  it("refuses two layouts with the same id", () => {
    const layout = { id: "focus", name: "Focus" };
    expect(issues({ activeLayout: "focus", layouts: [layout, layout] })).toEqual([
      'layouts.1.id: Duplicate id "focus"; ids must be unique in this list',
    ]);
  });

  it("refuses a document with no layouts", () => {
    expect(issues({ layouts: [] }).length).toBeGreaterThan(0);
  });

  it("refuses more than ten layouts", () => {
    const layouts = Array.from({ length: 11 }, (_, index) => ({ id: `l${index}`, name: `L${index}` }));
    expect(issues({ activeLayout: "l0", layouts }).length).toBeGreaterThan(0);
  });

  it("gives a prompt a default star and refuses an empty prompt text", () => {
    const parsed = documentSchema.parse({ prompts: [{ id: "review", title: "Review", text: "Review this." }] });
    expect(parsed.prompts).toEqual([{ id: "review", title: "Review", text: "Review this.", starred: false }]);
    expect(issues({ prompts: [{ id: "x", title: "X", text: "" }] })).toEqual([
      "prompts.0.text: Write the prompt text",
    ]);
  });
});

describe("activeProfile", () => {
  it("returns the profile of the active layout, so switching layouts changes what applies", () => {
    const focus = profileSchema.parse({ sidebar: { view: { groupBy: "status" } } });
    const document = documentSchema.parse({
      activeLayout: "focus",
      layouts: [
        { id: "default", name: "Default" },
        { id: "focus", name: "Focus", profile: focus },
      ],
    });
    expect(activeProfile(document)).toEqual(focus);
    expect(activeProfile({ ...document, activeLayout: "default" })).toEqual(EMPTY_PROFILE);
  });
});

describe("migrateDocument", () => {
  it("wraps a version 1 profile as the active layout Default and keeps every setting the schema still has", () => {
    const migrated = documentSchema.parse(migrateDocument(savedByVersionOne, 1));
    expect(migrated.activeLayout).toBe("default");
    expect(migrated.prompts).toEqual([]);
    const [layout] = migrated.layouts;
    expect(layout.name).toBe("Default");
    expect(layout.profile.sidebar.footerRows).toEqual(savedByVersionOne.sidebar.footerRows);
    expect(layout.profile.sidebar.view).toMatchObject({ enabled: true, groupBy: "status", orderBy: "name" });
  });

  it("migrates a version 1 profile that left out optional sections", () => {
    expect(documentSchema.parse(migrateDocument({}, 1)).layouts[0].profile).toEqual(EMPTY_PROFILE);
  });

  it("renames 0.1 items that use names 0.2 reserves, so the upgrade keeps them instead of failing", () => {
    const action = { kind: "open-editor" };
    const old = {
      ...savedByVersionOne,
      slashCommands: [
        { name: "remind", description: "Mine", argumentHint: "", action },
        { name: "remind-custom", description: "Taken", argumentHint: "", action },
      ],
      commandCenter: [{ id: "morphise-layout-x", title: "Mine", icon: "Box", action }],
      header: { buttons: [{ id: "morphise-tools", title: "Tools", icon: "Box", action }] },
      composer: { pills: [{ id: "morphise-remind", title: "Pill", icon: "Box", action }], controls: [{ kind: "action", id: "morphise-prompts", title: "C", icon: "Box", action }] },
    };
    const result = documentSchema.safeParse(migrateDocument(old, 1));
    expect(result.success).toBe(true);
    const profile = result.success ? result.data.layouts[0].profile : null;
    expect(profile?.slashCommands.map((command) => command.name)).toEqual(["remind-custom-2", "remind-custom"]);
    expect(profile?.commandCenter[0].id).toBe("custom-morphise-layout-x");
    expect(profile?.header.buttons[0].id).toBe("custom-morphise-tools");
    expect(profile?.composer.pills[0].id).toBe("custom-morphise-remind");
    expect(profile?.composer.controls[0].id).toBe("custom-morphise-prompts");
  });

  it("renames version 2 slash commands that use names version 3 reserves, in every layout", () => {
    const action = { kind: "open-editor" };
    const command = (name: string) => ({ name, description: "Mine", argumentHint: "", action });
    const savedByVersionTwo = {
      activeLayout: "default",
      layouts: [
        { id: "default", name: "Default", profile: { slashCommands: [command("task"), command("lgtm")] } },
        { id: "review", name: "Review", profile: { slashCommands: [command("bookmark"), command("run"), command("run-custom")] } },
      ],
      prompts: [{ id: "p", title: "P", text: "Text", starred: false }],
    };
    const result = documentSchema.safeParse(migrateDocument(savedByVersionTwo, 2));
    expect(result.success).toBe(true);
    const document = result.success ? result.data : null;
    expect(document?.layouts[0].profile.slashCommands.map((item) => item.name)).toEqual(["task-custom", "lgtm"]);
    expect(document?.layouts[1].profile.slashCommands.map((item) => item.name)).toEqual(["bookmark-custom", "run-custom-2", "run-custom"]);
    expect(document?.prompts).toEqual(savedByVersionTwo.prompts);
    expect(document?.activeLayout).toBe("default");
  });

  it("renames the newly reserved slash commands when upgrading from version 1 too", () => {
    const action = { kind: "open-editor" };
    const result = documentSchema.safeParse(migrateDocument({ ...savedByVersionOne, slashCommands: [{ name: "task", description: "Mine", argumentHint: "", action }] }, 1));
    expect(result.success ? result.data.layouts[0].profile.slashCommands.map((item) => item.name) : null).toEqual(["task-custom"]);
  });

  it("reads a version 3 or 4 document as version 5, keeping every setting the schema still has", () => {
    for (const version of [3, 4]) {
      const saved = { activeLayout: "default", layouts: [{ id: "default", name: "Default", profile: { sidebar: { view: { enabled: true, groupBy: "custom", density: "spacious", steps: { show: "always", position: "top" } } }, chat: { recap: true, timestamps: true, polish: { restyle: true, loader: "dotring" } } } }], prompts: [] };
      const migrated = documentSchema.parse(migrateDocument(saved, version));
      expect(migrated.layouts[0]!.profile.sidebar.view).toMatchObject({ enabled: true, groupBy: "custom", steps: { position: "top" } });
      // A section left empty by the removal is dropped too.
      expect(documentSchema.parse(migrateDocument({ ...saved, layouts: [{ id: "default", name: "Default", profile: { sidebar: { view: { steps: { startFolded: true } } } } }] }, version)).layouts[0]!.profile.sidebar.view.steps).toBeUndefined();
      expect(migrated.layouts[0]!.profile.chat).toEqual({ recap: true, polish: { restyle: true } });
    }
  });

  it("reads the owner's saved profile, which holds removed options, as a valid document", () => {
    const saved = JSON.parse(readFileSync(join(__dirname, "fixtures/current-setup.json"), "utf8")).host.profile;
    expect(issues(saved)).toEqual([]);
    expect(issues(migrateDocument(saved, 4))).toEqual([]);
  });

  it("drops, from every layout's profile, each option Settings no longer offers", () => {
    const profile: Record<string, unknown> = {};
    for (const path of REMOVED_PROFILE_OPTIONS) {
      const keys = path.split(".");
      let node = profile;
      for (const key of keys.slice(0, -1)) node = (node[key] ??= {}) as Record<string, unknown>;
      node[keys.at(-1)!] = "saved before the option was removed";
    }
    for (const version of [3, 4]) {
      const migrated = migrateDocument({ activeLayout: "default", layouts: [{ id: "default", name: "Default", profile }], prompts: [] }, version) as { layouts: { profile: Record<string, unknown> }[] };
      for (const path of REMOVED_PROFILE_OPTIONS) {
        const value = path.split(".").reduce<unknown>((node, key) => (node as Record<string, unknown> | undefined)?.[key], migrated.layouts[0]!.profile);
        expect(value, `${path} from version ${version}`).toBeUndefined();
      }
    }
  });

  it("refuses a version it does not know, so the setting shows as invalid instead of guessing", () => {
    expect(() => migrateDocument({}, 7)).toThrow("Morphise cannot upgrade a profile saved as settings version 7");
  });
});
