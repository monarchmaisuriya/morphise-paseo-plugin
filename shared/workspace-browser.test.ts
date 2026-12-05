import { describe, expect, it } from "vitest";
import { browserUrl, RECENT_PAGES_LIMIT, rememberPage, recentPagesSettings } from "./workspace-browser";

describe("workspace browser URLs", () => {
  it("accepts http and https, and gives a bare host or host:port http://", () => {
    expect(browserUrl("https://example.com/a?b=1")).toBe("https://example.com/a?b=1");
    expect(browserUrl("localhost:3000")).toBe("http://localhost:3000/");
    expect(browserUrl("localhost:5173/app")).toBe("http://localhost:5173/app");
    expect(browserUrl("  example.com  ")).toBe("http://example.com/");
    expect(browserUrl("127.0.0.1:8080")).toBe("http://127.0.0.1:8080/");
  });

  it("refuses schemes Paseo's browser will not open, and empty or broken input", () => {
    expect(browserUrl("file:///etc/hosts")).toBeNull();
    expect(browserUrl("javascript:alert(1)")).toBeNull();
    expect(browserUrl("mailto:a@b.c")).toBeNull();
    expect(browserUrl("")).toBeNull();
    expect(browserUrl("http://")).toBeNull();
  });
});

describe("recent pages", () => {
  const page = (url: string, openedAt: number) => ({ url, title: url, openedAt, workspaceId: "w" });

  it("keeps the newest first, one entry per URL, and drops the oldest past the limit", () => {
    const pages = rememberPage([page("a", 1), page("b", 2)], page("a", 3));
    expect(pages.map((item) => [item.url, item.openedAt])).toEqual([["a", 3], ["b", 2]]);
    let many = [] as ReturnType<typeof rememberPage>;
    for (let index = 0; index < RECENT_PAGES_LIMIT + 5; index++) many = rememberPage(many, page(`u${index}`, index));
    expect(many).toHaveLength(RECENT_PAGES_LIMIT);
    expect(many[0]!.url).toBe(`u${RECENT_PAGES_LIMIT + 4}`);
  });

  it("is kept per device", () => {
    expect(recentPagesSettings.scope).toBe("device");
  });
});
