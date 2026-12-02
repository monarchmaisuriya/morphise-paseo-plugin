import { homedir } from "node:os";
import { delimiter, join } from "node:path";
import type { PluginServerContext } from "@getpaseo/plugin/server";
import { githubCreate, githubList, githubRepos, jiraCreate, jiraIssueTypes, jiraList, jiraProjects, jiraSave, jiraStatus, githubProjects, githubProjectItems, githubMergePreview, githubMerge, jiraConnectionIdentity, jiraDetail, jiraEdit, jiraTransition, projectRepository } from "../../shared/connections";
import { githubRepository } from "./project-repository";
import { githubDetail, githubIdentity, jiraAttachmentPreview } from "../../shared/connections";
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
  server.handle(githubIdentity, github.identity);
  server.handle(githubDetail, github.detail);
  server.handle(githubRepos, github.repos);
  server.handle(githubCreate, github.create);
  server.handle(jiraStatus, jira.status);
  server.handle(jiraSave, jira.save);
  server.handle(jiraList, jira.list);
  server.handle(jiraProjects, jira.projects);
  server.handle(jiraIssueTypes, jira.issueTypes);
  server.handle(jiraCreate, jira.create);
  server.handle(githubProjects, github.projects);
  server.handle(githubProjectItems, github.projectItems);
  server.handle(githubMergePreview, github.mergePreview);
  server.handle(githubMerge, github.merge);
  server.handle(jiraConnectionIdentity, jira.identity);
  server.handle(jiraDetail, jira.detail);
  server.handle(jiraAttachmentPreview, jira.attachmentPreview);
  server.handle(jiraEdit, jira.edit);
  server.handle(jiraTransition, jira.transition);
  server.handle(projectRepository, async ({ projectId }, { paseo }) => {
    const projects = await paseo.projects.list();
    const project = projects.projects.find((item) => item.projectId === projectId);
    if (!project) return { ok: false as const, error: "Project no longer exists on this host" };
    const result = await spawnCli("git", ["-C", project.projectRootPath, "remote", "get-url", "origin"], 5000);
    if (result.code !== 0 || result.timedOut) return { ok: false as const, error: "Could not verify this project's origin remote" };
    return { ok: true as const, repo: githubRepository(result.stdout) };
  });
}
