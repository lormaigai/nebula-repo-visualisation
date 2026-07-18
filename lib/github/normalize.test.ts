import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeRepository } from "./normalize.ts";
import { makeRawRepository, testSiteConfig } from "./test-fixtures.ts";
import type { RepoOverride } from "./types.ts";

const NOW = new Date("2026-07-18T00:00:00Z");

describe("normalizeRepository — category fallback chain", () => {
  it("uses the override category when set", () => {
    const raw = makeRawRepository({ topics: ["web-app"], language: "Go" });
    const override: RepoOverride = { category: "Curated Category" };
    const result = normalizeRepository(raw, override, testSiteConfig, NOW);
    assert.equal(result.category, "Curated Category");
  });

  it("falls back to the curated topic map when no override category is set", () => {
    const raw = makeRawRepository({
      topics: ["unrelated", "web-app"],
      language: "Go",
    });
    const result = normalizeRepository(raw, undefined, testSiteConfig, NOW);
    assert.equal(result.category, "Web Applications");
  });

  it("falls back to primaryLanguage when no topic matches", () => {
    const raw = makeRawRepository({
      topics: ["unmatched-topic"],
      language: "Rust",
    });
    const result = normalizeRepository(raw, undefined, testSiteConfig, NOW);
    assert.equal(result.category, "Rust");
  });

  it("falls back to 'uncharted' when there is no override, topic match, or language", () => {
    const raw = makeRawRepository({ topics: [], language: null });
    const result = normalizeRepository(raw, undefined, testSiteConfig, NOW);
    assert.equal(result.category, "uncharted");
  });
});

describe("normalizeRepository — projectStatus default", () => {
  it("defaults to archived when the GitHub archived flag is true", () => {
    const raw = makeRawRepository({
      archived: true,
      pushed_at: NOW.toISOString(),
    });
    const result = normalizeRepository(raw, undefined, testSiteConfig, NOW);
    assert.equal(result.projectStatus, "archived");
  });

  it("defaults to dormant when pushedAt is more than 18 months before now", () => {
    const twentyMonthsAgo = new Date(NOW);
    twentyMonthsAgo.setMonth(twentyMonthsAgo.getMonth() - 20);
    const raw = makeRawRepository({
      archived: false,
      pushed_at: twentyMonthsAgo.toISOString(),
    });
    const result = normalizeRepository(raw, undefined, testSiteConfig, NOW);
    assert.equal(result.projectStatus, "dormant");
  });

  it("defaults to active when pushedAt is recent", () => {
    const raw = makeRawRepository({
      archived: false,
      pushed_at: NOW.toISOString(),
    });
    const result = normalizeRepository(raw, undefined, testSiteConfig, NOW);
    assert.equal(result.projectStatus, "active");
  });

  it("an override projectStatus takes precedence over the derived default", () => {
    const raw = makeRawRepository({ archived: true });
    const override: RepoOverride = { projectStatus: "active" };
    const result = normalizeRepository(raw, override, testSiteConfig, NOW);
    assert.equal(result.projectStatus, "active");
  });
});

describe("normalizeRepository — hasLiveDemo", () => {
  it("is true when homepageUrl is a valid http(s) URL", () => {
    const raw = makeRawRepository({ homepage: "https://example.com" });
    const result = normalizeRepository(raw, undefined, testSiteConfig, NOW);
    assert.equal(result.hasLiveDemo, true);
  });

  it("customDemoUrl override takes precedence over homepageUrl", () => {
    const raw = makeRawRepository({ homepage: "https://example.com" });
    const override: RepoOverride = {
      customDemoUrl: "https://demo.example.com",
    };
    const result = normalizeRepository(raw, override, testSiteConfig, NOW);
    assert.equal(result.hasLiveDemo, true);
    assert.equal(result.customDemoUrl, "https://demo.example.com");
  });

  it("is false when homepageUrl is missing", () => {
    const raw = makeRawRepository({ homepage: null });
    const result = normalizeRepository(raw, undefined, testSiteConfig, NOW);
    assert.equal(result.hasLiveDemo, false);
  });

  it("is false when homepageUrl is malformed (not a valid http(s) URL)", () => {
    const raw = makeRawRepository({ homepage: "not a url" });
    const result = normalizeRepository(raw, undefined, testSiteConfig, NOW);
    assert.equal(result.hasLiveDemo, false);
  });

  it("is false when homepageUrl uses a non-http(s) protocol", () => {
    const raw = makeRawRepository({ homepage: "ftp://example.com" });
    const result = normalizeRepository(raw, undefined, testSiteConfig, NOW);
    assert.equal(result.hasLiveDemo, false);
  });
});

