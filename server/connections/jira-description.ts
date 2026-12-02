type Node = { type?: string; text?: string; attrs?: Record<string, unknown>; marks?: { type?: string; attrs?: Record<string, unknown> }[]; content?: Node[] };

const escape = (text: string) => text.replace(/([\\`*_{}\[\]<>#+.!|~&-])/g, "\\$1");
const address = (value: unknown) => typeof value === "string" && /^https?:\/\/[^\s<>\\\u0000-\u001f]+$/i.test(value) ? value.replace(/[&()[\]"`]/g, "\\$&") : null;

// Preserve ADF block boundaries before handing content to the host's Markdown renderer.
export function jiraDescriptionMarkdown(value: unknown, attachmentsAvailable = false): string {
  if (typeof value === "string") return escape(value);
  if (!value || typeof value !== "object") return "";
  function render(node: Node): string {
    const children = node.content ?? [];
    const inline = () => children.map(render).join("");
    const blocks = () => children.map(render).filter(Boolean).join("\n\n");
    if (node.type === "text") {
      let text = escape(node.text ?? "");
      for (const mark of node.marks ?? []) {
        if (mark.type === "code") { const raw = node.text ?? ""; const fence = "`".repeat(Math.max(1, ...(raw.match(/`+/g) ?? []).map((run) => run.length + 1))); text = `${fence} ${raw} ${fence}`; }
        else if (mark.type === "strong") text = `**${text}**`;
        else if (mark.type === "em") text = `*${text}*`;
        else if (mark.type === "strike") text = `~~${text}~~`;
        else if (mark.type === "link") { const href = address(mark.attrs?.href); if (href) text = `[${text}](${href})`; }
      }
      return text;
    }
    if (node.type === "hardBreak") return "  \n";
    if (node.type === "heading") return `${"#".repeat(Math.max(1, Math.min(6, Number(node.attrs?.level) || 1)))} ${inline()}`;
    if (node.type === "paragraph") return inline();
    if (node.type === "bulletList" || node.type === "orderedList") return children.map((child, index) => { const prefix = node.type === "bulletList" ? "- " : `${(Number(node.attrs?.order) || 1) + index}. `; return `${prefix}${render(child).replace(/\n/g, `\n${" ".repeat(prefix.length)}`)}`; }).join("\n");
    if (node.type === "blockquote") return blocks().split("\n").map((line) => `> ${line}`).join("\n");
    if (node.type === "codeBlock") { const raw = children.map((child) => child.text ?? "").join(""); const fence = "`".repeat(Math.max(3, ...(raw.match(/`+/g) ?? []).map((run) => run.length + 1))); const language = String(node.attrs?.language ?? "").replace(/[^a-zA-Z0-9_+-]/g, ""); return `${fence}${language}\n${raw}\n${fence}`; }
    if (node.type === "rule") return "---";
    if (node.type === "mention") return escape(String(node.attrs?.text ?? "Mention"));
    if (node.type === "emoji") return escape(String(node.attrs?.text ?? node.attrs?.shortName ?? ""));
    if (node.type === "inlineCard" || node.type === "blockCard") { const href = address(node.attrs?.url); return href ? `[${escape(href)}](${href})` : "[Unsupported link]"; }
    if (node.type === "media" || node.type === "mediaSingle" || node.type === "mediaGroup") return attachmentsAvailable ? "" : "[Attachment: open in Jira]";
    if (node.type === "table") { const rows = children.map((row) => (row.content ?? []).map((cell) => render(cell).replace(/\n+/g, " "))); if (!rows.length) return ""; const width = Math.max(...rows.map((row) => row.length)); const line = (row: string[]) => `| ${Array.from({ length: width }, (_, index) => row[index] ?? "").join(" | ")} |`; return [line(rows[0]), line(Array.from({ length: width }, () => "---")), ...rows.slice(1).map(line)].join("\n"); }
    return children.length ? blocks() : node.type === "doc" || node.type === "listItem" || node.type === "tableCell" || node.type === "tableHeader" ? "" : "[Unsupported Jira content]";
  }
  return render(value as Node);
}
