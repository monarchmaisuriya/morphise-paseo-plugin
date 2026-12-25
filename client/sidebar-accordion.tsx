import { type ReactNode, useState } from "react";
import { Platform, Pressable, ScrollView, Text, View } from "react-native";
import { applyStyleSheet } from "./web";
import { Icon, type Tokens } from "./ui/kit";
import { watchDom, type DomElement, type WebDocument } from "./polish/web/dom";
import { externalSidebarSections } from "./sidebar-section-registry";
import { TILE_SIZE } from "./source-tile";
declare const document: WebDocument;

// The title and count every bottom sidebar section shows, so Reminders, Steps and Quick Chats read alike.
export function SectionTitle({ t, title }: { t: Tokens; title: string }) {
  return <Text numberOfLines={1} style={{ color: t.c.foregroundMuted, fontSize: 12, fontWeight: "600", letterSpacing: 0.2, flexShrink: 1 }}>{title}</Text>;
}

// A section's arrow, as wide as the arrow itself, so the title starts right after it, where the Bots section's title does.
export function SectionArrow({ t, open }: { t: Tokens; open: boolean }) {
  return <View style={{ width: 12, marginLeft: 2, marginRight: 1, alignItems: "center", flexShrink: 0 }}><Icon name={open ? "ChevronDown" : "ChevronRight"} size={12} color={t.c.foregroundMuted} /></View>;
}

export function SectionCount({ t, count, testID }: { t: Tokens; count: number; testID?: string }) {
  return <View testID={testID} style={{ minWidth: 18, height: 16, paddingHorizontal: 5, borderRadius: 8, backgroundColor: t.c.surface2, alignItems: "center", justifyContent: "center" }}><Text style={{ color: t.c.foregroundMuted, fontSize: 10, fontWeight: "600" }}>{count}</Text></View>;
}

export function SidebarAccordion({ title, count, t, children, visible = true, keepMounted = false, collapsible = true }: { title: string; count?: number; t: Tokens; children: ReactNode; visible?: boolean; keepMounted?: boolean; collapsible?: boolean }) {
  const [expanded, setExpanded] = useState(false);
  // A section that cannot fold is always open and its header is a plain heading, not a button.
  const open = expanded || !collapsible;
  return <View style={{ minHeight: 0, flexShrink: 1, paddingBottom: visible ? 4 : 0 }}>
    {visible ? (collapsible
      ? <Pressable accessibilityRole="button" accessibilityLabel={`${open ? "Collapse" : "Expand"} ${title}`} accessibilityState={{ expanded: open }} onPress={() => setExpanded(!expanded)} style={{ height: t.compact ? 44 : 36, flexShrink: 0, flexDirection: "row", alignItems: "center", gap: 6, marginHorizontal: 8, borderRadius: 8, backgroundColor: t.c.surface1, paddingHorizontal: 8 }}><SectionArrow t={t} open={open} /><SectionTitle t={t} title={title} />{count !== undefined ? <SectionCount t={t} count={count} /> : null}</Pressable>
      : <View accessibilityRole="header" accessibilityLabel={title} style={{ height: t.compact ? 44 : 36, flexShrink: 0, flexDirection: "row", alignItems: "center", gap: 6, marginHorizontal: 8, borderRadius: 8, backgroundColor: t.c.surface1, paddingHorizontal: 8 }}><SectionTitle t={t} title={title} />{count !== undefined ? <SectionCount t={t} count={count} /> : null}</View>) : null}
    {open || keepMounted ? <ScrollView nestedScrollEnabled style={{ maxHeight: 260, minHeight: 0, ...(!open || !visible ? { display: "none" } : {}) }}>{children}</ScrollView> : null}
  </View>;
}

