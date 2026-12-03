import { expect, it } from "vitest";
import { resourcePolicy, resourceSource } from "./page-policy";
import { pageMode, pageSource } from "./html";
import { htmlPage, PAGE_POLICY } from "./page";

it("keeps legacy sources unchanged and composes self-contained policy with mockup styling", () => {
  expect(resourcePolicy("<p>Legacy</p>")).toBe("legacy");
  const source = resourceSource(pageSource("<button>Demo</button>", "mockup"));
  expect(pageMode(source)).toBe("mockup");
  expect(resourceSource(source)).toBe(source);
  const document = htmlPage(source, "");
  const policy = /Content-Security-Policy" content="([^"]+)"/.exec(document)?.[1];
  expect(policy).not.toContain("https:");
  expect(policy).toContain("connect-src 'none'");
  expect(htmlPage("<p>Legacy</p>", "")).toContain(PAGE_POLICY);
});
