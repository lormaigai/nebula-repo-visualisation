import assert from "node:assert/strict";
import { describe, it, mock } from "node:test";
import { createGithubClient } from "./client.ts";
import type { RawRepository } from "./normalize.ts";
import { getRepositories } from "./repositories.ts";
import { makeRawRepository, testSiteConfig } from "./test-fixtures.ts";
import type { RepoOverride } from "./types.ts";

const NOW = new Date("2026-07-18T00:00:00Z");

function makePaginatedFetch(pages: RawRepository[][]) {
  const calls: string[] = [];
  const fetchImpl: typeof fetch = async (input) => {
    const url = new URL(String(input));
    calls.push(url.toString());
    const page = Number(url.searchParams.get("page") ?? "1");
    const items = pages[page - 1] ?? [];
    const hasNext = page < pages.length;
    const headers: Record<string, string> = {
      "content-type": "application/json",
    };
    if (hasNext) {
      const nextUrl = new URL(url.toString());
      nextUrl.searchParams.set("page", String(page + 1));
      headers.link = `<${nextUrl.toString()}>; rel="next"`;
    }
    return new Response(JSON.stringify(items), { status: 200, headers });
  };
  return { calls, fetchImpl };
}

function makeErrorFetch(
  status: number,
  extraHeaders: Record<string, string> = {},
): typeof fetch {
  return async () =>
    new Response(JSON.stringify({ message: "error" }), {
      status,
      headers: { "content-type": "application/json", ...extraHeaders },
    });
}

function makeThrowingFetch(error: Error): typeof fetch {
  return async () => {
    throw error;
  };
}

describe("getRepositories — success and pagination", () => {
  it("walks every page of results, not just the first", async () => {
    const page1 = [
      makeRawRepository({ id: 1, created_at: "2024-01-01T00:00:00Z" }),
    ];
    const page2 = [
      makeRawRepository({ id: 2, created_at: "2024-02-01T00:00:00Z" }),
    ];
    const { fetchImpl, calls } = makePaginatedFetch([page1, page2]);
    const client = createGithubClient({ fetchImpl });

    const result = await getRepositories({
      client,
      overrides: {},
      siteConfig: testSiteConfig,
      now: NOW,
    });

    assert.equal(result.state, "success");
    assert.equal(calls.length, 2, "expected exactly two page requests");
    if (result.state === "success") {
      assert.deepEqual(
        result.repositories.map((r) => r.id),
        [1, 2],
      );
    }
  });

  it("merges an override end-to-end onto the fetched repository", async () => {
    const raw = makeRawRepository({ id: 1, full_name: "lormaigai/repo-1" });
    const { fetchImpl } = makePaginatedFetch([[raw]]);
    const client = createGithubClient({ fetchImpl });
    const overrides: Record<string, RepoOverride> = {
      "lormaigai/repo-1": { featured: true, customTitle: "Curated Title" },
    };

    const result = await getRepositories({
      client,
      overrides,
      siteConfig: testSiteConfig,
      now: NOW,
    });

    assert.equal(result.state, "success");
    if (result.state === "success") {
      assert.equal(result.repositories[0]?.featured, true);
      assert.equal(result.repositories[0]?.customTitle, "Curated Title");
    }
  });
});