// Botwise owns its slot placement; marked external sections opt into slot placement and restoration.
export function installSidebarAccordionLayout(surface = "var(--colors-surface1)", compact = false) {
  if (Platform.OS !== "web") return () => {};
  const clear = applyStyleSheet(`
[data-testid="plugin-sidebar-view"]:has([data-testid="morphise-sidebar-root"]) { display:flex; flex-direction:column; min-height:0; overflow:hidden; }
[data-testid="plugin-sidebar-view"]:has([data-testid="morphise-sidebar-root"]) > :has([data-testid="morphise-sidebar-root"]) { order:0; flex:1 1 0%; min-height:120px; }
[data-testid="plugin-sidebar-view"] > [data-testid="morphise-sidebar-root"] { order:0; flex:1 1 0%; min-height:120px; }
[data-testid="plugin-sidebar-view"]:has([data-testid="morphise-sidebar-root"]) > :is([data-testid="botwise-bot-chats"], [data-morphise-sidebar-section]) { order:10; flex:0 1 auto; min-height:0; max-height:60%; overflow:auto; border:0; }
[data-testid^="morphise-section-slot-"] > [data-morphise-sidebar-section] { max-height:300px; overflow:auto; }
${compact ? '[data-testid="plugin-sidebar-view"]:has([data-testid="morphise-sidebar-root"]) [data-testid="botwise-bot-chats"] { display:none !important; }\n' : ""}[data-testid="plugin-sidebar-view"]:has([data-testid="morphise-sidebar-root"]) [data-testid="botwise-bot-chats"] > div { padding-bottom:4px !important; }
[data-testid="plugin-sidebar-view"]:has([data-testid="morphise-sidebar-root"]) [data-testid="botwise-bot-chats"] > div > div:first-child { height:${compact ? 44 : 36}px !important; min-height:${compact ? 44 : 36}px !important; margin:0 8px !important; padding:0 4px !important; border:0 !important; border-radius:8px; background:${surface}; }
[data-testid="plugin-sidebar-view"]:has([data-testid="morphise-sidebar-root"]) [data-testid="botwise-bot-chats"] > div > div:first-child > [aria-expanded] { height:${compact ? 44 : 36}px !important; padding-left:4px !important; }
[data-testid="plugin-sidebar-view"]:has([data-testid="morphise-sidebar-root"]) [data-testid="botwise-bot-chats"] > div > div:first-child > [aria-expanded] > :first-child { width:${TILE_SIZE}px; margin-right:2px; align-items:center; }
`);
  const moved = new Map<DomElement, { parent: DomElement; next: DomElement | null }>();
  const untip = new Map<DomElement, () => void>();
  const sync = () => {
    for (const host of Array.from(document.querySelectorAll('[data-testid="plugin-sidebar-view"]'))) {
      const root = host.querySelector('[data-testid="morphise-sidebar-root"]');
      if (!root) continue;
      let frame = root;
      while (frame.parentElement && frame.parentElement !== host) frame = frame.parentElement;
      if (frame.parentElement !== host) continue;
      const external = Array.from(host.querySelectorAll('[data-morphise-sidebar-section]')).map((section) => section.getAttribute("data-morphise-sidebar-section")).filter((id): id is string => !!id && /^[a-z0-9][a-z0-9-]{0,99}$/.test(id));
      const known = [...new Set(external)].sort();
      if (JSON.stringify(externalSidebarSections.get()) !== JSON.stringify(known)) externalSidebarSections.set(known);
      for (const heading of Array.from(host.querySelectorAll('[data-testid="botwise-bot-chats"] > div > div:first-child > [aria-expanded]'))) if (!untip.has(heading)) {
        const target = heading as unknown as { addEventListener(type: string, listener: (event: { stopImmediatePropagation(): void }) => void, capture: boolean): void; removeEventListener(type: string, listener: unknown, capture: boolean): void };
        const suppress = (event: { stopImmediatePropagation(): void }) => event.stopImmediatePropagation();
        target.addEventListener("mouseenter", suppress, true);
        target.addEventListener("focus", suppress, true);
        untip.set(heading, () => { target.removeEventListener("mouseenter", suppress, true); target.removeEventListener("focus", suppress, true); });
      }
      for (const [heading, stop] of untip) if (!heading.isConnected || !heading.closest('[data-testid="plugin-sidebar-view"]')?.querySelector('[data-testid="morphise-sidebar-root"]')) { stop(); untip.delete(heading); }
      for (const section of Array.from(host.querySelectorAll('[data-morphise-sidebar-section]'))) {
        const id = section.getAttribute("data-morphise-sidebar-section");
        if (!id || !/^[a-z0-9][a-z0-9-]{0,99}$/.test(id) || ["quick-chats", "bots", "reminders", "steps"].includes(id)) continue;
        const slot = root.querySelector(`[data-testid="morphise-section-slot-${id}"]`);
        if (slot && section.parentElement && section.parentElement !== slot) {
          if (!moved.has(section)) moved.set(section, { parent: section.parentElement, next: section.nextElementSibling });
          slot.appendChild(section);
        }
      }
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
    untip.forEach((stop) => stop()); untip.clear();
    externalSidebarSections.set([]);
    for (const [section, original] of [...moved].reverse()) if (original.parent.isConnected) original.parent.insertBefore(section, original.next?.parentElement === original.parent ? original.next : null);
    moved.clear();
  });
}
