import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  STAR_TONES,
  UNKNOWN_LANGUAGE_TONE,
  activityBrightness,
  isRecentlyActive,
  starTone,
} from "./star-colors.ts";

describe("starTone", () => {
  it("is deterministic for the same language", () => {
    assert.equal(starTone("TypeScript"), starTone("TypeScript"));
    assert.equal(starTone("Zig"), starTone("Zig"));
  });

  it("returns the neutral tone for a null language", () => {
    assert.equal(starTone(null), UNKNOWN_LANGUAGE_TONE);
  });

  it("always returns a tone from the fixed design-pass set", () => {
    const known: string[] = [...STAR_TONES, UNKNOWN_LANGUAGE_TONE];
    for (const language of [
      "TypeScript",
      "JavaScript",
      "Python",
      "Zig",
      "COBOL",
      "Brainfuck",
      null,
    ]) {
      assert.ok(known.includes(starTone(language)));
    }
  });
});

describe("activityBrightness", () => {
  const now = new Date("2026-07-18T00:00:00Z");

  it("maps pushedAt recency onto the documented static tiers", () => {
    assert.equal(activityBrightness("2026-07-10T00:00:00Z", now), 1);
    assert.equal(activityBrightness("2026-03-01T00:00:00Z", now), 0.82);
    assert.equal(activityBrightness("2025-06-01T00:00:00Z", now), 0.62);
    assert.equal(activityBrightness("2020-01-01T00:00:00Z", now), 0.45);
  });

  it("marks only the ≤30-day tier as pulsing", () => {
    assert.equal(isRecentlyActive("2026-07-10T00:00:00Z", now), true);
    assert.equal(isRecentlyActive("2026-03-01T00:00:00Z", now), false);
  });
});
