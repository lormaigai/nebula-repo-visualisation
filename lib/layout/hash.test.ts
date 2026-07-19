import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { fnv1a, mulberry32 } from "./hash.ts";

describe("fnv1a", () => {
  it("is stable across calls for the same input", () => {
    assert.equal(fnv1a("nebula"), fnv1a("nebula"));
  });

  it("matches known FNV-1a reference values", () => {
    // Regression guard: these exact values anchor every seed in the layout.
    // If they ever change, every star in the galaxy moves.
    assert.equal(fnv1a(""), 0x811c9dc5);
    assert.equal(fnv1a("a"), 0xe40c292c);
    assert.equal(fnv1a("foobar"), 0xbf9cf968);
  });

  it("produces different hashes for different inputs", () => {
    assert.notEqual(fnv1a("category:TypeScript"), fnv1a("category:Python"));
    assert.notEqual(fnv1a("star:1"), fnv1a("star:2"));
  });

  it("returns an unsigned 32-bit integer", () => {
    for (const input of ["", "a", "nebula", "category:uncharted"]) {
      const hash = fnv1a(input);
      assert.ok(Number.isInteger(hash));
      assert.ok(hash >= 0 && hash <= 0xffffffff);
    }
  });
});

describe("mulberry32", () => {
  it("produces the same sequence for the same seed", () => {
    const a = mulberry32(12345);
    const b = mulberry32(12345);
    for (let i = 0; i < 20; i++) {
      assert.equal(a(), b());
    }
  });

  it("produces different sequences for different seeds", () => {
    const a = mulberry32(1);
    const b = mulberry32(2);
    const firstA = a();
    const firstB = b();
    assert.notEqual(firstA, firstB);
  });

  it("stays within [0, 1)", () => {
    const rng = mulberry32(fnv1a("range-check"));
    for (let i = 0; i < 1000; i++) {
      const value = rng();
      assert.ok(value >= 0 && value < 1);
    }
  });
});
