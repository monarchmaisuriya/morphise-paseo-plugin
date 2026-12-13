import { describe, expect, it } from "vitest";
import { profileSchema } from "./profile";

function issues(input: unknown): string[] {
  const result = profileSchema.safeParse(input);
  if (result.success) return [];
  return result.error.issues.map((issue) => `${issue.path.join(".")}: ${issue.message}`);
}

describe("profileSchema", () => {
  it("parses an empty document to the default profile: the Morphise sidebar view on, nothing else changed", () => {
    expect(profileSchema.parse({})).toEqual({
      sidebar: {
        headerRows: [],
        footerRows: [],
        view: {
          enabled: true,
          list: "workspaces",
          groupBy: "project",
          orderBy: "activity",
          thenBy: "activity",
          statusOrder: ["needs_input", "failed", "running", "waiting", "attention", "done"],
        },
      },
      header: { buttons: [] },
      composer: { pills: [], controls: [] },
      slashCommands: [],
      commandCenter: [],
      newWorkspace: { presets: [] },
      reminders: { sound: true, desktopNotification: true },
    });
  });

  it("refuses a status order that leaves out or repeats a status", () => {
    const message = "sidebar.view.statusOrder: Expected each status exactly once";
    expect(issues({ sidebar: { view: { statusOrder: ["running", "done"] } } })).toEqual([message]);
    expect(issues({ sidebar: { view: { statusOrder: ["running", "running", "failed", "attention", "done", "waiting"] } } })).toEqual([message]);
    expect(issues({ sidebar: { view: { statusOrder: ["running", "needs_input", "failed", "waiting", "attention", "done"] } } })).toEqual([]);
  });

  it("places Waiting after Running in a status order saved before Waiting existed", () => {
    const view = profileSchema.parse({ sidebar: { view: { statusOrder: ["done", "running", "needs_input", "failed", "attention"] } } }).sidebar.view;
    expect(view.statusOrder).toEqual(["done", "running", "waiting", "needs_input", "failed", "attention"]);
  });

  it("groups the sidebar view by the user's own project groups, and still refuses an unknown grouping", () => {
    expect(profileSchema.parse({ sidebar: { view: { groupBy: "custom" } } }).sidebar.view.groupBy).toBe("custom");
    expect(issues({ sidebar: { view: { groupBy: "colour" } } })).toHaveLength(1);
  });

  it("accepts a profile that fills every section", () => {
    const profile = {
      sidebar: {
        headerRows: [{ id: "docs", label: "Docs", icon: "Book", action: { kind: "open-url", url: "https://paseo.sh/docs" } }],
        footerRows: [{ id: "edit", label: "Edit layout", icon: "Settings", action: { kind: "open-editor" } }],
        view: { enabled: true, list: "chats", groupBy: "label", orderBy: "name", thenBy: "name", autoArchive: { days: 7 }, stepsCard: false },
      },
      header: {
        buttons: [
          {
            id: "tools",
            title: "Tools",
            icon: "Wrench",
            menu: [{ id: "plan", title: "Plan mode", action: { kind: "set-mode", mode: "plan" } }],
          },
        ],
      },
      composer: {
        pills: [{ id: "review", title: "Review", icon: "Scan", action: { kind: "insert-text", text: "Review this." } }],
        controls: [
          { kind: "toggle", id: "flag", title: "Needs review", icon: "Flag", metadataKey: "review.needed" },
          { kind: "select", id: "model", title: "Model", icon: "Cpu", target: "model", options: [{ label: "Fast", value: "haiku" }] },
          { kind: "action", id: "clear", title: "Clear", icon: "Eraser", action: { kind: "set-prompt", text: "" } },
        ],
      },
      slashCommands: [{ name: "lgtm", description: "Insert LGTM", argumentHint: "", action: { kind: "insert-text", text: "LGTM" } }],
      commandCenter: [{ id: "thinking", title: "Think hard", icon: "Brain", action: { kind: "set-thinking", thinking: "high" } }],
      newWorkspace: { presets: [{ id: "spike", label: "Spike", isolation: "worktree", metadata: { kind: "spike" } }] },
      chat: { enabled: false, recap: false, polish: { restyle: true, html: false } },
      reminders: { sound: false, desktopNotification: false },
    };
    expect(issues(profile)).toEqual([]);
  });

  it("refuses a URL action that is not http or https", () => {
    expect(
      issues({
        sidebar: { headerRows: [{ id: "x", label: "X", icon: "Link", action: { kind: "open-url", url: "javascript:alert(1)" } }] },
      }),
    ).toEqual(["sidebar.headerRows.0.action.url: Expected an http or https URL"]);
  });

  it("refuses two items with the same id in one list and names the id", () => {
    const row = { id: "docs", label: "Docs", icon: "Book", action: { kind: "open-editor" } };
    expect(issues({ sidebar: { footerRows: [row, row] } })).toEqual([
      'sidebar.footerRows.1.id: Duplicate id "docs"; ids must be unique in this list',
    ]);
  });

  it("refuses two slash commands with the same name", () => {
    const command = { name: "lgtm", description: "d", argumentHint: "", action: { kind: "open-editor" } };
    expect(issues({ slashCommands: [command, command] })).toEqual([
      'slashCommands.1.name: Duplicate name "lgtm"; names must be unique in this list',
    ]);
  });

  it("refuses a button with both an action and a menu", () => {
    const button = {
      id: "b",
      title: "B",
      icon: "Box",
      action: { kind: "open-editor" },
      menu: [{ id: "m", title: "M", action: { kind: "open-editor" } }],
    };
    expect(issues({ header: { buttons: [button] } }).length).toBeGreaterThan(0);
  });

  it("reserves Command Center ids that start with morphise- for Morphise's own commands", () => {
    expect(issues({ commandCenter: [{ id: "morphise-remind-15", title: "T", icon: "Box", action: { kind: "open-editor" } }] })).toEqual([
      'commandCenter.0.id: Ids starting with "morphise-" are reserved for Morphise\'s own items',
    ]);
  });

  it("reserves the pill ids and the slash command that reminders use", () => {
    const pill = { id: "morphise-remind", title: "R", icon: "Box", action: { kind: "open-editor" } };
    expect(issues({ composer: { pills: [pill] } })).toHaveLength(1);
    expect(issues({ slashCommands: [{ name: "remind", description: "d", argumentHint: "", action: { kind: "open-editor" } }] })).toEqual([
      'slashCommands.0.name: "/remind" is one of Morphise\'s own commands',
    ]);
  });

  it("reserves every slash command Morphise registers itself", () => {
    for (const name of ["remind", "task", "bookmark", "run"]) {
      expect(issues({ slashCommands: [{ name, description: "d", argumentHint: "", action: { kind: "open-editor" } }] })).toEqual([
        `slashCommands.0.name: "/${name}" is one of Morphise's own commands`,
      ]);
    }
    expect(issues({ slashCommands: [{ name: "task-custom", description: "d", argumentHint: "", action: { kind: "open-editor" } }] })).toEqual([]);
  });

  it("refuses an id that Paseo would reject", () => {
    expect(issues({ commandCenter: [{ id: "Bad Id", title: "T", icon: "Box", action: { kind: "open-editor" } }] })).toEqual([
      "commandCenter.0.id: Expected lowercase letters, digits and hyphens, starting with a letter",
    ]);
  });
});
