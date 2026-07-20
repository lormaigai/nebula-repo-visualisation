// Relative + extensioned imports so `node --test` can run this module's
// tests without bundler path aliases (same convention as lib/).
import { fnv1a } from "../../lib/layout/hash.ts";
import type {
  NormalizedRepository,
  PullRequestInfo,
  RepositoryDetail,
} from "../../lib/github/types.ts";

/**
 * Pure solar-system view model (docs/EXPERIENCE_SPEC.md "Project solar
 * system"): which planets exist for a repository, on fixed-radius orbits
 * ordered by content type, with deterministically seeded orbit phases —
 * plus the PR comets (from `openPullRequests` only, never
 * `openIssueCount`, capped at 5 rendered).
 *
 * Only planets for content that actually exists are returned. Some content
 * (README presence, releases) is known only after the selection-phase
 * detail fetch — passing `detail: null` (still loading) returns just the
 * planets already provable from list-phase + override data, so nothing
 * placeholder ever renders.
 */

export type PlanetType =
  | "source"
  | "demo"
  | "readme"
  | "screenshots"
  | "architecture"
  | "documentation"
  | "releases";

export interface Planet {
  type: PlanetType;
  label: string;
  /** External/document URL for link planets; content planets (readme,
   * screenshots, releases) have no href — they open the detail panel. */
  href: string | null;
  /** Fixed radius keyed to content type — a planet's orbit never shifts
   * when other planets (dis)appear as detail data loads. */
  orbitRadius: number;
  /** Seeded orbit phase in radians. */
  phase: number;
  /** Small deterministic orbit inclination for depth (radians). */
  tilt: number;
}

export interface PrComet {
  pullRequest: PullRequestInfo;
  /** Seeded path phase in radians. */
  phase: number;
}

/** Fixed content-type order — also fixes each type's orbit radius. */
const PLANET_ORDER: readonly PlanetType[] = [
  "source",
  "demo",
  "readme",
  "screenshots",
  "architecture",
  "documentation",
  "releases",
];

const FIRST_ORBIT_RADIUS = 2.0;
const ORBIT_RADIUS_STEP = 0.65;

export const MAX_RENDERED_PR_COMETS = 5;

const PLANET_LABELS: Record<PlanetType, string> = {
  source: "Source code",
  demo: "Live demo",
  readme: "Story & README",
  screenshots: "Screenshots",
  architecture: "Architecture",
  documentation: "Documentation",
  releases: "Releases",
};

export function orbitRadiusFor(type: PlanetType): number {
  return FIRST_ORBIT_RADIUS + PLANET_ORDER.indexOf(type) * ORBIT_RADIUS_STEP;
}

/** The outermost possible orbit — used to frame the camera's focused pose. */
export const MAX_ORBIT_RADIUS = orbitRadiusFor(
  PLANET_ORDER[PLANET_ORDER.length - 1] as PlanetType,
);

function seededAngle(seedKey: string): number {
  return (fnv1a(seedKey) / 0x100000000) * Math.PI * 2;
}

function makePlanet(
  repo: NormalizedRepository,
  type: PlanetType,
  href: string | null,
): Planet {
  return {
    type,
    label: PLANET_LABELS[type],
    href,
    orbitRadius: orbitRadiusFor(type),
    phase: seededAngle(`planet:${repo.id}:${type}`),
    tilt: (fnv1a(`tilt:${repo.id}:${type}`) / 0x100000000 - 0.5) * 0.35,
  };
}

/**
 * Planets for the repository given what is currently known. `detail` is
 * `null` while the selection-phase fetch is in flight (or failed) — the
 * README and releases planets require it; everything else is provable from
 * list-phase and override data alone.
 */
export function planetsFor(
  repo: NormalizedRepository,
  detail: RepositoryDetail | null,
): Planet[] {
  const planets: Planet[] = [];

  planets.push(makePlanet(repo, "source", repo.repositoryUrl));

  if (repo.hasLiveDemo) {
    const demoUrl = repo.customDemoUrl ?? repo.homepageUrl;
    if (demoUrl) planets.push(makePlanet(repo, "demo", demoUrl));
  }

  const hasStory =
    repo.description !== null ||
    repo.customSummary !== undefined ||
    (detail !== null && detail.readme !== null);
  if (hasStory) planets.push(makePlanet(repo, "readme", null));

  if (repo.screenshots !== undefined && repo.screenshots.length > 0) {
    planets.push(makePlanet(repo, "screenshots", null));
  }

  if (repo.architectureUrl !== undefined) {
    planets.push(makePlanet(repo, "architecture", repo.architectureUrl));
  }

  if (repo.documentationUrl !== undefined) {
    planets.push(makePlanet(repo, "documentation", repo.documentationUrl));
  }

  if (detail !== null && detail.releases.length > 0) {
    planets.push(makePlanet(repo, "releases", null));
  }

  return planets;
}

/**
 * PR comets: one per open pull request, capped at MAX_RENDERED_PR_COMETS
 * rendered (the full list lives in the DOM detail panel). Derived from
 * `openPullRequests` exclusively — `openIssueCount` includes PRs but is
 * never a PR source (docs/DATA_MODEL.md).
 */
export function prCometsFor(
  repo: NormalizedRepository,
  detail: RepositoryDetail | null,
): PrComet[] {
  if (detail === null) return [];
  return detail.openPullRequests
    .slice(0, MAX_RENDERED_PR_COMETS)
    .map((pullRequest) => ({
      pullRequest,
      phase: seededAngle(`comet:${repo.id}:${pullRequest.number}`),
    }));
}
