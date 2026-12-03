import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it, vi } from "vitest";
import type { ToolCallItem } from "../../../client/polish/agent-types";
import { htmlRowData } from "../../../client/polish/pages/html-rows";

const check = vi.hoisted(() => ({ problems: [] as string[] }));
vi.mock("./page-check", () => ({ checkPage: async () => ({ problems: check.problems, heights: [[360, 100], [700, 100]], console: [], screenshot: "" }) }));
import { mcpAnswer } from "./html-tool";

it("carries a successful checker outcome through actual publication output and rejects failed checks", async () => {
  const home = process.env.PASEO_HOME;
  process.env.PASEO_HOME = await mkdtemp(join(tmpdir(), "morphise-check-status-"));
  try {
    const input = { title: "Page", html: "<p>Checked page</p>" };
    const reply = await mcpAnswer({ id: 1, method: "tools/call", params: { name: "html_render", arguments: input } }, { folder: undefined }) as { result: { content: { type: string; text: string }[]; isError: boolean } };
    expect(reply.result.isError).toBe(false);
    const item = { type: "tool_call", name: "morphise_pages.html_render", status: "completed", detail: { type: "unknown", input, output: reply.result } } as unknown as ToolCallItem;
    expect(htmlRowData(item)?.checkStatus).toBe("passed");
    check.problems = ["Synthetic overflow"];
    const rejected = await mcpAnswer({ id: 2, method: "tools/call", params: { name: "html_render", arguments: input } }, { folder: undefined });
    expect(rejected).toMatchObject({ result: { isError: true } });
    expect(JSON.stringify(rejected)).not.toContain("Page layout check: passed");
  } finally { if (home === undefined) delete process.env.PASEO_HOME; else process.env.PASEO_HOME = home; }
});
