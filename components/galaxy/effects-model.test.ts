import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { makeNormalizedRepository } from "../../lib/layout/test-fixtures.ts";
import type { NormalizedRepository } from "../../lib/github/types.ts";
import {
  MAX_CLOUDS,
  cloudsFor,
  constellationsFor,
  createdByEndOf,
  formatMonthIndex,
  galaxyCometsFor,
  monthIndexOf,
  starTreatment,
  timelineBounds,
  wormholesFor,
  type PositionedStar,
} from "./effects-model.ts";

function star(
  overrides: Partial<NormalizedRepository> & { id: number },
  position: readonly [number, number, number] = [0, 0, 0],
  size = 0.5,
): PositionedStar {
  return { repo: makeNormalizedRepository(overrides), position, size };
}

describe("starTreatment", () => {
  it("black hole ONLY for archived with a non-empty influencedProjects override", () => {
    const blackHole = makeNormalizedRepository({
      id: 1,
      archived: true,
      projectStatus: "archived",
      influencedProjects: ["lormaigai/heir"],
      isBlackHole: true,
    });
    assert.equal(starTreatment(blackHole), "black-hole");
  });

  it("negative case: archived WITHOUT influencedProjects is a dark star, never a black hole", () => {
    const archivedOnly = makeNormalizedRepository({
      id: 2,
      archived: true,
      projectStatus: "archived",
      influencedProjects: [],
      isBlackHole: false,
    });
    assert.equal(starTreatment(archivedOnly), "dark-star");
    assert.notEqual(starTreatment(archivedOnly), "black-hole");
  });

  it("dormant status renders as a dark star", () => {
    const dormant = makeNormalizedRepository({
      id: 3,
      projectStatus: "dormant",
    });
    assert.equal(starTreatment(dormant), "dark-star");
  });

  it("comet for isComet repositories; standard otherwise", () => {
    assert.equal(
      starTreatment(makeNormalizedRepository({ id: 4, isComet: true })),
      "comet",
    );
    assert.equal(
      starTreatment(makeNormalizedRepository({ id: 5 })),
      "standard",
    );
  });
});

describe("constellationsFor", () => {
  it("groups by explicit category and needs at least two members", () => {
    const views = constellationsFor([
      star({ id: 1, category: "tools" }, [0, 0, 0]),
      star({ id: 2, category: "tools" }, [4, 0, 0]),
      star({ id: 3, category: "lonely" }, [8, 0, 0]),
    ]);
    assert.equal(views.length, 1);
    assert.equal(views[0]?.category, "tools");
    assert.deepEqual(views[0]?.starIds, [1, 2]);
    assert.equal(views[0]?.segments.length, 1);
  });

  it("chains members in stable comparator order, independent of input order", () => {
    const a = star(
      { id: 10, category: "web", createdAt: "2020-01-01T00:00:00Z" },
      [0, 0, 0],
    );
    const b = star(
      { id: 11, category: "web", createdAt: "2022-01-01T00:00:00Z" },
      [4, 0, 0],
    );
    const c = star(
      { id: 12, category: "web", createdAt: "2021-01-01T00:00:00Z" },
      [8, 0, 0],
    );
    const forward = constellationsFor([a, b, c]);
    const reversed = constellationsFor([c, b, a]);
    assert.deepEqual(forward, reversed);
    // Chain follows the comparator, not input order.
    assert.equal(forward[0]?.segments.length, 2);
  });

  it("label anchors at the members' centroid", () => {
    const views = constellationsFor([
      star({ id: 1, category: "tools" }, [0, 0, 0]),
      star({ id: 2, category: "tools" }, [6, 0, 0]),
    ]);
    assert.deepEqual(views[0]?.labelPosition, [3, 0, 0]);
  });
});

describe("wormholesFor", () => {
  it("creates an edge only for explicitly authored relationships", () => {
    const views = wormholesFor([
      star({ id: 1, name: "alpha", relationships: ["lormaigai/beta"] }),
      star({ id: 2, name: "beta" }, [5, 0, 0]),
    ]);
    assert.equal(views.length, 1);
    assert.equal(views[0]?.fromId, 1);
    assert.equal(views[0]?.toId, 2);
    assert.equal(views[0]?.influence, false);
  });

  it("never infers wormholes from shared language, topics, or category", () => {
    const views = wormholesFor([
      star({
        id: 1,
        category: "web",
        primaryLanguage: "TypeScript",
        topics: ["react"],
      }),
      star(
        {
          id: 2,
          category: "web",
          primaryLanguage: "TypeScript",
          topics: ["react"],
        },
        [5, 0, 0],
      ),
    ]);
    assert.deepEqual(views, []);
  });

  it("collapses bidirectional authorship into one undirected edge", () => {
    const views = wormholesFor([
      star({ id: 1, name: "alpha", relationships: ["lormaigai/beta"] }),
      star(
        { id: 2, name: "beta", relationships: ["lormaigai/alpha"] },
        [5, 0, 0],
      ),
    ]);
    assert.equal(views.length, 1);
  });

  it("ignores relationships whose target repository is not present", () => {
    const views = wormholesFor([
      star({ id: 1, relationships: ["lormaigai/not-fetched"] }),
    ]);
    assert.deepEqual(views, []);
  });

  it("includes influencedProjects edges, marked as influence links", () => {
    const views = wormholesFor([
      star({
        id: 1,
        name: "legacy",
        archived: true,
        projectStatus: "archived",
        influencedProjects: ["lormaigai/heir"],
        isBlackHole: true,
      }),
      star({ id: 2, name: "heir" }, [5, 0, 0]),
    ]);
    assert.equal(views.length, 1);
    assert.equal(views[0]?.influence, true);
  });

  it("is deterministic and input-order independent", () => {
    const stars = [
      star({ id: 3, name: "c", relationships: ["lormaigai/a"] }, [1, 0, 0]),
      star({ id: 1, name: "a", relationships: ["lormaigai/b"] }, [2, 0, 0]),
      star({ id: 2, name: "b" }, [3, 0, 0]),
    ];
    assert.deepEqual(wormholesFor(stars), wormholesFor([...stars].reverse()));
  });
});

