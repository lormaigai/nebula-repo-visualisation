import { RequestError } from "@octokit/request-error";
import type { GithubErrorReason } from "./types.ts";

/**
 * Classifies a failure from the GitHub API into one of three honest states
 * (docs/ARCHITECTURE.md): rate-limit failures are detected specifically
 * rather than treated as a generic error.
 */
export function classifyGithubError(error: unknown): {
  reason: GithubErrorReason;
  message: string;
} {
  if (!(error instanceof RequestError)) {
    return {
      reason: "network",
      message: error instanceof Error ? error.message : "Unknown error",
    };
  }

  if (error.status === 429) {
    return { reason: "rate-limit", message: error.message };
  }

  if (error.status === 403) {
    const headers = error.response?.headers ?? {};
    // Primary rate limit: `x-ratelimit-remaining: 0`. Secondary/abuse-detection
    // rate limits don't carry that header but do carry `retry-after`, per
    // GitHub's docs — both must be classified as rate-limit, not a generic
    // API error, to satisfy "rate-limit responses are detected specifically".
    if (
      headers["x-ratelimit-remaining"] === "0" ||
      headers["retry-after"] !== undefined
    ) {
      return { reason: "rate-limit", message: error.message };
    }
  }

  // @octokit/request's fetch wrapper throws a RequestError with no `response`
  // when the underlying fetch() call itself fails (e.g. DNS/network failure),
  // vs. a `response` being present for any error GitHub actually responded to.
  if (!error.response) {
    return { reason: "network", message: error.message };
  }

  return { reason: "api", message: error.message };
}
