import { expect, it } from "vitest";
import { finalDeliverables } from "./deliverables";
import type { AgentTimelineItem } from "../agent-types";

const prompt = { item: { type: "user_message", text: "Draw" } as AgentTimelineItem, turnId: "one" };
const page = { item: { type: "tool_call", callId: "page", name: "mcp__morphise_pages__html_render", status: "completed", error: null, detail: { type: "unknown", input: { title: "Result", html: "<p>Result</p>" }, output: null } } as AgentTimelineItem, turnId: "one" };
const answer = { item: { type: "assistant_message", messageId: "answer", text: "Done" } as AgentTimelineItem, turnId: "one" };

it("places published HTML with the final answer in its own turn", () => {
  expect(finalDeliverables([prompt, page, answer], answer.item)?.pages).toEqual([{ title: "Result", html: "<p>Result</p>" }]);
});

it("does not publish rejected or running pages", () => {
  const failed = { ...page, item: { ...page.item, status: "failed" } as AgentTimelineItem };
  const running = { ...page, item: { ...page.item, status: "running" } as AgentTimelineItem };
  expect(finalDeliverables([prompt, failed, running, answer], answer.item)).toBeUndefined();
});

it("does not promote a preview screenshot", () => {
  const preview = { ...page, item: { ...page.item, name: "mcp__morphise_pages__html_preview" } as AgentTimelineItem };
  const shot = { item: { type: "assistant_message", text: "![Image](file:///preview.png)" } as AgentTimelineItem, turnId: "one" };
  expect(finalDeliverables([prompt, preview, shot, answer], answer.item)).toBeUndefined();
});

it("collects output images but does not copy images from another turn", () => {
  const shot = { item: { type: "assistant_message", text: "![Result](file:///result.png)" } as AgentTimelineItem, turnId: "one" };
  const next = { item: { type: "user_message", text: "Next" } as AgentTimelineItem, turnId: "two" };
  expect(finalDeliverables([prompt, shot, answer, next, page], answer.item)?.images).toEqual([{ alt: "Result", url: "file:///result.png" }]);
});

it("retains originals when answer identity is duplicated or the prompt is missing", () => {
  expect(finalDeliverables([prompt, page, answer, answer], answer.item)).toBeUndefined();
  expect(finalDeliverables([page, answer], answer.item)).toBeUndefined();
});

it("does not attach pages to an intermediate reply", () => {
  const later = { item: { type: "assistant_message", messageId: "later", text: "Final" } as AgentTimelineItem, turnId: "one" };
  expect(finalDeliverables([prompt, page, answer, later], answer.item)).toBeUndefined();
});

it("does not treat a trailing preview screenshot as the final deliverable", () => {
  const preview = { ...page, item: { ...page.item, callId: "preview", name: "morphise_pages.html_preview" } as AgentTimelineItem };
  const shot = { item: { type: "assistant_message", messageId: "preview-shot", text: "![Image](file:///preview.png)" } as AgentTimelineItem, turnId: "one" };
  expect(finalDeliverables([prompt, page, answer, preview, shot], answer.item)?.pages).toEqual([{ title: "Result", html: "<p>Result</p>" }]);
  expect(finalDeliverables([prompt, page, answer, preview, shot], shot.item)).toBeUndefined();
});

it("keeps an image-only final answer from hiding itself", () => {
  const shot = { item: { type: "assistant_message", messageId: "image", text: "![Result](file:///result.png)" } as AgentTimelineItem, turnId: "one" };
  expect(finalDeliverables([prompt, shot], shot.item)).toEqual({ pages: [], images: [{ alt: "Result", url: "file:///result.png" }], sources: [] });
});

it("does not claim an image source repeated in a different turn", () => {
  const image = { item: { type: "assistant_message", text: "![Result](file:///same.png)" } as AgentTimelineItem, turnId: "one" };
  const next = { item: { type: "user_message", text: "Again" } as AgentTimelineItem, turnId: "two" };
  const repeated = { ...image, turnId: "two" };
  expect(finalDeliverables([prompt, image, answer, next, repeated], answer.item)).toBeUndefined();
});

it("does not append an image already embedded in the final Markdown", () => {
  const image = { item: { type: "assistant_message", text: "![Result](file:///same.png)" } as AgentTimelineItem, turnId: "one" };
  const mixed = { item: { type: "assistant_message", messageId: "mixed", text: "Done.\n\n![Result](file:///same.png)" } as AgentTimelineItem, turnId: "one" };
  expect(finalDeliverables([prompt, image, mixed], mixed.item)?.images).toEqual([]);
  expect(finalDeliverables([prompt, image, mixed], mixed.item)?.sources).toEqual(["text:![Result](file:///same.png)"]);
});

it("does not cross an agent-message or heartbeat boundary without turn IDs", () => {
  const trigger = { item: { type: "tool_call", name: "heartbeat", callId: "heartbeat", status: "completed", error: null, detail: { type: "plain_text", text: "Continue" } } as AgentTimelineItem };
  expect(finalDeliverables([{ item: prompt.item }, { item: page.item }, trigger, { item: answer.item }], answer.item)).toBeUndefined();
  const message = { ...trigger, item: { ...trigger.item, name: "agent_message" } as AgentTimelineItem };
  expect(finalDeliverables([{ item: prompt.item }, { item: page.item }, message, { item: answer.item }], answer.item)).toBeUndefined();
});
