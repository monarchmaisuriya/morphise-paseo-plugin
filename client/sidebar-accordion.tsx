import { type ReactNode, useState } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import { applyStyleSheet } from "./web";
import { Icon, type Tokens } from "./ui/kit";
import { watchDom, type DomElement, type WebDocument } from "./polish/web/dom";
declare const document: WebDocument;

export function SidebarAccordion({ title, count, t, children, visible = true, keepMounted = false }: { title: string; count?: number; t: Tokens; children: ReactNode; visible?: boolean; keepMounted?: boolean }) {
  const [open, setOpen] = useState(false);
  return <View style={{ minHeight: 0, flexShrink: 1, borderTopWidth: visible ? 1 : 0, borderColor: t.c.border }}>
    {visible ? <Pressable accessibilityRole="button" accessibilityLabel={`${open ? "Collapse" : "Expand"} ${title}`} accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ height: t.compact ? 44 : 32, flexShrink: 0, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16 }}><Icon name={open ? "ChevronDown" : "ChevronRight"} size={12} color={t.c.foregroundMuted} /><Text style={[t.text.label, { flex: 1 }]}>{title}</Text>{count !== undefined ? <Text style={t.text.meta}>{count}</Text> : null}</Pressable> : null}
    {open || keepMounted ? <ScrollView nestedScrollEnabled style={{ maxHeight: 180, minHeight: 0, ...(!open || !visible ? { display: "none" } : {}) }}>{children}</ScrollView> : null}
  </View>;
}

// Ordering existing siblings keeps other plugins' React/context and event ownership intact.
export function installSidebarAccordionLayout() {
  if (Platform.OS !== "web") return () => {};
  const clear = applyStyleSheet(`
[data-testid="plugin-sidebar-view"]:has([data-testid="morphise-sidebar-root"]) { display:flex; flex-direction:column; min-height:0; overflow:hidden; }
[data-testid="plugin-sidebar-view"]:has([data-testid="morphise-sidebar-root"]) > :has([data-testid="morphise-sidebar-root"]) { order:0; flex:1 1 0%; min-height:120px; }
[data-testid="plugin-sidebar-view"] > [data-testid="morphise-sidebar-root"] { order:0; flex:1 1 0%; min-height:120px; }
[data-testid="plugin-sidebar-view"]:has([data-testid="morphise-sidebar-root"]) > :is([data-testid="botwise-bot-chats"], [data-morphise-sidebar-section]) { order:10; flex:0 1 auto; min-height:0; max-height:30%; overflow:auto; border-top:1px solid var(--colors-border); }
[data-testid="plugin-sidebar-view"]:has([data-testid="morphise-sidebar-root"]) > [data-testid="botwise-bot-chats"] [data-testid="botwise-chat-scroll"] { max-height:180px !important; }
[data-testid="morphise-sidebar-bottom"] [data-testid="quick-chat-sidebar-section"] { border-top:1px solid var(--colors-border); }
`);
  const moved = new Map<DomElement, { parent: DomElement; next: DomElement | null }>();
  const sync = () => {
    for (const host of Array.from(document.querySelectorAll('[data-testid="plugin-sidebar-view"]'))) {
      const root = host.querySelector('[data-testid="morphise-sidebar-root"]');
      if (!root) continue;
      let frame = root;
      while (frame.parentElement && frame.parentElement !== host) frame = frame.parentElement;
      if (frame.parentElement !== host) continue;
      const sections = Array.from(host.children).filter((child) => child.matches('[data-testid="botwise-bot-chats"], [data-morphise-sidebar-section]'));
      for (const section of sections.reverse()) {
        const siblings = Array.from(host.children);
        if (siblings.indexOf(section) < siblings.indexOf(frame)) {
          if (!moved.has(section)) moved.set(section, { parent: host, next: section.nextElementSibling });
          host.insertBefore(section, frame.nextElementSibling);
        }
      }
    }
  };
  sync();
  return watchDom({ settled: sync }, () => {
    clear();
    for (const [section, original] of [...moved].reverse()) if (section.parentElement === original.parent && original.parent.isConnected) original.parent.insertBefore(section, original.next?.parentElement === original.parent ? original.next : null);
    moved.clear();
  });
}
