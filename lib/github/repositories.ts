import type { Octokit } from "octokit";
import { createGithubClient } from "./client.ts";
import { classifyGithubError } from "./errors.ts";
import { shouldIncludeRepository } from "./filter.ts";
import { normalizeRepository, type RawRepository } from "./normalize.ts";
import { sortRepositories } from "./sort.ts";
import type {
  FetchRepositoriesResult,
  RepoOverride,
  SiteConfig,
} from "./types.ts";

const PAGE_SIZE = 100;

interface GetRepositoriesOptions {
  /** Injectable for tests; defaults to a fresh server-side client. */
  client?: Octokit;
  overrides: Record<string, RepoOverride>;
  siteConfig: SiteConfig;
  /** Injectable for deterministic tests; defaults to the current time. */
  now?: Date;
}

/**
 * Fetches every public repository for the configured owner as one paginated
 * call series, merges local overrides, computes derived fields, and applies
 * the fork/hidden policy. Returns one of three honest states — never a
 * silent empty-looking success on failure (docs/ARCHITECTURE.md).
 */
export async function getRepositories(
  options: GetRepositoriesOptions,
): Promise<FetchRepositoriesResult> {
  const client = options.client ?? createGithubClient();
  const now = options.now ?? new Date();

  let rawRepositories: RawRepository[];
  try {
    rawRepositories = await client.paginate(client.rest.repos.listForUser, {
      username: options.siteConfig.ownerLogin,
      type: "owner",
      per_page: PAGE_SIZE,
    });
  } catch (error) {
    const { reason, message } = classifyGithubError(error);
    return { state: "error", reason, message };
  }

  warnUnmatchedOverrides(options.overrides, rawRepositories);

  const normalized = rawRepositories.map((raw) =>
    normalizeRepository(
      raw,
      options.overrides[raw.full_name],
      options.siteConfig,
      now,
    ),
  );

  const included = normalized.filter(shouldIncludeRepository);

  if (included.length === 0) {
    return { state: "empty" };
  }

  return { state: "success", repositories: sortRepositories(included) };
}

function warnUnmatchedOverrides(
  overrides: Record<string, RepoOverride>,
  rawRepositories: RawRepository[],
): void {
  const fetchedFullNames = new Set(
    rawRepositories.map((repo) => repo.full_name),
  );
  for (const fullName of Object.keys(overrides)) {
    if (!fetchedFullNames.has(fullName)) {
      console.warn(
        `[nebula] Override for "${fullName}" in data/overrides.ts matches no fetched repository — check for a typo, or a renamed/deleted/private repository.`,
      );
    }
  }
}
