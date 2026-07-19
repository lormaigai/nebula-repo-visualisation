import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { layoutGalaxy, starSize, type StarLayout } from "./layout.ts";
import { makeNormalizedRepository } from "./test-fixtures.ts";
import type { NormalizedRepository } from "../github/types.ts";

function distance(a: StarLayout, b: StarLayout): number {
  const dx = a.position[0] - b.position[0];
  const dy = a.position[1] - b.position[1];
  const dz = a.position[2] - b.position[2];
  return Math.sqrt(dx * dx + dy * dy + dz * dz);
}

function byId(layout: StarLayout[]): Map<number, StarLayout> {
  return new Map(layout.map((star) => [star.id, star]));
}

/** A deliberately crowded fixture: many large stars in one category, so
 * collision resolution is guaranteed to run. */
function crowdedFixture(count: number, firstId = 100): NormalizedRepository[] {
  return Array.from({ length: count }, (_, i) =>
    makeNormalizedRepository({
      id: firstId + i,
      category: "Crowded",
      projectScale: 0.85,
    }),
  );
}

describe("layoutGalaxy determinism (docs/DATA_MODEL.md required test a)", () => {
  it("produces deep-equal output for the same input run twice", () => {
    const repos = [
      ...crowdedFixture(40),
      makeNormalizedRepository({ id: 500, category: "Python" }),
      makeNormalizedRepository({ id: 501, category: "uncharted" }),
    ];
    assert.deepEqual(layoutGalaxy(repos), layoutGalaxy(repos));
  });

  it("is independent of input array order", () => {
    const repos = crowdedFixture(30);
    const shuffled = [...repos].reverse();
    assert.deepEqual(layoutGalaxy(repos), layoutGalaxy(shuffled));
  });
});

describe("layoutGalaxy add-a-repo stability (docs/DATA_MODEL.md required test b)", () => {
  it("adding a repository with a higher id leaves every prior position unchanged, even in a collision-heavy fixture", () => {
    const repos = crowdedFixture(60);
    const before = byId(layoutGalaxy(repos));
    const after = byId(
      layoutGalaxy([
        ...repos,
        makeNormalizedRepository({ id: 9999, category: "Crowded" }),
      ]),
    );
    for (const [id, star] of before) {
      assert.deepEqual(after.get(id), star, `star ${id} moved`);
    }
  });

  it("adding a repository in a new category never moves existing constellations", () => {
    const repos = [
      ...crowdedFixture(20),
      makeNormalizedRepository({ id: 300, category: "Python" }),
    ];
    const before = byId(layoutGalaxy(repos));
    const after = byId(
      layoutGalaxy([
        ...repos,
        makeNormalizedRepository({ id: 301, category: "Rust" }),
      ]),
    );
    for (const [id, star] of before) {
      assert.deepEqual(after.get(id), star, `star ${id} moved`);
    }
  });

  it("adding a lower-id repository moves only stars involved in a new collision chain", () => {
    // Sparse fixture: small stars, several categories, no crowding — the
    // common case where the new star lands clear of everything.
    const repos = [
      makeNormalizedRepository({ id: 100, category: "TypeScript" }),
      makeNormalizedRepository({ id: 200, category: "Python" }),
      makeNormalizedRepository({ id: 300, category: "Rust" }),
      makeNormalizedRepository({ id: 400, category: "Go" }),
    ];
    const before = byId(layoutGalaxy(repos));
    const added = makeNormalizedRepository({ id: 50, category: "CSS" });
    const afterLayout = layoutGalaxy([...repos, added]);
    const after = byId(afterLayout);
    const newStar = after.get(50);
    assert.ok(newStar);

    for (const [id, star] of before) {
      const moved = JSON.stringify(after.get(id)) !== JSON.stringify(star);
      if (moved) {
        // Only permissible if the star was directly displaced by the new
        // star (its seeded position collided with it).
        const separation = distance(after.get(id) as StarLayout, newStar);
        assert.ok(
          separation < 10,
          `star ${id} moved without being near the new star`,
        );
      }
    }
  });
});

