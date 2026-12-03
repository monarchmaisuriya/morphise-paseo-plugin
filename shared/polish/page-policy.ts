const PREFIX = "<!-- morphise-resources: self-contained-v1 -->\n";
export const resourcePolicy = (html: string): "self-contained" | "legacy" => html.startsWith(PREFIX) ? "self-contained" : "legacy";
export const resourceSource = (html: string): string => resourcePolicy(html) === "self-contained" ? html : PREFIX + html;
export const stripResourcePolicy = (html: string): string => resourcePolicy(html) === "self-contained" ? html.slice(PREFIX.length) : html;
export const RESOURCE_POLICY_LINE = "Page resource policy: self-contained-v1";
export const hasResourcePolicy = (output: unknown): boolean => (JSON.stringify(output) ?? "").includes(RESOURCE_POLICY_LINE);
