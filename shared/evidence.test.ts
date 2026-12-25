import { describe, expect, it } from "vitest";
import { collectEvidence, MAX_EVIDENCE, readEvidence } from "./evidence";

const read = (url: string) => readEvidence(url, null, null);

describe("readEvidence", () => {
  it.each([
    ["https://app.datadoghq.com/dashboard/abc-def/api", "Datadog dashboard"], ["https://us5.datadoghq.com/logs?query=service%3Aapi&from_ts=1", "Datadog logs"],
    ["https://acme.datadoghq.eu/apm/trace/123", "Datadog trace"], ["https://acme.sentry.io/issues/4501/", "Sentry issue"], ["https://acme.grafana.net/d/xyz/api", "Grafana dashboard"],
    ["https://acme.grafana.net/d/1?var-key=web", "Grafana dashboard"], ["https://github.com/acme/web/actions/runs/99", "GitHub Actions run"], ["https://eu-west-1.console.aws.amazon.com/cloudwatch/home?region=eu-west-1#logsV2:log-groups", "CloudWatch logs"],
  ])("names %s", (url, label) => expect(read(url)?.label).toBe(label));
  it.each([
    "https://docs.datadoghq.com/logs/", "https://example.com/dashboard/1", "https://github.com/acme/web/pull/4", "https://datadoghq.com.evil.test/dashboard/1", "http://app.datadoghq.com/dashboard/1",
    "https://app.datadoghq.com/dashboard/1?token=abc", "https://app.datadoghq.com/dashboard/1?api_key=abc", "https://app.datadoghq.com/dashboard/1?accessToken=abc", "https://app.datadoghq.com/dashboard/1#token=abc", "https://us.posthog.com/shared/abc", "https://p.datadoghq.com/sb/abc",
    "https://acme.grafana.net/public-dashboards/abc", "https://me:pw@app.datadoghq.com/dashboard/1", "https://app.datadoghq.com/logs?query=ghp_abcdefghijklmnopqrstuvwxyz12",
    "https://console.aws.amazon.com/cloudwatch/home?X-Amz-Signature=abc", "https://app.datadoghq.com/", "https://http-intake.logs.datadoghq.com/v1/input/0123456789abcdef0123456789abcdef", "https://browser-intake-us5.datadoghq.com/api/v2/logs", "https://api.datadoghq.com/api/v1/dashboard/1", "https://app.datadoghq.com/dashboard/1?key=0123456789abcdef", "https://acme.grafana.net/d/1?jwt=abc",
  ])("leaves out %s", (url) => expect(read(url)).toBeNull());
});

describe("collectEvidence", () => {
  it("takes a link's own words, trims the sentence around a bare link, and lists the newest first", () => {
    const found = collectEvidence([
      { text: "See [**Error rate**](https://app.datadoghq.com/dashboard/1) and (https://acme.grafana.net/d/2).", at: "t1" },
      { text: "Again: https://app.datadoghq.com/dashboard/1.", at: "t2" },
    ]);
    expect(found.map((item) => [item.url, item.label, item.at])).toEqual([["https://app.datadoghq.com/dashboard/1", "Datadog dashboard", "t2"], ["https://acme.grafana.net/d/2", "Grafana dashboard", "t1"]]);
  });
  it("keeps the ones already known behind the new ones, up to the limit", () => {
    const earlier = collectEvidence([{ text: "https://acme.grafana.net/d/old", at: "t0" }]);
    expect(collectEvidence([{ text: "https://acme.grafana.net/d/new", at: "t1" }], earlier).map((item) => item.url)).toEqual(["https://acme.grafana.net/d/new", "https://acme.grafana.net/d/old"]);
    const many = Array.from({ length: 12 }, (_, index) => ({ text: `https://acme.grafana.net/d/${index}`, at: null }));
    expect(collectEvidence(many, earlier)).toHaveLength(MAX_EVIDENCE);
  });
});
