/**
 * Finds `@name` in a post. Code is skipped, and so are `@scope/package`, `@decorator.attr`, and
 * mail addresses, unless the name belongs to a member.
 */
export function parseMentions(text: string, author: string, members: string[]) {
  const prose = text.replace(/```[\s\S]*?(```|$)/g, " ").replace(/`[^`\n]*`/g, " ");
  const mentions = new Set<string>();
  const unknown = new Set<string>();
  for (const match of prose.matchAll(/(?<![\w@./-])@([a-z][a-z0-9_-]*)(\/|\.\w)?/gi)) {
    const name = match[1].toLowerCase().replace(/[-_]+$/, "");
    if (name === "all") for (const member of members) mentions.add(member);
    else if (members.includes(name)) mentions.add(name);
    else if (!match[2]) unknown.add(name);
  }
  mentions.delete(author);
  return { mentions: [...mentions], unknown: [...unknown] };
}
