import type { Endpoints } from "@octokit/types";
import type {
  GithubRepositoryFields,
  NormalizedRepository,
  ProjectStatus,
  RepoOverride,
  SiteConfig,
} from "./types.ts";

export type RawRepository =
  Endpoints["GET /users/{username}/repos"]["response"]["data"][number];

const DORMANT_AFTER_MONTHS = 18;
const COMET_WITHIN_MS = 90 * 24 * 60 * 60 * 1000; // 90 days

export function toGithubRepositoryFields(
  raw: RawRepository,
): GithubRepositoryFields {
  return {
    id: raw.id,
    nodeId: raw.node_id,
    name: raw.name,
    fullName: raw.full_name,
    owner: {
      login: raw.owner.login,
      avatarUrl: raw.owner.avatar_url,
    },
    description: raw.description ?? null,
    repositoryUrl: raw.html_url,
    homepageUrl: raw.homepage ?? null,
    createdAt: raw.created_at ?? raw.pushed_at ?? new Date(0).toISOString(),
    updatedAt: raw.updated_at ?? raw.pushed_at ?? new Date(0).toISOString(),
    pushedAt: raw.pushed_at ?? raw.created_at ?? new Date(0).toISOString(),
    primaryLanguage: raw.language ?? null,
    topics: raw.topics ?? [],
    stargazerCount: raw.stargazers_count ?? 0,
    forkCount: raw.forks_count ?? 0,
    repositorySize: raw.size ?? 0,
    archived: raw.archived ?? false,
    fork: raw.fork ?? false,
    defaultBranch: raw.default_branch ?? "main",
    visibility: raw.visibility ?? (raw.private ? "private" : "public"),
    license: raw.license?.spdx_id ?? raw.license?.key ?? null,
    openIssueCount: raw.open_issues_count ?? 0,
  };
}

function isValidHttpUrl(value: string | null | undefined): value is string {
  if (!value) return false;
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

function resolveCategory(
  fields: GithubRepositoryFields,
  override: RepoOverride | undefined,
  siteConfig: SiteConfig,
): string {
  if (override?.category) return override.category;

  for (const topic of fields.topics) {
    const mapped = siteConfig.topicCategoryMap[topic];
    if (mapped) return mapped;
  }

  if (fields.primaryLanguage) return fields.primaryLanguage;

  return "uncharted";
}

function defaultProjectStatus(
  fields: GithubRepositoryFields,
  now: Date,
): ProjectStatus {
  if (fields.archived) return "archived";
  const dormancyCutoff = new Date(now);
  dormancyCutoff.setMonth(dormancyCutoff.getMonth() - DORMANT_AFTER_MONTHS);
  if (new Date(fields.pushedAt).getTime() < dormancyCutoff.getTime())
    return "dormant";
  return "active";
}

/**
 * Merges GitHub-derived fields with the author's override (if any) and
 * computes every derived field in docs/DATA_MODEL.md. Pure and
 * deterministic given the same inputs and `now`.
 */
export function normalizeRepository(
  raw: RawRepository,
  override: RepoOverride | undefined,
  siteConfig: SiteConfig,
  now: Date,
): NormalizedRepository {
  const fields = toGithubRepositoryFields(raw);

  const projectStatus =
    override?.projectStatus ?? defaultProjectStatus(fields, now);
  const experimental = override?.experimental ?? false;
  const relationships = override?.relationships ?? [];
  const influencedProjects = override?.influencedProjects ?? [];

  const demoUrl = override?.customDemoUrl ?? fields.homepageUrl;
  const hasLiveDemo = isValidHttpUrl(demoUrl);

  const createdAtMs = new Date(fields.createdAt).getTime();
  const isComet =
    experimental || now.getTime() - createdAtMs <= COMET_WITHIN_MS;

  const isBlackHole = fields.archived && influencedProjects.length > 0;

  return {
    ...fields,
    customTitle: override?.customTitle,
    customSummary: override?.customSummary,
    category: resolveCategory(fields, override, siteConfig),
    projectStatus,
    projectScale: override?.projectScale,
    featured: override?.featured ?? false,
    hidden: override?.hidden ?? false,
    experimental,
    includeFork: override?.includeFork ?? false,
    award: override?.award,
    screenshots: override?.screenshots,
    architectureUrl: override?.architectureUrl,
    documentationUrl: override?.documentationUrl,
    devlogUrl: override?.devlogUrl,
    customDemoUrl: override?.customDemoUrl,
    relationships,
    influencedProjects,
    visualVariant: override?.visualVariant,
    manualOrder: override?.manualOrder,
    hasLiveDemo,
    isComet,
    isBlackHole,
  };
}