describe("normalizeRepository — comet eligibility", () => {
  it("is a comet when the experimental override is true, regardless of age", () => {
    const raw = makeRawRepository({ created_at: "2020-01-01T00:00:00Z" });
    const override: RepoOverride = { experimental: true };
    const result = normalizeRepository(raw, override, testSiteConfig, NOW);
    assert.equal(result.isComet, true);
  });

  it("is a comet when createdAt is within 90 days of now", () => {
    const raw = makeRawRepository({ created_at: NOW.toISOString() });
    const result = normalizeRepository(raw, undefined, testSiteConfig, NOW);
    assert.equal(result.isComet, true);
  });

  it("is not a comet when createdAt is older than 90 days and not marked experimental", () => {
    const raw = makeRawRepository({ created_at: "2020-01-01T00:00:00Z" });
    const result = normalizeRepository(raw, undefined, testSiteConfig, NOW);
    assert.equal(result.isComet, false);
  });
});

describe("normalizeRepository — black-hole gating (docs/VISUAL_LANGUAGE.md)", () => {
  it("is a black hole when archived AND influencedProjects is non-empty", () => {
    const raw = makeRawRepository({ archived: true });
    const override: RepoOverride = {
      influencedProjects: ["lormaigai/other-repo"],
    };
    const result = normalizeRepository(raw, override, testSiteConfig, NOW);
    assert.equal(result.isBlackHole, true);
  });

  it("negative case: an archived repo with NO influencedProjects override is never a black hole", () => {
    const raw = makeRawRepository({ archived: true });
    const result = normalizeRepository(raw, undefined, testSiteConfig, NOW);
    assert.equal(result.isBlackHole, false);
  });

  it("is not a black hole when influencedProjects is set but the repo is not archived", () => {
    const raw = makeRawRepository({ archived: false });
    const override: RepoOverride = {
      influencedProjects: ["lormaigai/other-repo"],
    };
    const result = normalizeRepository(raw, override, testSiteConfig, NOW);
    assert.equal(result.isBlackHole, false);
  });
});

describe("normalizeRepository — missing/absent data degrades gracefully", () => {
  it("handles a missing description without leaking null/undefined", () => {
    const raw = makeRawRepository({ description: null });
    const result = normalizeRepository(raw, undefined, testSiteConfig, NOW);
    assert.equal(result.description, null);
  });

  it("handles a missing primaryLanguage by falling back to 'uncharted' category", () => {
    const raw = makeRawRepository({ language: null, topics: [] });
    const result = normalizeRepository(raw, undefined, testSiteConfig, NOW);
    assert.equal(result.primaryLanguage, null);
    assert.equal(result.category, "uncharted");
  });

  it("handles zero topics without crashing category resolution", () => {
    const raw = makeRawRepository({ topics: [], language: "Python" });
    const result = normalizeRepository(raw, undefined, testSiteConfig, NOW);
    assert.equal(result.category, "Python");
  });

  it("maps a missing license to null", () => {
    const raw = makeRawRepository({ license: null });
    const result = normalizeRepository(raw, undefined, testSiteConfig, NOW);
    assert.equal(result.license, null);
  });
});