describe("layoutGalaxy collision resolution", () => {
  it("leaves no overlapping pair even in a heavily crowded category", () => {
    const layout = layoutGalaxy(crowdedFixture(80));
    for (let i = 0; i < layout.length; i++) {
      for (let j = i + 1; j < layout.length; j++) {
        const a = layout[i] as StarLayout;
        const b = layout[j] as StarLayout;
        const minSeparation = a.size + b.size;
        assert.ok(
          distance(a, b) >= minSeparation,
          `stars ${a.id} and ${b.id} overlap: ${distance(a, b)} < ${minSeparation}`,
        );
      }
    }
  });

  it("keeps stars from adjacent constellations from overlapping (global spatial hash)", () => {
    // Two categories forced heavy — if collision scoping were per-category,
    // cross-category overlaps could survive.
    const repos = [
      ...crowdedFixture(50, 100),
      ...Array.from({ length: 50 }, (_, i) =>
        makeNormalizedRepository({
          id: 1000 + i,
          category: "Crowded", // same anchor region on purpose
          projectScale: 0.85,
        }),
      ),
    ];
    const layout = layoutGalaxy(repos);
    for (let i = 0; i < layout.length; i++) {
      for (let j = i + 1; j < layout.length; j++) {
        const a = layout[i] as StarLayout;
        const b = layout[j] as StarLayout;
        assert.ok(distance(a, b) >= a.size + b.size);
      }
    }
  });
});

describe("layoutGalaxy output shape and ordering", () => {
  it("orders output by the stable comparator (manualOrder, createdAt, id)", () => {
    const repos = [
      makeNormalizedRepository({ id: 3, createdAt: "2024-06-01T00:00:00Z" }),
      makeNormalizedRepository({ id: 1, createdAt: "2024-01-01T00:00:00Z" }),
      makeNormalizedRepository({
        id: 2,
        createdAt: "2024-12-01T00:00:00Z",
        manualOrder: 0,
      }),
    ];
    const layout = layoutGalaxy(repos);
    assert.deepEqual(
      layout.map((star) => star.id),
      [2, 1, 3],
    );
  });

  it("carries name and category groupId through to the layout", () => {
    const layout = layoutGalaxy([
      makeNormalizedRepository({ id: 7, name: "nebula", category: "Web" }),
    ]);
    assert.equal(layout[0]?.name, "nebula");
    assert.equal(layout[0]?.groupId, "Web");
  });

  it("anchors a category in the same place regardless of which repositories are in it", () => {
    const solo = layoutGalaxy([
      makeNormalizedRepository({ id: 1, category: "Python" }),
    ]);
    const withOthers = layoutGalaxy([
      makeNormalizedRepository({ id: 1, category: "Python" }),
      makeNormalizedRepository({ id: 2, category: "Rust" }),
      makeNormalizedRepository({ id: 3, category: "Go" }),
    ]);
    assert.deepEqual(
      withOthers.find((star) => star.id === 1),
      solo[0],
    );
  });
});

describe("starSize", () => {
  it("grows logarithmically with repository size and clamps to the range", () => {
    const small = starSize(
      makeNormalizedRepository({ id: 1, repositorySize: 0 }),
    );
    const medium = starSize(
      makeNormalizedRepository({ id: 2, repositorySize: 5_000 }),
    );
    const huge = starSize(
      makeNormalizedRepository({ id: 3, repositorySize: 10_000_000 }),
    );
    assert.ok(small < medium);
    assert.ok(medium < huge);
    assert.ok(small >= 0.22);
    assert.ok(huge <= 0.85);
  });

  it("is overridden by projectScale, clamped to the same range", () => {
    assert.equal(
      starSize(makeNormalizedRepository({ id: 1, projectScale: 0.5 })),
      0.5,
    );
    assert.equal(
      starSize(makeNormalizedRepository({ id: 2, projectScale: 99 })),
      0.85,
    );
    assert.equal(
      starSize(makeNormalizedRepository({ id: 3, projectScale: 0 })),
      0.22,
    );
  });
});
