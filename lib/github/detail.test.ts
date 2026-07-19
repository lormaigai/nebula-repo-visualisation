import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createGithubClient } from "./client.ts";
import { getRepositoryDetail } from "./detail.ts";

interface MockRoutes {
  languages?: { status: number; body: unknown };
  readme?: { status: number; body: unknown };
  releases?: { status: number; body: unknown };
  pulls?: { status: number; body: unknown };
}

function makeRoutedFetch(routes: MockRoutes): typeof fetch {
  return async (input) => {
    const url = new URL(String(input));
    const path = url.pathname;
    let route: MockRoutes[keyof MockRoutes] | undefined;
    if (path.endsWith("/languages")) route = routes.languages;
    else if (path.endsWith("/readme")) route = routes.readme;
    else if (path.endsWith("/releases")) route = routes.releases;
    else if (path.endsWith("/pulls")) route = routes.pulls;

    if (!route) {
      return new Response(JSON.stringify({ message: "Not Found" }), {
        status: 404,
        headers: { "content-type": "application/json" },
      });
    }
    return new Response(JSON.stringify(route.body), {
      status: route.status,
      headers: { "content-type": "application/json" },
    });
  };
}

const DEFAULT_ROUTES: MockRoutes = {
  languages: { status: 200, body: { TypeScript: 1000, CSS: 200 } },
  readme: { status: 404, body: { message: "Not Found" } },
  releases: { status: 200, body: [] },
  pulls: { status: 200, body: [] },
};

describe("getRepositoryDetail — languages", () => {
  it("returns the raw per-language byte counts", async () => {
    const client = createGithubClient({
      fetchImpl: makeRoutedFetch(DEFAULT_ROUTES),
    });
    const result = await getRepositoryDetail(client, "lormaigai", "repo");
    assert.equal(result.state, "success");
    if (result.state === "success") {
      assert.deepEqual(result.detail.languages, { TypeScript: 1000, CSS: 200 });
    }
  });
});

describe("getRepositoryDetail — readme", () => {
  it("returns null when the repository has no README (404)", async () => {
    const client = createGithubClient({
      fetchImpl: makeRoutedFetch(DEFAULT_ROUTES),
    });
    const result = await getRepositoryDetail(client, "lormaigai", "repo");
    assert.equal(result.state, "success");
    if (result.state === "success") {
      assert.equal(result.detail.readme, null);
    }
  });

  it("decodes and renders the README when present", async () => {
    const markdown = "# Hello\n\nWorld";
    const content = Buffer.from(markdown, "utf-8").toString("base64");
    const routes: MockRoutes = {
      ...DEFAULT_ROUTES,
      readme: { status: 200, body: { content, encoding: "base64" } },
    };
    const client = createGithubClient({ fetchImpl: makeRoutedFetch(routes) });
    const result = await getRepositoryDetail(client, "lormaigai", "repo");
    assert.equal(result.state, "success");
    if (result.state === "success") {
      assert.equal(result.detail.readme?.raw, markdown);
      assert.match(result.detail.readme?.html ?? "", /<h2>Hello<\/h2>/);
    }
  });
});

describe("getRepositoryDetail — releases", () => {
  it("maps release fields", async () => {
    const routes: MockRoutes = {
      ...DEFAULT_ROUTES,
      releases: {
        status: 200,
        body: [
          {
            tag_name: "v1.0.0",
            name: "First release",
            html_url: "https://github.com/lormaigai/repo/releases/tag/v1.0.0",
            published_at: "2026-01-01T00:00:00Z",
            prerelease: false,
          },
        ],
      },
    };
    const client = createGithubClient({ fetchImpl: makeRoutedFetch(routes) });
    const result = await getRepositoryDetail(client, "lormaigai", "repo");
    assert.equal(result.state, "success");
    if (result.state === "success") {
      assert.deepEqual(result.detail.releases, [
        {
          tagName: "v1.0.0",
          name: "First release",
          url: "https://github.com/lormaigai/repo/releases/tag/v1.0.0",
          publishedAt: "2026-01-01T00:00:00Z",
          prerelease: false,
        },
      ]);
    }
  });
});

describe("getRepositoryDetail — open pull requests", () => {
  it("maps pull request fields", async () => {
    const routes: MockRoutes = {
      ...DEFAULT_ROUTES,
      pulls: {
        status: 200,
        body: [
          {
            number: 42,
            title: "Fix the thing",
            html_url: "https://github.com/lormaigai/repo/pull/42",
            created_at: "2026-02-01T00:00:00Z",
          },
        ],
      },
    };
    const client = createGithubClient({ fetchImpl: makeRoutedFetch(routes) });
    const result = await getRepositoryDetail(client, "lormaigai", "repo");
    assert.equal(result.state, "success");
    if (result.state === "success") {
      assert.deepEqual(result.detail.openPullRequests, [
        {
          number: 42,
          title: "Fix the thing",
          url: "https://github.com/lormaigai/repo/pull/42",
          createdAt: "2026-02-01T00:00:00Z",
        },
      ]);
    }
  });
});

describe("getRepositoryDetail — error propagation", () => {
  it("classifies a rate-limit failure on any sub-fetch as reason 'rate-limit'", async () => {
    const routes: MockRoutes = {
      ...DEFAULT_ROUTES,
      languages: { status: 403, body: { message: "API rate limit exceeded" } },
    };
    const fetchImpl: typeof fetch = async (input) => {
      const url = new URL(String(input));
      if (url.pathname.endsWith("/languages")) {
        return new Response(JSON.stringify(routes.languages?.body), {
          status: 403,
          headers: {
            "content-type": "application/json",
            "x-ratelimit-remaining": "0",
          },
        });
      }
      return makeRoutedFetch(routes)(input);
    };
    const client = createGithubClient({ fetchImpl });
    const result = await getRepositoryDetail(client, "lormaigai", "repo");
    assert.equal(result.state, "error");
    if (result.state === "error") assert.equal(result.reason, "rate-limit");
  });

  it("does not fail the whole detail fetch when only the README is missing", async () => {
    const client = createGithubClient({
      fetchImpl: makeRoutedFetch(DEFAULT_ROUTES),
    });
    const result = await getRepositoryDetail(client, "lormaigai", "repo");
    assert.equal(result.state, "success");
  });
});