describe("getRepositories — three honest states", () => {
  it("returns 'empty' for a genuinely empty account", async () => {
    const { fetchImpl } = makePaginatedFetch([[]]);
    const client = createGithubClient({ fetchImpl });
    const result = await getRepositories({
      client,
      overrides: {},
      siteConfig: testSiteConfig,
      now: NOW,
    });
    assert.equal(result.state, "empty");
  });

  it("returns 'empty' when every fetched repository is filtered out (all forks, no includeFork)", async () => {
    const raw = makeRawRepository({ fork: true });
    const { fetchImpl } = makePaginatedFetch([[raw]]);
    const client = createGithubClient({ fetchImpl });
    const result = await getRepositories({
      client,
      overrides: {},
      siteConfig: testSiteConfig,
      now: NOW,
    });
    assert.equal(result.state, "empty");
  });

  it("returns 'error' with reason 'rate-limit' for a 403 with x-ratelimit-remaining: 0", async () => {
    const fetchImpl = makeErrorFetch(403, { "x-ratelimit-remaining": "0" });
    const client = createGithubClient({ fetchImpl });
    const result = await getRepositories({
      client,
      overrides: {},
      siteConfig: testSiteConfig,
      now: NOW,
    });
    assert.equal(result.state, "error");
    if (result.state === "error") assert.equal(result.reason, "rate-limit");
  });

  it("returns 'error' with reason 'rate-limit' for a 429", async () => {
    const fetchImpl = makeErrorFetch(429);
    const client = createGithubClient({ fetchImpl });
    const result = await getRepositories({
      client,
      overrides: {},
      siteConfig: testSiteConfig,
      now: NOW,
    });
    assert.equal(result.state, "error");
    if (result.state === "error") assert.equal(result.reason, "rate-limit");
  });

  it("returns 'error' with reason 'api' for a generic 500", async () => {
    const fetchImpl = makeErrorFetch(500);
    const client = createGithubClient({ fetchImpl });
    const result = await getRepositories({
      client,
      overrides: {},
      siteConfig: testSiteConfig,
      now: NOW,
    });
    assert.equal(result.state, "error");
    if (result.state === "error") assert.equal(result.reason, "api");
  });

  it("returns 'error' with reason 'network' when the request itself fails", async () => {
    const fetchImpl = makeThrowingFetch(new TypeError("fetch failed"));
    const client = createGithubClient({ fetchImpl });
    const result = await getRepositories({
      client,
      overrides: {},
      siteConfig: testSiteConfig,
      now: NOW,
    });
    assert.equal(result.state, "error");
    if (result.state === "error") assert.equal(result.reason, "network");
  });
});

describe("getRepositories — unmatched override warning", () => {
  it("warns when an override key matches no fetched repository", async () => {
    const raw = makeRawRepository({ full_name: "lormaigai/real-repo" });
    const { fetchImpl } = makePaginatedFetch([[raw]]);
    const client = createGithubClient({ fetchImpl });
    const overrides: Record<string, RepoOverride> = {
      "lormaigai/typo-repo": { featured: true },
    };

    const warnMock = mock.method(console, "warn", () => {});
    try {
      await getRepositories({
        client,
        overrides,
        siteConfig: testSiteConfig,
        now: NOW,
      });
      assert.equal(warnMock.mock.calls.length, 1);
      const [message] = warnMock.mock.calls[0]?.arguments ?? [];
      assert.match(String(message), /lormaigai\/typo-repo/);
    } finally {
      warnMock.mock.restore();
    }
  });

  it("does not warn when every override key matches a fetched repository", async () => {
    const raw = makeRawRepository({ full_name: "lormaigai/real-repo" });
    const { fetchImpl } = makePaginatedFetch([[raw]]);
    const client = createGithubClient({ fetchImpl });
    const overrides: Record<string, RepoOverride> = {
      "lormaigai/real-repo": { featured: true },
    };

    const warnMock = mock.method(console, "warn", () => {});
    try {
      await getRepositories({
        client,
        overrides,
        siteConfig: testSiteConfig,
        now: NOW,
      });
      assert.equal(warnMock.mock.calls.length, 0);
    } finally {
      warnMock.mock.restore();
    }
  });
});

describe("getRepositories — no secret leakage", () => {
  it("never includes the configured token anywhere in the result", async () => {
    const previous = process.env.GITHUB_TOKEN;
    process.env.GITHUB_TOKEN = "super-secret-token-value";
    try {
      const raw = makeRawRepository({ id: 1 });
      const { fetchImpl } = makePaginatedFetch([[raw]]);
      const client = createGithubClient({ fetchImpl });
      const result = await getRepositories({
        client,
        overrides: {},
        siteConfig: testSiteConfig,
        now: NOW,
      });
      assert.ok(!JSON.stringify(result).includes("super-secret-token-value"));
    } finally {
      if (previous === undefined) delete process.env.GITHUB_TOKEN;
      else process.env.GITHUB_TOKEN = previous;
    }
  });
});
