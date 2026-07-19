/**
 * Types for Nebula's GitHub data pipeline, matching the field list in
 * docs/DATA_MODEL.md exactly. Do not add fields here without updating
 * that doc in the same change (per CLAUDE.md).
 */

export type ProjectStatus = "active" | "dormant" | "archived" | "experimental";

export interface RepositoryOwner {
  login: string;
  avatarUrl: string;
}

/** List-phase fields, sourced from a single paginated GET /users/{user}/repos series. */
export interface GithubRepositoryFields {
  id: number;
  nodeId: string;
  name: string;
  fullName: string;
  owner: RepositoryOwner;
  description: string | null;
  repositoryUrl: string;
  homepageUrl: string | null;
  createdAt: string;
  updatedAt: string;
  pushedAt: string;
  primaryLanguage: string | null;
  topics: string[];
  stargazerCount: number;
  forkCount: number;
  repositorySize: number;
  archived: boolean;
  fork: boolean;
  defaultBranch: string;
  visibility: string;
  license: string | null;
  /** GitHub's open_issues_count. Includes open PRs — never treat as a pure issue count. */
  openIssueCount: number;
}

export interface ScreenshotOverride {
  url: string;
  alt: string;
}

/** Author-curated fields from data/overrides.ts. All optional as authored. */
export interface RepoOverride {
  customTitle?: string;
  customSummary?: string;
  category?: string;
  projectStatus?: ProjectStatus;
  projectScale?: number;
  featured?: boolean;
  hidden?: boolean;
  experimental?: boolean;
  includeFork?: boolean;
  award?: string;
  screenshots?: ScreenshotOverride[];
  architectureUrl?: string;
  documentationUrl?: string;
  devlogUrl?: string;
  customDemoUrl?: string;
  relationships?: string[];
  influencedProjects?: string[];
  visualVariant?: string;
  manualOrder?: number;
}

/** GitHub-derived fields plus resolved overrides and computed derived fields. */
export interface NormalizedRepository extends GithubRepositoryFields {
  customTitle?: string;
  customSummary?: string;
  category: string;
  projectStatus: ProjectStatus;
  projectScale?: number;
  featured: boolean;
  hidden: boolean;
  experimental: boolean;
  includeFork: boolean;
  award?: string;
  screenshots?: ScreenshotOverride[];
  architectureUrl?: string;
  documentationUrl?: string;
  devlogUrl?: string;
  customDemoUrl?: string;
  relationships: string[];
  influencedProjects: string[];
  visualVariant?: string;
  manualOrder?: number;
  /** customDemoUrl ?? homepageUrl present and a valid http(s) URL. */
  hasLiveDemo: boolean;
  /** experimental override true OR createdAt within 90 days. */
  isComet: boolean;
  /** raw GitHub archived flag AND a non-empty influencedProjects override. */
  isBlackHole: boolean;
}

export interface SiteConfig {
  ownerLogin: string;
  displayName: string;
  introCopy: string;
  /** First matching topic (in a repo's topics list) maps to this category. */
  topicCategoryMap: Record<string, string>;
}

export type GithubErrorReason = "rate-limit" | "network" | "api";

export type FetchRepositoriesResult =
  | { state: "success"; repositories: NormalizedRepository[] }
  | { state: "empty" }
  | { state: "error"; reason: GithubErrorReason; message: string };

export interface RenderedReadme {
  raw: string;
  html: string;
}

export interface ReleaseInfo {
  tagName: string;
  name: string | null;
  url: string;
  publishedAt: string | null;
  prerelease: boolean;
}

export interface PullRequestInfo {
  number: number;
  title: string;
  url: string;
  createdAt: string;
}

/** Selection-phase fields (docs/DATA_MODEL.md) — fetched only for one repository at a time. */
export interface RepositoryDetail {
  /** Per-language byte counts, e.g. { TypeScript: 12345, CSS: 678 }. */
  languages: Record<string, number>;
  readme: RenderedReadme | null;
  releases: ReleaseInfo[];
  openPullRequests: PullRequestInfo[];
}

export type FetchRepositoryDetailResult =
  | { state: "success"; detail: RepositoryDetail }
  | { state: "error"; reason: GithubErrorReason; message: string };
