import { RequestError } from "@octokit/request-error";
import type { Octokit } from "octokit";
import { classifyGithubError } from "./errors.ts";
import { renderReadme } from "../markdown/render.ts";
import type {
  FetchRepositoryDetailResult,
  PullRequestInfo,
  ReleaseInfo,
  RenderedReadme,
} from "./types.ts";

async function fetchLanguages(
  client: Octokit,
  owner: string,
  repo: string,
): Promise<Record<string, number>> {
  const response = await client.rest.repos.listLanguages({ owner, repo });
  return response.data;
}

async function fetchReadme(
  client: Octokit,
  owner: string,
  repo: string,
): Promise<RenderedReadme | null> {
  try {
    const response = await client.rest.repos.getReadme({ owner, repo });
    if (!response.data.content) return null;
    const raw = Buffer.from(response.data.content, "base64").toString("utf-8");
    return { raw, html: renderReadme(raw) };
  } catch (error) {
    if (error instanceof RequestError && error.status === 404) return null;
    throw error;
  }
}

async function fetchReleases(
  client: Octokit,
  owner: string,
  repo: string,
): Promise<ReleaseInfo[]> {
  const releases = await client.paginate(client.rest.repos.listReleases, {
    owner,
    repo,
    per_page: 100,
  });
  return releases.map((release) => ({
    tagName: release.tag_name,
    name: release.name ?? null,
    url: release.html_url,
    publishedAt: release.published_at ?? null,
    prerelease: release.prerelease,
  }));
}

async function fetchOpenPullRequests(
  client: Octokit,
  owner: string,
  repo: string,
): Promise<PullRequestInfo[]> {
  const pulls = await client.paginate(client.rest.pulls.list, {
    owner,
    repo,
    state: "open",
    per_page: 100,
  });
  return pulls.map((pull) => ({
    number: pull.number,
    title: pull.title,
    url: pull.html_url,
    createdAt: pull.created_at,
  }));
}

/**
 * Fetches the selection-phase fields (docs/DATA_MODEL.md) for one
 * repository: languages, README (rendered, or null if absent), releases,
 * and open pull requests. A missing README is not an error (fetchReadme
 * handles its own 404); any other failure fails the whole detail fetch,
 * since a partial detail page would be a silent, dishonest degradation.
 */
export async function getRepositoryDetail(
  client: Octokit,
  owner: string,
  repo: string,
): Promise<FetchRepositoryDetailResult> {
  try {
    const [languages, readme, releases, openPullRequests] = await Promise.all([
      fetchLanguages(client, owner, repo),
      fetchReadme(client, owner, repo),
      fetchReleases(client, owner, repo),
      fetchOpenPullRequests(client, owner, repo),
    ]);
    return {
      state: "success",
      detail: { languages, readme, releases, openPullRequests },
    };
  } catch (error) {
    const { reason, message } = classifyGithubError(error);
    return { state: "error", reason, message };
  }
}
