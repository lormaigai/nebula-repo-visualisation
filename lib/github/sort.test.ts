import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { normalizeRepository } from "./normalize.ts";
import { sortRepositories } from "./sort.ts";
import { makeRawRepository, testSiteConfig } from "./test-fixtures.ts";

const NOW = new Date("2026-07-18T00:00:00Z");

describe("sortRepositories — stable ordering (manualOrder, then createdAt, then id)", () => {
  it("orders by manualOrder first when set on any repository", () => {
    const a = normalizeRepository(
      makeRawRepository({ id: 1, created_at: "2024-03-01T00:00:00Z" }),
      { manualOrder: 2 },
      testSiteConfig,
      NOW,
    );
    const b = normalizeRepository(
      makeRawRepository({ id: 2, created_at: "2024-01-01T00:00:00Z" }),
      { manualOrder: 1 },
      testSiteConfig,
      NOW,
    );
    const sorted = sortRepositories([a, b]);
    assert.deepEqual(
      sorted.map((r) => r.id),
      [2, 1],
    );
  });

  it("repositories without manualOrder sort after those with it", () => {
    const withOrder = normalizeRepository(
      makeRawRepository({ id: 1, created_at: "2024-06-01T00:00:00Z" }),
      { manualOrder: 5 },
      testSiteConfig,
      NOW,
    );
    const withoutOrder = normalizeRepository(
      makeRawRepository({ id: 2, created_at: "2024-01-01T00:00:00Z" }),
      undefined,
      testSiteConfig,
      NOW,
    );
    const sorted = sortRepositories([withoutOrder, withOrder]);
    assert.deepEqual(
      sorted.map((r) => r.id),
      [1, 2],
    );
  });

  it("falls back to createdAt when neither repository has manualOrder", () => {
    const older = normalizeRepository(
      makeRawRepository({ id: 2, created_at: "2024-01-01T00:00:00Z" }),
      undefined,
      testSiteConfig,
      NOW,
    );
    const newer = normalizeRepository(
      makeRawRepository({ id: 1, created_at: "2024-06-01T00:00:00Z" }),
      undefined,
      testSiteConfig,
      NOW,
    );
    const sorted = sortRepositories([newer, older]);
    assert.deepEqual(
      sorted.map((r) => r.id),
      [2, 1],
    );
  });

  it("falls back to id when createdAt ties", () => {
    const sameDate = "2024-01-01T00:00:00Z";
    const higherId = normalizeRepository(
      makeRawRepository({ id: 5, created_at: sameDate }),
      undefined,
      testSiteConfig,
      NOW,
    );
    const lowerId = normalizeRepository(
      makeRawRepository({ id: 3, created_at: sameDate }),
      undefined,
      testSiteConfig,
      NOW,
    );
    const sorted = sortRepositories([higherId, lowerId]);
    assert.deepEqual(
      sorted.map((r) => r.id),
      [3, 5],
    );
  });

  it("does not mutate the input array", () => {
    const a = normalizeRepository(
      makeRawRepository({ id: 2 }),
      undefined,
      testSiteConfig,
      NOW,
    );
    const b = normalizeRepository(
      makeRawRepository({ id: 1 }),
      undefined,
      testSiteConfig,
      NOW,
    );
    const input = [a, b];
    sortRepositories(input);
    assert.deepEqual(
      input.map((r) => r.id),
      [2, 1],
    );
  });

  it("produces identical output across repeated runs on the same input (determinism)", () => {
    const a = normalizeRepository(
      makeRawRepository({ id: 2 }),
      undefined,
      testSiteConfig,
      NOW,
    );
    const b = normalizeRepository(
      makeRawRepository({ id: 1 }),
      undefined,
      testSiteConfig,
      NOW,
    );
    const first = sortRepositories([a, b]).map((r) => r.id);
    const second = sortRepositories([a, b]).map((r) => r.id);
    assert.deepEqual(first, second);
  });
});
