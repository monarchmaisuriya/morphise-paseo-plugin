import { expect, it } from "vitest";
import { agentTreeNotificationSettings } from "./agent-tree-notifications";
import { polishPrefs } from "./polish/prefs";
import { profileSettings } from "./document";
import { quickChatSettings } from "./quick-chat";
import { viewStateSettings } from "./view-state";
import { browserCheckSettings } from "./workspace-browser";

// A fresh install or a reset starts as the owner's current setup: these kept switches default to the owner's values.
it("defaults the kept switches to the owner's current setup", () => {
  const document = profileSettings.schema.parse({});
  const profile = document.layouts[0]!.profile;
  expect(profile.sidebar.view.enabled).toBe(true);
  expect(polishPrefs(profile.chat).recap).toBe("on");
  expect(viewStateSettings.schema.parse({}).muteInactive).toBe(true);
  expect(quickChatSettings.schema.parse({}).enabled).toBe(true);
  expect(agentTreeNotificationSettings.schema.parse({}).enabled).toBe(true);
  expect(browserCheckSettings.schema.parse({}).askAgentsToCheck).toBe(true);
});
