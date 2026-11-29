import { homedir } from "node:os";
import { delimiter, join } from "node:path";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { githubCreate, githubList, githubRepos, jiraCreate, jiraIssueTypes, jiraList, jiraProjects, jiraSave, jiraStatus } from "../../shared/connections";
import { isExecutable, spawnCli } from "../agent-actions";
import { createGithub } from "./github";
import { createJira } from "./jira";

export function registerConnections(server: PluginServerContext) {
  const github = createGithub({ run: spawnCli, cli: () => {
    const paths = [...(process.env.PATH ?? "").split(delimiter), "/opt/homebrew/bin", "/usr/local/bin"].filter(Boolean);
    return paths.map((path) => join(path, "gh")).find(isExecutable) ?? null;
  } });
  const jira = createJira({ dir: join(process.env.PASEO_HOME || join(homedir(), ".paseo"), "plugin-data", "morphise", "connections"), fetch: globalThis.fetch });
  server.handle(githubList, github.list);
  server.handle(githubRepos, github.repos);
  server.handle(githubCreate, github.create);
  server.handle(jiraStatus, jira.status);
  server.handle(jiraSave, jira.save);
  server.handle(jiraList, jira.list);
  server.handle(jiraProjects, jira.projects);
  server.handle(jiraIssueTypes, jira.issueTypes);
  server.handle(jiraCreate, jira.create);
}
