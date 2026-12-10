import { describe, expect, it, vi } from "vitest";
import { registerChatFooter } from "./steps-card";

vi.mock("react-native", () => ({ Animated: { View: () => null }, Platform: { OS: "web" }, Pressable: () => null, ScrollView: () => null, Text: () => null, View: () => null }));
vi.mock("./ui/kit", () => ({ Icon: () => null, IconButton: () => null, useTokens: () => ({}) }));
vi.mock("./ui/pulse", () => ({ usePulse: () => 1 }));
vi.mock("./polish/rows/row", () => ({ alpha: () => "", Expand: () => null, Row: () => null, useIndent: () => 0, useSpacing: () => ({}), useStyles: () => ({}) }));

const deps = { paseo: {} as never, tasks: {} as never, options: () => ({}) as never, stepsShown: () => true, openTask: () => {} };

describe("the chat footer", () => {
  it("registers one footer item where Paseo has chat footers, and its cleanup removes it", () => {
    const remove = vi.fn();
    const addChatFooterItem = vi.fn(() => remove);
    const stop = registerChatFooter({ addChatFooterItem } as never, deps);
    expect(addChatFooterItem).toHaveBeenCalledWith(expect.objectContaining({ id: "plan-and-task" }));
    stop();
    expect(remove).toHaveBeenCalled();
  });

  it("registers nothing on Paseo before 0.20.3", () => {
    expect(() => registerChatFooter({} as never, deps)()).not.toThrow();
  });
});
