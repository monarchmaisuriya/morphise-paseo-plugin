import { type GithubItem, REPO, SEARCH_MAX } from "../../shared/connections";
import { z } from "zod";
import { githubAttachments } from "./attachments";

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
  const api = async (path: string, args: string[] = []) => JSON.parse(await gh(["api", path, ...args]));
  const ref = (input: { repo: string; number: number }) => {
    if (!REPO.test(input.repo) || !Number.isSafeInteger(input.number) || input.number < 1) throw new Error("Expected repository owner/name and a positive item number");
    return `repos/${input.repo}/pulls/${input.number}`;
  };

  return {
    async identity() {
      try { const user = z.object({ login: z.string() }).parse(await api("user")); return { ok: true as const, login: user.login }; }
      catch (error) { return fail(error); }
    },
    async detail(input: { repo: string; number: number }) {
      try {
        ref(input);
        const data = z.object({ title: z.string(), body: z.string().nullish(), state: z.string(), updated_at: z.string(), user: z.object({ login: z.string() }).nullable(), assignees: z.array(z.object({ login: z.string() })), labels: z.array(z.union([z.string(), z.object({ name: z.string() })])) }).parse(await api(`repos/${input.repo}/issues/${input.number}`));
        return { ok: true as const, title: data.title, description: data.body ?? "", state: data.state, updated: data.updated_at, author: data.user?.login ?? "ghost", assignees: data.assignees.map((user) => user.login), labels: data.labels.map((label) => typeof label === "string" ? label : label.name), ...githubAttachments(data.body ?? "") };
      } catch (error) { return fail(error); }
    },
    async projects(input: { owner: string }) {
      try {
        const data = z.object({ totalCount: z.number(), projects: z.array(z.object({ number: z.number(), title: z.string(), url: z.string(), owner: z.object({ login: z.string() }).optional() })) }).parse(JSON.parse(await gh(["project", "list", "--owner", input.owner, "--limit", "100", "--format", "json"])));
        return { ok: true as const, total: data.totalCount, projects: data.projects.map((project) => ({ number: project.number, title: project.title, url: project.url, owner: project.owner?.login ?? input.owner })) };
      } catch (error) { return fail(error); }
    },
    async projectItems(input: { owner: string; number: number }) {
      try {
        const data = z.object({ totalCount: z.number(), items: z.array(z.object({ id: z.string(), title: z.string(), status: z.string().optional(), content: z.object({ type: z.string(), title: z.string().optional(), url: z.string().optional(), number: z.number().optional(), repository: z.string().optional() }).optional() })) }).parse(JSON.parse(await gh(["project", "item-list", String(input.number), "--owner", input.owner, "--limit", "100", "--format", "json"])));
        return { ok: true as const, total: data.totalCount, items: data.items.map((item) => ({ id: item.id, title: item.title, url: item.content?.url ?? null, status: item.status ?? "No status", repo: item.content?.repository ?? "", number: item.content?.number ?? 0, kind: item.content?.type === "PullRequest" ? "pr" as const : item.content?.type === "Issue" ? "issue" as const : "draft" as const })) };
      } catch (error) { return fail(error); }
    },
    async mergePreview(input: { repo: string; number: number }) {
      try {
        const path = ref(input);
        const [pr, repo] = await Promise.all([
          api(path).then((data) => z.object({ title: z.string(), head: z.object({ sha: z.string() }), base: z.object({ ref: z.string() }), state: z.string(), draft: z.boolean(), mergeable: z.boolean().nullable(), merged: z.boolean() }).parse(data)),
          api(`repos/${input.repo}`).then((data) => z.object({ allow_merge_commit: z.boolean(), allow_squash_merge: z.boolean(), allow_rebase_merge: z.boolean() }).parse(data)),
        ]);
        const methods: ("merge" | "squash" | "rebase")[] = [];
        if (repo.allow_merge_commit) methods.push("merge");
        if (repo.allow_squash_merge) methods.push("squash");
        if (repo.allow_rebase_merge) methods.push("rebase");
        return { ok: true as const, title: pr.title, sha: pr.head.sha, base: pr.base.ref, state: pr.state, draft: pr.draft, mergeable: pr.mergeable, methods, merged: pr.merged };
      } catch (error) { return fail(error); }
    },
    async merge(input: { repo: string; number: number; sha: string; method: "merge" | "squash" | "rebase"; confirmed: true }) {
      try {
        if (input.confirmed !== true) throw new Error("Confirm the reviewed pull request before merging");
        const path = ref(input);
        if (!/^[a-f0-9]{40,64}$/.test(input.sha)) throw new Error("Expected the reviewed pull request head SHA");
        // GitHub atomically checks sha at the merge endpoint. Its branch protection rules remain authoritative.
        const result = z.object({ merged: z.boolean(), sha: z.string(), message: z.string() }).parse(await api(`${path}/merge`, ["--method", "PUT", "-f", `sha=${input.sha}`, "-f", `merge_method=${input.method}`]));
        if (!result.merged) throw new Error(result.message || "GitHub did not merge this pull request");
        return { ok: true as const, sha: result.sha, message: result.message };
      } catch (error) { return fail(error); }
    },
    async list(input: { kind: "pr" | "issue"; state: "open" | "closed"; text: string; after: string | null }) {
      try {
        const args = ["api", "graphql", "-f", `query=${QUERY}`, "-F", `first=${PAGE}`, "-f", `q=${githubQuery(input.kind, input.state, input.text)}`];
        if (input.after) args.push("-f", `after=${input.after}`);
        const data = JSON.parse(await gh(args)) as { data?: { search?: { issueCount?: number; pageInfo?: { hasNextPage?: boolean; endCursor?: string | null }; nodes?: Node[] } }; errors?: { message?: string }[] };
        if (data.errors?.length) throw new Error(data.errors.map((error) => error.message).join("; "));
        const search = z.object({ issueCount: z.number().int(), pageInfo: z.object({ hasNextPage: z.boolean(), endCursor: z.string().nullable() }), nodes: z.array(z.object({ __typename: z.string(), number: z.number(), title: z.string(), url: z.string() }).passthrough()) }).parse(data.data?.search);
        if (search.pageInfo.hasNextPage && !search.pageInfo.endCursor) throw new Error("GitHub reported more results without a continuation cursor.");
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
