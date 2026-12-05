import { beforeEach, describe, expect, it, vi } from "vitest";
import { polishPrefs } from "../shared/polish/prefs";

const external = vi.hoisted(() => vi.fn(async () => {}));
vi.mock("@getpaseo/plugin/client", () => ({ openExternalUrl: external }));

const { openLink, setLinkOpener } = await import("./open-link");
const { setPrefs } = await import("./polish/prefs");

describe("opening links", () => {
  const browser = vi.fn();
  beforeEach(() => {
    external.mockClear();
    browser.mockClear();
    setPrefs(polishPrefs(undefined));
    setLinkOpener(browser, () => "on-screen");
  });

  it("opens web links in the workspace browser by default, in the link's own workspace or else the one on screen", async () => {
    await openLink("https://github.com/o/r/pull/1", { workspaceId: "w1", title: "PR" });
    await openLink("http://localhost:3000/");
    expect(browser.mock.calls).toEqual([["w1", "https://github.com/o/r/pull/1", "PR"], ["on-screen", "http://localhost:3000/", ""]]);
    expect(external).not.toHaveBeenCalled();
  });

  it("uses the system browser when chosen, for addresses that are not web pages, and with no workspace or no workspace browser", async () => {
    setPrefs(polishPrefs({ polish: { linkTarget: "system" } }));
    await openLink("https://example.com/a", { workspaceId: "w1" });
    setPrefs(polishPrefs(undefined));
    await openLink("mailto:a@b.c", { workspaceId: "w1" });
    setLinkOpener(browser, () => null);
    await openLink("https://example.com/b");
    setLinkOpener(undefined, () => "w1");
    await openLink("https://example.com/c");
    expect(browser).not.toHaveBeenCalled();
    expect(external.mock.calls.map((call) => (call as unknown[])[0])).toEqual(["https://example.com/a", "mailto:a@b.c", "https://example.com/b", "https://example.com/c"]);
  });

  it("defaults to the workspace browser", () => {
    expect(polishPrefs(undefined).linkTarget).toBe("paseo");
  });
});
