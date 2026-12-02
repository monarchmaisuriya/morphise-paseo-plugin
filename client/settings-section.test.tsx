import { createElement, Fragment } from "react";
import { expect, it, vi } from "vitest";
vi.mock("@getpaseo/plugin/client/ui", () => ({ SettingsSection: "section" }));
vi.mock("react-native", () => ({ Pressable: "button", Text: "text", View: "view" }));
import { sectionChoices } from "./settings-section";

it("describes explicit choices without executing components or reflecting text fields", () => {
  const Field = (_props: Record<string, unknown>) => { throw new Error("Inspection must not execute a component"); };
  expect(sectionChoices(createElement(Fragment, null,
    createElement(Field, { label: "Layout", value: "board", options: [{ value: "board", label: "Board" }] }),
    createElement(Field, { label: "Enabled", value: false }),
    createElement(Field, { label: "API token", initialValue: "synthetic-secret", secureTextEntry: true }),
    createElement(Field, { label: "Extra CSS", value: "body {display:none}" }),
  ))).toEqual([{ label: "Layout", value: "Board" }, { label: "Enabled", value: "Off" }]);
});
