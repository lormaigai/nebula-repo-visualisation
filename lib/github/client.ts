import { Octokit } from "octokit";

const DEFAULT_REVALIDATE_SECONDS = 3600;

interface CreateGithubClientOptions {
  revalidateSeconds?: number;
  /** Injectable for tests; defaults to the global fetch. */
  fetchImpl?: typeof fetch;
}

/**
 * Octokit builds its own fetch() init object internally and does not pass
 * arbitrary `request` options through to fetch — so Next.js's `next.revalidate`
 * cache option can only be attached via a custom `request.fetch` wrapper, not
 * as a request option.
 */
export function createGithubClient(
  options: CreateGithubClientOptions = {},
): Octokit {
  const revalidateSeconds =
    options.revalidateSeconds ?? DEFAULT_REVALIDATE_SECONDS;
  const fetchImpl = options.fetchImpl ?? fetch;

  const fetchWithRevalidate: typeof fetch = (input, init) => {
    const initWithRevalidate = {
      ...init,
      next: { revalidate: revalidateSeconds },
    } as RequestInit;
    return fetchImpl(input, initWithRevalidate);
  };

  return new Octokit({
    auth: process.env.GITHUB_TOKEN || undefined,
    request: {
      fetch: fetchWithRevalidate,
    },
    // The batteries-included `octokit` package retries 429/5xx up to 3x with
    // backoff by default, which would silently delay and mask the specific
    // rate-limit/error classification this pipeline needs to report honestly
    // (docs/ARCHITECTURE.md). Next.js's hourly revalidation is the retry.
    retry: { enabled: false },
    throttle: { enabled: false },
  });
}