describe("galaxyCometsFor", () => {
  it("marks isComet repositories (experimental override or ≤ 90 days old)", () => {
    const views = galaxyCometsFor([
      star({ id: 1, isComet: true, experimental: true }, [3, 0, 4]),
      star({ id: 2, isComet: false }),
    ]);
    assert.equal(views.length, 1);
    assert.equal(views[0]?.id, 1);
  });

  it("tail points away from the galaxy core, with a deterministic fallback at the core", () => {
    const views = galaxyCometsFor([
      star({ id: 1, isComet: true }, [3, 0, 4]),
      star({ id: 2, isComet: true }, [0, 0, 0]),
    ]);
    assert.deepEqual(views[0]?.tailDirection, [0.6, 0, 0.8]);
    assert.deepEqual(views[1]?.tailDirection, [1, 0, 0]);
  });

  it("is never driven by open PR or issue counts", () => {
    // openIssueCount includes PRs on GitHub — irrelevant to galaxy comets.
    const views = galaxyCometsFor([
      star({ id: 1, isComet: false, openIssueCount: 40 }),
    ]);
    assert.deepEqual(views, []);
  });
});

describe("cloudsFor", () => {
  it("caps at MAX_CLOUDS with deterministic selection (count desc, name asc)", () => {
    const stars: PositionedStar[] = [];
    let id = 1;
    // 10 categories: c0/c1 have 3 members, the rest 2.
    for (let group = 0; group < 10; group++) {
      const count = group < 2 ? 3 : 2;
      for (let member = 0; member < count; member++) {
        stars.push(
          star({ id: id++, category: `c${group}` }, [group * 4, 0, member * 4]),
        );
      }
    }
    const views = cloudsFor(stars);
    assert.equal(views.length, MAX_CLOUDS);
    const categories = views.map((view) => view.category);
    assert.ok(categories.includes("c0") && categories.includes("c1"));
    // Ties broken by name: c8/c9 (2 members, latest names) fall out.
    assert.ok(!categories.includes("c8") && !categories.includes("c9"));
  });

  it("positions each cloud at its members' centroid and never renders single-star clouds", () => {
    const views = cloudsFor([
      star({ id: 1, category: "web" }, [0, 0, 0]),
      star({ id: 2, category: "web" }, [10, 0, 0]),
      star({ id: 3, category: "solo" }, [50, 0, 0]),
    ]);
    assert.equal(views.length, 1);
    assert.deepEqual(views[0]?.position, [5, 0, 0]);
  });

  it("is deterministic across calls and input orders", () => {
    const stars = [
      star({ id: 1, category: "web" }, [0, 0, 0]),
      star({ id: 2, category: "web" }, [10, 0, 0]),
      star({ id: 3, category: "cli" }, [20, 0, 0]),
      star({ id: 4, category: "cli" }, [30, 0, 0]),
    ];
    assert.deepEqual(cloudsFor(stars), cloudsFor([...stars].reverse()));
  });
});

describe("timeline", () => {
  it("bounds span the creation months; null when empty or single-month", () => {
    assert.equal(timelineBounds([]), null);
    assert.equal(
      timelineBounds([
        makeNormalizedRepository({ id: 1, createdAt: "2023-05-01T00:00:00Z" }),
        makeNormalizedRepository({ id: 2, createdAt: "2023-05-28T00:00:00Z" }),
      ]),
      null,
    );
    // Month granularity: a single-year portfolio still gets a timeline.
    assert.deepEqual(
      timelineBounds([
        makeNormalizedRepository({ id: 1, createdAt: "2026-02-01T00:00:00Z" }),
        makeNormalizedRepository({ id: 2, createdAt: "2026-07-01T00:00:00Z" }),
      ]),
      { minMonth: monthIndexOf("2026-02-01T00:00:00Z"), maxMonth: monthIndexOf("2026-07-01T00:00:00Z") },
    );
  });

  it("month indices encode year and month, and format readably", () => {
    assert.equal(monthIndexOf("2026-07-19T00:00:00Z"), 2026 * 12 + 6);
    assert.equal(formatMonthIndex(2026 * 12 + 6), "July 2026");
    assert.equal(formatMonthIndex(2021 * 12), "January 2021");
  });

  it("createdByEndOf filters by actual createdAt month; null cutoff shows everything", () => {
    const repo = makeNormalizedRepository({
      id: 1,
      createdAt: "2023-06-15T00:00:00Z",
    });
    const june2023 = monthIndexOf("2023-06-01T00:00:00Z");
    assert.equal(createdByEndOf(repo, null), true);
    assert.equal(createdByEndOf(repo, june2023), true);
    assert.equal(createdByEndOf(repo, june2023 + 1), true);
    assert.equal(createdByEndOf(repo, june2023 - 1), false);
  });
});
