import { expect, it } from "vitest";
import { projectIconSource } from "./project-icons";

it("shows a custom icon before the folder image or initial", () => {
  expect(projectIconSource({ custom: true, folderIcons: true, sameHost: true })).toBe("custom");
});

it("looks up the folder image for a same-host project when folder icons are on", () => {
  expect(projectIconSource({ custom: false, folderIcons: true, sameHost: true })).toBe("folder");
});

it("shows the initial without a folder lookup when folder icons are off", () => {
  expect(projectIconSource({ custom: false, folderIcons: false, sameHost: true })).toBe("letter");
});

it("shows the initial instead of a custom icon when folder icons are off", () => {
  expect(projectIconSource({ custom: true, folderIcons: false, sameHost: true })).toBe("letter");
});

it("shows the initial for a project on another host", () => {
  expect(projectIconSource({ custom: false, folderIcons: true, sameHost: false })).toBe("letter");
});
