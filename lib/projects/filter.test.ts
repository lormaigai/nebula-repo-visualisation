import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeRepository } from "../github/normalize.ts";
import { makeRawRepository, testSiteConfig } from "../github/test-fixtures.ts";
import type { RepoOverride } from "../github/types.ts";
import {
  EMPTY_FILTERS,
  groupByYear,
  matchesFilters,
  uniqueCategories,
  uniqueLanguages,
} from "./filter.ts";

const NOW = new Date("2026-07-18T00:00:00Z");

function repo(
  rawOverrides: Parameters<typeof makeRawRepository>[0] = {},
  override?: RepoOverride,
) {
  return normalizeRepository(
    makeRawRepository(rawOverrides),
    override,
    testSiteConfig,
    NOW,
  );
}

describe("matchesFilters — search", () => {
  it("matches on name when search text is present", () => {
    const r = repo({
      name: "dashboard-app",
      full_name: "lormaigai/dashboard-app",
    });
    assert.equal(
      matchesFilters(r, { ...EMPTY_FILTERS, search: "dashboard" }),
      true,
    );
  });

  it("matches on description", () => {
    const r = repo({ description: "A tool for tracking expenses" });
    assert.equal(
      matchesFilters(r, { ...EMPTY_FILTERS, search: "expenses" }),
      true,
    );
  });

  it("matches on topics", () => {
    const r = repo({ topics: ["machine-learning"] });
    assert.equal(
      matchesFilters(r, { ...EMPTY_FILTERS, search: "machine" }),
      true,
    );
  });

  it("is case-insensitive", () => {
    const r = repo({
      name: "DashboardApp",
      full_name: "lormaigai/DashboardApp",
    });
    assert.equal(
      matchesFilters(r, { ...EMPTY_FILTERS, search: "dashboardapp" }),
      true,
    );
  });

  it("excludes non-matching repositories", () => {
    const r = repo({ name: "unrelated", description: "nothing relevant" });
    assert.equal(
      matchesFilters(r, { ...EMPTY_FILTERS, search: "expenses" }),
      false,
    );
  });
});

describe("matchesFilters — language/category/status", () => {
  it("filters by exact language match", () => {
    const r = repo({ language: "Rust" });
    assert.equal(
      matchesFilters(r, { ...EMPTY_FILTERS, language: "Rust" }),
      true,
    );
    assert.equal(
      matchesFilters(r, { ...EMPTY_FILTERS, language: "Go" }),
      false,
    );
  });

  it("filters by category", () => {
    const r = repo({}, { category: "Tools" });
    assert.equal(
      matchesFilters(r, { ...EMPTY_FILTERS, category: "Tools" }),
      true,
    );
    assert.equal(
      matchesFilters(r, { ...EMPTY_FILTERS, category: "Games" }),
      false,
    );
  });

  it("filters by status", () => {
    const r = repo({}, { projectStatus: "experimental" });
    assert.equal(
      matchesFilters(r, { ...EMPTY_FILTERS, status: "experimental" }),
      true,
    );
    assert.equal(
      matchesFilters(r, { ...EMPTY_FILTERS, status: "active" }),
      false,
    );
  });
});

describe("matchesFilters — hasLiveDemo/featured", () => {
  it("requires hasLiveDemo when the filter is set", () => {
    const withDemo = repo({ homepage: "https://example.com" });
    const withoutDemo = repo({ homepage: null });
    assert.equal(
      matchesFilters(withDemo, { ...EMPTY_FILTERS, hasLiveDemo: true }),
      true,
    );
    assert.equal(
      matchesFilters(withoutDemo, { ...EMPTY_FILTERS, hasLiveDemo: true }),
      false,
    );
  });

  it("requires featured when the filter is set", () => {
    const featured = repo({}, { featured: true });
    const notFeatured = repo({}, { featured: false });
    assert.equal(
      matchesFilters(featured, { ...EMPTY_FILTERS, featured: true }),
      true,
    );
    assert.equal(
      matchesFilters(notFeatured, { ...EMPTY_FILTERS, featured: true }),
      false,
    );
  });
});

describe("matchesFilters — combined filters (AND semantics)", () => {
  it("requires every active filter to match", () => {
    const r = repo({ language: "Rust" }, { category: "Tools" });
    assert.equal(
      matchesFilters(r, {
        ...EMPTY_FILTERS,
        language: "Rust",
        category: "Tools",
      }),
      true,
    );
    assert.equal(
      matchesFilters(r, {
        ...EMPTY_FILTERS,
        language: "Rust",
        category: "Games",
      }),
      false,
    );
  });
});

describe("groupByYear", () => {
  it("groups repositories by creation year, newest year first", () => {
    const older = repo({ id: 1, created_at: "2023-05-01T00:00:00Z" });
    const newer = repo({ id: 2, created_at: "2025-01-01T00:00:00Z" });
    const groups = groupByYear([older, newer]);
    assert.deepEqual(
      groups.map((g) => g.year),
      [2025, 2023],
    );
  });

  it("orders repositories within a year newest-first", () => {
    const early = repo({ id: 1, created_at: "2025-01-01T00:00:00Z" });
    const late = repo({ id: 2, created_at: "2025-06-01T00:00:00Z" });
    const groups = groupByYear([early, late]);
    assert.equal(groups.length, 1);
    assert.deepEqual(
      groups[0]?.repositories.map((r) => r.id),
      [2, 1],
    );
  });
});

describe("uniqueLanguages / uniqueCategories", () => {
  it("returns distinct, sorted languages, ignoring repos with no language", () => {
    const a = repo({ id: 1, language: "TypeScript" });
    const b = repo({ id: 2, language: "Rust" });
    const c = repo({ id: 3, language: null });
    const d = repo({ id: 4, language: "TypeScript" });
    assert.deepEqual(uniqueLanguages([a, b, c, d]), ["Rust", "TypeScript"]);
  });

  it("returns distinct, sorted categories", () => {
    const a = repo({ id: 1 }, { category: "Tools" });
    const b = repo({ id: 2 }, { category: "Games" });
    const c = repo({ id: 3 }, { category: "Tools" });
    assert.deepEqual(uniqueCategories([a, b, c]), ["Games", "Tools"]);
  });
});
