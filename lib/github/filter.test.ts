import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { shouldIncludeRepository } from "./filter.ts";
import { normalizeRepository } from "./normalize.ts";
import { makeRawRepository, testSiteConfig } from "./test-fixtures.ts";

const NOW = new Date("2026-07-18T00:00:00Z");

describe("shouldIncludeRepository — fork policy (D012)", () => {
  it("excludes a fork by default", () => {
    const raw = makeRawRepository({ fork: true });
    const repo = normalizeRepository(raw, undefined, testSiteConfig, NOW);
    assert.equal(shouldIncludeRepository(repo), false);
  });

  it("includes a fork when includeFork override is true", () => {
    const raw = makeRawRepository({ fork: true });
    const repo = normalizeRepository(
      raw,
      { includeFork: true },
      testSiteConfig,
      NOW,
    );
    assert.equal(shouldIncludeRepository(repo), true);
  });

  it("includes a non-fork repository", () => {
    const raw = makeRawRepository({ fork: false });
    const repo = normalizeRepository(raw, undefined, testSiteConfig, NOW);
    assert.equal(shouldIncludeRepository(repo), true);
  });
});

describe("shouldIncludeRepository — hidden override", () => {
  it("excludes a repository with hidden: true", () => {
    const raw = makeRawRepository();
    const repo = normalizeRepository(
      raw,
      { hidden: true },
      testSiteConfig,
      NOW,
    );
    assert.equal(shouldIncludeRepository(repo), false);
  });
});

describe("shouldIncludeRepository — .github repository", () => {
  it("always excludes the special .github repository", () => {
    const raw = makeRawRepository({
      name: ".github",
      full_name: "lormaigai/.github",
    });
    const repo = normalizeRepository(raw, undefined, testSiteConfig, NOW);
    assert.equal(shouldIncludeRepository(repo), false);
  });
});
