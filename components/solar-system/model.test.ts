import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { makeNormalizedRepository } from "../../lib/layout/test-fixtures.ts";
import type { RepositoryDetail } from "../../lib/github/types.ts";
import {
  MAX_RENDERED_PR_COMETS,
  orbitRadiusFor,
  planetsFor,
  prCometsFor,
  type PlanetType,
} from "./model.ts";

function makeDetail(
  overrides: Partial<RepositoryDetail> = {},
): RepositoryDetail {
  return {
    languages: { TypeScript: 1000 },
    readme: null,
    releases: [],
    openPullRequests: [],
    ...overrides,
  };
}

function types(planets: { type: PlanetType }[]): PlanetType[] {
  return planets.map((planet) => planet.type);
}

describe("planetsFor — only content that actually exists", () => {
  it("a bare repository gets only source and story (description) planets", () => {
    const repo = makeNormalizedRepository({ id: 1 });
    assert.deepEqual(types(planetsFor(repo, makeDetail())), [
      "source",
      "readme",
    ]);
  });

  it("a repository with no description and no readme gets no story planet", () => {
    const repo = makeNormalizedRepository({ id: 1, description: null });
    assert.deepEqual(types(planetsFor(repo, makeDetail())), ["source"]);
  });

  it("a story planet appears once the fetched detail proves a README exists", () => {
    const repo = makeNormalizedRepository({ id: 1, description: null });
    const detail = makeDetail({
      readme: { raw: "# Hi", html: "<h2>Hi</h2>" },
    });
    assert.deepEqual(types(planetsFor(repo, detail)), ["source", "readme"]);
  });

  it("demo planet requires hasLiveDemo and renders the validated URL", () => {
    const repo = makeNormalizedRepository({
      id: 1,
      hasLiveDemo: true,
      homepageUrl: "https://demo.example.com",
    });
    const planets = planetsFor(repo, null);
    const demo = planets.find((planet) => planet.type === "demo");
    assert.ok(demo);
    assert.equal(demo.href, "https://demo.example.com");
    assert.equal(
      planetsFor(makeNormalizedRepository({ id: 2 }), null).find(
        (planet) => planet.type === "demo",
      ),
      undefined,
    );
  });

  it("customDemoUrl takes precedence over homepageUrl for the demo planet", () => {
    const repo = makeNormalizedRepository({
      id: 1,
      hasLiveDemo: true,
      homepageUrl: "https://old.example.com",
      customDemoUrl: "https://new.example.com",
    });
    const demo = planetsFor(repo, null).find(
      (planet) => planet.type === "demo",
    );
    assert.equal(demo?.href, "https://new.example.com");
  });

  it("screenshots, architecture, and documentation planets come from overrides", () => {
    const repo = makeNormalizedRepository({
      id: 1,
      screenshots: [{ url: "https://x/s.png", alt: "screen" }],
      architectureUrl: "https://x/arch",
      documentationUrl: "https://x/docs",
    });
    const planetTypes = types(planetsFor(repo, null));
    assert.ok(planetTypes.includes("screenshots"));
    assert.ok(planetTypes.includes("architecture"));
    assert.ok(planetTypes.includes("documentation"));
    // Empty screenshots array is "no content", not an empty planet.
    const bare = makeNormalizedRepository({ id: 2, screenshots: [] });
    assert.ok(!types(planetsFor(bare, null)).includes("screenshots"));
  });

  it("releases planet exists only after detail proves releases exist", () => {
    const repo = makeNormalizedRepository({ id: 1 });
    assert.ok(!types(planetsFor(repo, null)).includes("releases"));
    assert.ok(!types(planetsFor(repo, makeDetail())).includes("releases"));
    const withReleases = makeDetail({
      releases: [
        {
          tagName: "v1",
          name: "v1",
          url: "https://x/r/v1",
          publishedAt: "2026-01-01T00:00:00Z",
          prerelease: false,
        },
      ],
    });
    assert.ok(types(planetsFor(repo, withReleases)).includes("releases"));
  });
});

describe("planetsFor — deterministic fixed-radius orbits", () => {
  it("orbit radius is fixed per content type, independent of which planets exist", () => {
    const sparse = planetsFor(makeNormalizedRepository({ id: 1 }), null);
    const rich = planetsFor(
      makeNormalizedRepository({
        id: 1,
        hasLiveDemo: true,
        homepageUrl: "https://demo.example.com",
        architectureUrl: "https://x/arch",
      }),
      null,
    );
    const sparseSource = sparse.find((planet) => planet.type === "source");
    const richSource = rich.find((planet) => planet.type === "source");
    assert.equal(sparseSource?.orbitRadius, richSource?.orbitRadius);
    const sparseStory = sparse.find((planet) => planet.type === "readme");
    const richStory = rich.find((planet) => planet.type === "readme");
    assert.equal(sparseStory?.orbitRadius, richStory?.orbitRadius);
    // Ordered by content type: radii strictly increase along the fixed order.
    assert.ok(
      orbitRadiusFor("source") < orbitRadiusFor("demo") &&
        orbitRadiusFor("demo") < orbitRadiusFor("readme") &&
        orbitRadiusFor("readme") < orbitRadiusFor("screenshots") &&
        orbitRadiusFor("screenshots") < orbitRadiusFor("architecture") &&
        orbitRadiusFor("architecture") < orbitRadiusFor("documentation") &&
        orbitRadiusFor("documentation") < orbitRadiusFor("releases"),
    );
  });

  it("orbit phases are seeded per repository and stable across calls", () => {
    const repo = makeNormalizedRepository({ id: 42 });
    const a = planetsFor(repo, null);
    const b = planetsFor(repo, null);
    assert.deepEqual(a, b);
    const other = planetsFor(makeNormalizedRepository({ id: 43 }), null);
    const phaseA = a.find((planet) => planet.type === "source")?.phase;
    const phaseOther = other.find((planet) => planet.type === "source")?.phase;
    assert.notEqual(phaseA, phaseOther);
  });
});

describe("prCometsFor", () => {
  const pr = (number: number) => ({
    number,
    title: `PR ${number}`,
    url: `https://x/pull/${number}`,
    createdAt: "2026-07-01T00:00:00Z",
  });

  it("renders one comet per open PR, capped at 5", () => {
    const repo = makeNormalizedRepository({ id: 1 });
    const detail = makeDetail({
      openPullRequests: [1, 2, 3, 4, 5, 6, 7].map(pr),
    });
    const comets = prCometsFor(repo, detail);
    assert.equal(comets.length, MAX_RENDERED_PR_COMETS);
    assert.deepEqual(
      comets.map((comet) => comet.pullRequest.number),
      [1, 2, 3, 4, 5],
    );
  });

  it("never derives comets from openIssueCount", () => {
    // openIssueCount includes PRs on GitHub, but with zero fetched PRs there
    // must be zero comets regardless of how large openIssueCount is.
    const repo = makeNormalizedRepository({ id: 1, openIssueCount: 12 });
    assert.deepEqual(prCometsFor(repo, makeDetail()), []);
  });

  it("returns no comets while detail is still loading", () => {
    const repo = makeNormalizedRepository({ id: 1, openIssueCount: 3 });
    assert.deepEqual(prCometsFor(repo, null), []);
  });

  it("comet phases are seeded and deterministic", () => {
    const repo = makeNormalizedRepository({ id: 9 });
    const detail = makeDetail({ openPullRequests: [1, 2].map(pr) });
    assert.deepEqual(prCometsFor(repo, detail), prCometsFor(repo, detail));
    const [first, second] = prCometsFor(repo, detail);
    assert.notEqual(first?.phase, second?.phase);
  });
});
