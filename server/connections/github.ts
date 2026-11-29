import { type GithubItem, REPO, SEARCH_MAX } from "../../shared/connections";
import { z } from "zod";

// GitHub for the Tasks screen, through the daemon's own `gh` login: no token passes through Morphise. Each call is a
// fixed `gh` command with its arguments as a list, never a shell; the user's search words are plain text only.

type Runner = (cli: string, args: readonly string[], timeoutMs: number) => Promise<{ code: number | null; stdout: string; stderr: string; timedOut: boolean }>;

const TIMEOUT_MS = 20_000;
const PAGE = 25;
const MISSING = "GitHub CLI (gh) was not found on the daemon's machine. Install it and run gh auth login.";

const QUERY = `query($q: String!, $first: Int!, $after: String) {
  search(query: $q, type: ISSUE, first: $first, after: $after) {
    issueCount
    pageInfo { hasNextPage endCursor }
    nodes {
      __typename
      ... on PullRequest {
        number title url isDraft updatedAt state
        author { login }
        repository { nameWithOwner }
        reviewDecision mergeable
        reviewRequests(first: 4) { nodes { requestedReviewer { ... on User { login } ... on Team { name } } } }
        commits(last: 1) { nodes { commit { statusCheckRollup { state } } } }
        labels(first: 4) { nodes { name color } }
      }
      ... on Issue {
        number title url updatedAt state
        author { login }
        repository { nameWithOwner }
        labels(first: 4) { nodes { name color } }
      }
    }
  }
}`;

/** The search: who and what are fixed; the user's words are added as plain text, with any `qualifier:` prefix dropped. */
export function githubQuery(kind: "pr" | "issue", state: "open" | "closed", text: string): string {
  const words = text.replace(/[\r\n]+/g, " ").slice(0, SEARCH_MAX).split(/\s+/).filter(Boolean).map((word) => word.replace(/^[A-Za-z-]+:/, "")).filter(Boolean);
  return [`is:${kind}`, `is:${state}`, "involves:@me", "archived:false", "sort:updated-desc", ...words].join(" ");
}

const CHECKS: Record<string, GithubItem["checks"]> = { SUCCESS: "success", FAILURE: "failure", ERROR: "error", PENDING: "pending", EXPECTED: "pending" };

type Node = {
  __typename?: string; number?: number; title?: string; url?: string; isDraft?: boolean; updatedAt?: string; state?: string;
  author?: { login?: string } | null; repository?: { nameWithOwner?: string } | null; reviewDecision?: string | null; mergeable?: string | null;
  reviewRequests?: { nodes?: { requestedReviewer?: { login?: string; name?: string } | null }[] } | null;
  commits?: { nodes?: { commit?: { statusCheckRollup?: { state?: string } | null } }[] } | null;
  labels?: { nodes?: { name?: string; color?: string }[] } | null;
};

function toItem(node: Node): GithubItem | null {
  if (typeof node.number !== "number" || typeof node.title !== "string" || typeof node.url !== "string") return null;
  const pr = node.__typename === "PullRequest";
  const rollup = node.commits?.nodes?.[0]?.commit?.statusCheckRollup?.state;
  return {
    kind: pr ? "pr" : "issue",
    number: node.number,
    title: node.title,
    url: node.url,
    repo: node.repository?.nameWithOwner ?? "",
    author: node.author?.login ?? "ghost",
    updatedAt: node.updatedAt ?? "",
    state: node.state ?? "",
    draft: Boolean(node.isDraft),
    checks: rollup ? CHECKS[rollup] ?? "none" : "none",
    mergeable: pr ? node.mergeable ?? null : null,
    review: pr ? node.reviewDecision ?? null : null,
    reviewers: (node.reviewRequests?.nodes ?? []).flatMap((entry) => {
      const name = entry.requestedReviewer?.login ?? entry.requestedReviewer?.name;
      return name ? [name] : [];
    }),
    labels: (node.labels?.nodes ?? []).flatMap((label) => (label.name ? [{ name: label.name, color: label.color ?? "888888" }] : [])),
  };
}

export function createGithub({ run, cli }: { run: Runner; cli: () => string | null }) {
  async function gh(args: string[]) {
    const path = cli();
    if (!path) throw new Error(MISSING);
    const outcome = await run(path, args, TIMEOUT_MS);
    if (outcome.timedOut) throw new Error(`GitHub took longer than ${TIMEOUT_MS / 1000} s to answer`);
    if (outcome.code !== 0) throw new Error(outcome.stderr.trim() || outcome.stdout.trim() || `gh exited with code ${outcome.code}`);
    return outcome.stdout;
  }
  const fail = (error: unknown) => {
    const message = error instanceof Error ? error.message : String(error);
    console.warn(`[morphise] github request failed: ${message.split("\n")[0]}`);
    return { ok: false as const, error: message };
  };

  return {
    async list(input: { kind: "pr" | "issue"; state: "open" | "closed"; text: string; after: string | null }) {
      try {
        const args = ["api", "graphql", "-f", `query=${QUERY}`, "-F", `first=${PAGE}`, "-f", `q=${githubQuery(input.kind, input.state, input.text)}`];
        if (input.after) args.push("-f", `after=${input.after}`);
        const data = JSON.parse(await gh(args)) as { data?: { search?: { issueCount?: number; pageInfo?: { hasNextPage?: boolean; endCursor?: string | null }; nodes?: Node[] } }; errors?: { message?: string }[] };
        if (data.errors?.length) throw new Error(data.errors.map((error) => error.message).join("; "));
        const search = z.object({ issueCount: z.number().int(), pageInfo: z.object({ hasNextPage: z.boolean(), endCursor: z.string().nullable() }), nodes: z.array(z.object({ __typename: z.string(), number: z.number(), title: z.string(), url: z.string() }).passthrough()) }).parse(data.data?.search);
        const items = search.nodes.map((node) => toItem(node as Node)!);
        return { ok: true as const, items, total: search.issueCount, next: search.pageInfo.hasNextPage ? search.pageInfo.endCursor : null };
      } catch (error) {
        return fail(error);
      }
    },

    async repos() {
      try {
        const [out, recent] = await Promise.all([
          gh(["repo", "list", "--limit", "100", "--json", "nameWithOwner", "--jq", ".[].nameWithOwner"]),
          gh(["search", "prs", "--involves", "@me", "--limit", "100", "--json", "repository", "--jq", ".[].repository.nameWithOwner"]),
        ]);
        const own = out.split("\n").map((line) => line.trim()).filter((line) => REPO.test(line));
        // Repositories M has open work in (organisation ones gh repo list leaves out), most recent first.
        const involved = recent.split("\n").map((line) => line.trim()).filter((line) => REPO.test(line));
        return { ok: true as const, repos: [...new Set([...involved, ...own])] };
      } catch (error) {
        return fail(error);
      }
    },

    async create(input: { repo: string; title: string; body: string }) {
      if (!REPO.test(input.repo)) return { ok: false as const, error: `Not a repository (owner/name): ${input.repo}` };
      try {
        const out = await gh(["issue", "create", "--repo", input.repo, "--title", input.title.trim(), "--body", input.body]);
        const url = out.split("\n").map((line) => line.trim()).find((line) => line.startsWith("https://"));
        if (!url) throw new Error("gh did not return the new issue's address");
        return { ok: true as const, url };
      } catch (error) {
        return fail(error);
      }
    },
  };
}
