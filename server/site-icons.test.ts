import { mkdtempSync, rmSync, writeFileSync, utimesSync, existsSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { createSiteIcons, iconLinksIn, siteHost } from "./site-icons";

const made: string[] = [];
afterEach(() => { for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true }); });
const temp = () => { const dir = mkdtempSync(join(tmpdir(), "morphise-site-icons-")); made.push(dir); return dir; };

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const ICO = Buffer.from([0, 0, 1, 0, 1, 0, 16, 16]);
const response = (body: Buffer | string, init: { status?: number; type?: string; url?: string } = {}) => {
  const r = new Response(typeof body === "string" ? body : new Uint8Array(body), { status: init.status ?? 200, headers: { "content-type": init.type ?? "image/png" } });
  Object.defineProperty(r, "url", { value: init.url ?? "" });
  return r;
};

describe("site hosts", () => {
  it("accepts public web hosts and refuses local, private and malformed ones", () => {
    expect(siteHost("www.example.com")).toBe("www.example.com");
    expect(siteHost("Docs.Example.COM")).toBe("docs.example.com");
    for (const bad of ["localhost", "127.0.0.1", "10.1.2.3", "192.168.0.4", "172.16.0.9", "169.254.1.1", "::1", "my-box.local", "intranet", "a b.com", "", "x".repeat(300) + ".com"]) expect(siteHost(bad), bad).toBeNull();
  });

  it("finds icon links in a page, absolute or relative, nearest 32px first", () => {
    const html = `<head><link rel="shortcut icon" href="/favicon.ico"><link rel="icon" type="image/png" sizes="32x32" href="icons/32.png"><link rel="apple-touch-icon" href="https://cdn.example.com/touch.png"><link rel="stylesheet" href="a.css"></head>`;
    expect(iconLinksIn(html, "https://example.com/docs/page")).toEqual(["https://example.com/docs/icons/32.png", "https://example.com/favicon.ico", "https://cdn.example.com/touch.png"]);
  });
});

describe("site icons", () => {
  it("fetches the icon the page names, keeps it on disk, and serves later reads from the cache", async () => {
    const dir = temp();
    const fetch = vi.fn(async (url: string) => url === "https://example.com/" ? response(`<link rel="icon" href="/brand.png">`, { type: "text/html", url }) : url === "https://example.com/brand.png" ? response(PNG) : response("", { status: 404 }));
    const icons = createSiteIcons({ cacheDir: dir, fetch: fetch as never, now: () => 1000 });
    expect(await icons.read("example.com")).toEqual({ bytes: PNG, type: "image/png" });
    expect(await icons.read("example.com")).toEqual({ bytes: PNG, type: "image/png" });
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("falls back to /favicon.ico when the page names none, and recognises ICO and SVG", async () => {
    const dir = temp();
    const fetch = vi.fn(async (url: string) => url.endsWith("/favicon.ico") ? response(ICO, { type: "image/x-icon" }) : response("<html></html>", { type: "text/html", url }));
    expect(await createSiteIcons({ cacheDir: dir, fetch: fetch as never, now: () => 0 }).read("plain.org")).toEqual({ bytes: ICO, type: "image/x-icon" });
    const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>');
    const fetch2 = vi.fn(async (url: string) => url.endsWith("/logo.svg") ? response(svg, { type: "image/svg+xml" }) : response(`<link rel="icon" href="/logo.svg">`, { type: "text/html", url }));
    expect((await createSiteIcons({ cacheDir: temp(), fetch: fetch2 as never, now: () => 0 }).read("vector.dev"))?.type).toBe("image/svg+xml");
  });

  it("refuses non-images, oversize bodies and SVG with scripts, remembering the failure for an hour", async () => {
    const dir = temp();
    let now = 0;
    const fetch = vi.fn(async (url: string) => url.endsWith("/favicon.ico") ? response("<html>not an icon</html>", { type: "text/html" }) : response(`<link rel="icon" href="/bad.svg">`, { type: "text/html", url }));
    const icons = createSiteIcons({ cacheDir: dir, fetch: fetch as never, now: () => now });
    expect(await icons.read("broken.net")).toBeNull();
    const calls = fetch.mock.calls.length;
    expect(await icons.read("broken.net")).toBeNull();
    expect(fetch.mock.calls.length).toBe(calls);
    now = 3_600_001;
    await icons.read("broken.net");
    expect(fetch.mock.calls.length).toBeGreaterThan(calls);
    const scripted = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
    const fetch2 = vi.fn(async (url: string) => url.endsWith(".svg") ? response(scripted, { type: "image/svg+xml" }) : response(`<link rel="icon" href="/x.svg">`, { type: "text/html", url }));
    expect(await createSiteIcons({ cacheDir: temp(), fetch: fetch2 as never, now: () => 0 }).read("evil.com")).toBeNull();
    const big = Buffer.concat([PNG, Buffer.alloc(300 * 1024)]);
    const fetch3 = vi.fn(async (url: string) => url.endsWith("/favicon.ico") ? response(big) : response("<html></html>", { type: "text/html", url }));
    expect(await createSiteIcons({ cacheDir: temp(), fetch: fetch3 as never, now: () => 0 }).read("huge.com")).toBeNull();
  });

  it("never contacts a local or private host, and refetches after a week", async () => {
    const fetch = vi.fn();
    const icons = createSiteIcons({ cacheDir: temp(), fetch: fetch as never, now: () => 0 });
    expect(await icons.read("localhost")).toBeNull();
    expect(await icons.read("192.168.1.10")).toBeNull();
    expect(fetch).not.toHaveBeenCalled();
    const dir = temp();
    writeFileSync(join(dir, "old.com.png"), PNG);
    utimesSync(join(dir, "old.com.png"), 0, 0);
    const fresh = vi.fn(async (url: string) => url.endsWith("/favicon.ico") ? response(PNG) : response("", { type: "text/html", url }));
    await createSiteIcons({ cacheDir: dir, fetch: fresh as never, now: () => 8 * 86_400_000 }).read("old.com");
    expect(fresh).toHaveBeenCalled();
    expect(existsSync(join(dir, "old.com.png"))).toBe(true);
  });

  it("checks every redirect hop before following it, so a public page can never send the daemon to a private address", async () => {
    const hops: string[] = [];
    const redirect = (to: string) => new Response(null, { status: 302, headers: { location: to } });
    const fetch = vi.fn(async (url: string, init?: RequestInit) => {
      hops.push(url);
      expect(init?.redirect).toBe("manual");
      if (url === "https://bounce.example/") return redirect("http://192.168.1.10/");
      if (url === "https://bounce.example/favicon.ico") return redirect("https://cdn.bounce.example/icon.png");
      if (url === "https://cdn.bounce.example/icon.png") return response(PNG);
      return response("", { status: 404 });
    });
    expect(await createSiteIcons({ cacheDir: temp(), fetch: fetch as never, now: () => 0 }).read("bounce.example")).toEqual({ bytes: PNG, type: "image/png" });
    expect(hops).not.toContain("http://192.168.1.10/");
    expect(hops).toContain("https://cdn.bounce.example/icon.png");
    const loop = vi.fn(async (url: string) => redirect(url.endsWith("/") ? url + "a" : url + "/"));
    expect(await createSiteIcons({ cacheDir: temp(), fetch: loop as never, now: () => 0 }).read("loop.example")).toBeNull();
    expect(loop.mock.calls.length).toBeLessThanOrEqual(12);
  });
});
