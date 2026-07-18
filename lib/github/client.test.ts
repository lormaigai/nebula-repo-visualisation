import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createGithubClient } from "./client.ts";

function makeCapturingFetch() {
  const calls: { input: unknown; init: RequestInit | undefined }[] = [];
  const fetchImpl: typeof fetch = async (input, init) => {
    calls.push({ input, init });
    return new Response(JSON.stringify({ zen: "test" }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  };
  return { calls, fetchImpl };
}

describe("createGithubClient — revalidation", () => {
  it("attaches next.revalidate to every request via the custom fetch wrapper", async () => {
    const { calls, fetchImpl } = makeCapturingFetch();
    const client = createGithubClient({ revalidateSeconds: 3600, fetchImpl });
    await client.request("GET /zen");
    assert.equal(calls.length, 1);
    const init = calls[0]?.init as
      (RequestInit & { next?: { revalidate?: number } }) | undefined;
    assert.equal(init?.next?.revalidate, 3600);
  });

  it("uses a custom revalidate window when provided", async () => {
    const { calls, fetchImpl } = makeCapturingFetch();
    const client = createGithubClient({ revalidateSeconds: 120, fetchImpl });
    await client.request("GET /zen");
    const init = calls[0]?.init as
      (RequestInit & { next?: { revalidate?: number } }) | undefined;
    assert.equal(init?.next?.revalidate, 120);
  });
});

describe("createGithubClient — server-only token handling", () => {
  it("sends no Authorization header when GITHUB_TOKEN is not configured", async () => {
    const previous = process.env.GITHUB_TOKEN;
    delete process.env.GITHUB_TOKEN;
    try {
      const { calls, fetchImpl } = makeCapturingFetch();
      const client = createGithubClient({ fetchImpl });
      await client.request("GET /zen");
      const headers = calls[0]?.init?.headers as
        Record<string, string> | undefined;
      assert.equal(headers?.authorization, undefined);
    } finally {
      if (previous === undefined) delete process.env.GITHUB_TOKEN;
      else process.env.GITHUB_TOKEN = previous;
    }
  });

  it("sends an Authorization header derived from GITHUB_TOKEN when configured", async () => {
    const previous = process.env.GITHUB_TOKEN;
    process.env.GITHUB_TOKEN = "test-token-value";
    try {
      const { calls, fetchImpl } = makeCapturingFetch();
      const client = createGithubClient({ fetchImpl });
      await client.request("GET /zen");
      const headers = calls[0]?.init?.headers as
        Record<string, string> | undefined;
      assert.match(headers?.authorization ?? "", /test-token-value/);
    } finally {
      if (previous === undefined) delete process.env.GITHUB_TOKEN;
      else process.env.GITHUB_TOKEN = previous;
    }
  });
});
