import { RequestError } from "@octokit/request-error";
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { classifyGithubError } from "./errors.ts";

const dummyRequest = {
  method: "GET",
  url: "https://api.github.com/x",
  headers: {},
} as never;

function makeRequestError(
  status: number,
  headers: Record<string, string> = {},
) {
  return new RequestError("boom", status, {
    request: dummyRequest,
    response: { url: "https://api.github.com/x", status, headers, data: {} },
  });
}

describe("classifyGithubError", () => {
  it("classifies a 429 as rate-limit", () => {
    const result = classifyGithubError(makeRequestError(429));
    assert.equal(result.reason, "rate-limit");
  });

  it("classifies a 403 with x-ratelimit-remaining: 0 as rate-limit", () => {
    const result = classifyGithubError(
      makeRequestError(403, { "x-ratelimit-remaining": "0" }),
    );
    assert.equal(result.reason, "rate-limit");
  });

  it("classifies a 403 WITHOUT x-ratelimit-remaining: 0 or retry-after as a generic api error (not rate-limit)", () => {
    const result = classifyGithubError(
      makeRequestError(403, { "x-ratelimit-remaining": "42" }),
    );
    assert.equal(result.reason, "api");
  });

  it("classifies a 403 with a retry-after header (secondary/abuse-detection rate limit) as rate-limit", () => {
    const result = classifyGithubError(
      makeRequestError(403, { "retry-after": "60" }),
    );
    assert.equal(result.reason, "rate-limit");
  });

  it("classifies a 404 as a generic api error", () => {
    const result = classifyGithubError(makeRequestError(404));
    assert.equal(result.reason, "api");
  });

  it("classifies a 500 with a response as a generic api error", () => {
    const result = classifyGithubError(makeRequestError(500));
    assert.equal(result.reason, "api");
  });

  it("classifies a RequestError with no response (fetch itself failed) as network", () => {
    const error = new RequestError("fetch failed", 500, {
      request: dummyRequest,
    });
    const result = classifyGithubError(error);
    assert.equal(result.reason, "network");
  });

  it("classifies a non-RequestError as network", () => {
    const result = classifyGithubError(new TypeError("fetch failed"));
    assert.equal(result.reason, "network");
  });
});
