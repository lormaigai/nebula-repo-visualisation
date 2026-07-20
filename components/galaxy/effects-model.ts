// Relative + extensioned imports so `node --test` can run this module's
// tests without bundler path aliases (same convention as lib/).
import type { NormalizedRepository } from "../../lib/github/types.ts";
import { compareRepositories } from "../../lib/github/sort.ts";
import { fnv1a } from "../../lib/layout/hash.ts";
import type { Vec3 } from "../../lib/layout/layout.ts";
import { starTone } from "./star-colors.ts";

/**
 * Pure view models for the M6 galaxy layers (constellations, wormholes,
 * nebula clouds, galaxy comets, dark stars, black holes, timeline). Every
 * output is a deterministic function of repository data and explicit
 * override data — nothing here is inferred at random or from load order
 * (docs/VISUAL_LANGUAGE.md, docs/DATA_MODEL.md).
 */

/** A star the effects layers can position: repository plus laid-out spot. */
export interface PositionedStar {
  repo: NormalizedRepository;
  position: Vec3;
  size: number;
}

// ---------------------------------------------------------------------------
// Star treatment (dark stars, black holes, comets)

export type StarTreatment = "black-hole" | "dark-star" | "comet" | "standard";

/**
 * Which distinct visual treatment a star gets (docs/VISUAL_LANGUAGE.md):
 * - black hole: ONLY `archived` with a non-empty `influencedProjects`
 *   override (`isBlackHole`, derived in the normalization layer). An
 *   archived repository without one must never be a black hole.
 * - dark star: dormant status, or archived without an influence
 *   relationship ("a dark star or archived entry, never a black hole").
 * - comet: `experimental` override or created within 90 days (`isComet`).
 * - standard: everything else.
 */
export function starTreatment(repo: NormalizedRepository): StarTreatment {
  if (repo.isBlackHole) return "black-hole";
  if (repo.projectStatus === "dormant" || repo.projectStatus === "archived") {
    return "dark-star";
  }
  if (repo.isComet) return "comet";
  return "standard";
}

// ---------------------------------------------------------------------------
// Constellations

export interface ConstellationView {
  category: string;
  /** Member star ids in stable comparator order (the chain order). */
  starIds: number[];
  /** Chain segments between consecutive members, as endpoint positions. */
  segments: [Vec3, Vec3][];
  /** Label anchor — the members' centroid. */
  labelPosition: Vec3;
}

/**
 * One constellation per category with at least two member stars, members
 * chained in the fixed stable order (manualOrder, createdAt, id) so the
 * same repositories always draw the same figure. Driven purely by
 * `category` — never by inferred similarity.
 */
export function constellationsFor(stars: PositionedStar[]): ConstellationView[] {
  const byCategory = new Map<string, PositionedStar[]>();
  for (const star of stars) {
    const members = byCategory.get(star.repo.category) ?? [];
    members.push(star);
    byCategory.set(star.repo.category, members);
  }
  const views: ConstellationView[] = [];
  for (const [category, members] of byCategory) {
    if (members.length < 2) continue;
    members.sort((a, b) => compareRepositories(a.repo, b.repo));
    const segments: [Vec3, Vec3][] = [];
    for (let i = 0; i < members.length - 1; i++) {
      segments.push([members[i]!.position, members[i + 1]!.position]);
    }
    const centroid: [number, number, number] = [0, 0, 0];
    for (const member of members) {
      centroid[0] += member.position[0] / members.length;
      centroid[1] += member.position[1] / members.length;
      centroid[2] += member.position[2] / members.length;
    }
    views.push({
      category,
      starIds: members.map((member) => member.repo.id),
      segments,
      labelPosition: centroid,
    });
  }
  // Stable output order regardless of input order.
  views.sort((a, b) => a.category.localeCompare(b.category));
  return views;
}

// ---------------------------------------------------------------------------
// Wormholes

export interface WormholeView {
  /** Canonical undirected key (ascending ids) for deduplication. */
  key: string;
  fromId: number;
  toId: number;
  from: Vec3;
  to: Vec3;
  /** True when this edge comes from `influencedProjects` (black-hole
   * legacy link) rather than `relationships`. */
  influence: boolean;
}

/**
 * Wormholes exist ONLY for explicitly authored links: `relationships`
 * and `influencedProjects` override entries whose target repository is
 * actually present. Never generated from shared language, topics, or any
 * other inferred similarity (docs/VISUAL_LANGUAGE.md restriction).
 * Bidirectional/duplicate authorship collapses to one undirected edge;
 * an authored influence edge wins over a plain relationship edge.
 */
export function wormholesFor(stars: PositionedStar[]): WormholeView[] {
  const byFullName = new Map<string, PositionedStar>();
  for (const star of stars) byFullName.set(star.repo.fullName, star);

  const edges = new Map<string, WormholeView>();
  const addEdge = (
    from: PositionedStar,
    targetFullName: string,
    influence: boolean,
  ) => {
    const to = byFullName.get(targetFullName);
    if (!to || to.repo.id === from.repo.id) return;
    const [a, b] =
      from.repo.id < to.repo.id ? [from, to] : [to, from];
    const key = `${a.repo.id}:${b.repo.id}`;
    const existing = edges.get(key);
    if (existing) {
      existing.influence = existing.influence || influence;
      return;
    }
    edges.set(key, {
      key,
      fromId: a.repo.id,
      toId: b.repo.id,
      from: a.position,
      to: b.position,
      influence,
    });
  };

  // Stable iteration order regardless of input order.
  const ordered = [...stars].sort((a, b) => compareRepositories(a.repo, b.repo));
  for (const star of ordered) {
    for (const target of star.repo.relationships) addEdge(star, target, false);
    for (const target of star.repo.influencedProjects) {
      addEdge(star, target, true);
    }
  }
  return [...edges.values()].sort((a, b) => a.key.localeCompare(b.key));
}

// ---------------------------------------------------------------------------
// Galaxy comets

export interface GalaxyCometView {
  id: number;
  position: Vec3;
  /** Unit tail direction — deterministically away from the galaxy core. */
  tailDirection: Vec3;
  /** Tail length in world units, scaled to the star size. */
  tailLength: number;
}

/**
 * Galaxy comets mark `isComet` repositories (`experimental` override OR
 * createdAt within 90 days — derived in the normalization layer). They
 * are galaxy-level only; PR comets are a different, solar-system-only
 * concept and never appear here (docs/VISUAL_LANGUAGE.md).
 */
export function galaxyCometsFor(stars: PositionedStar[]): GalaxyCometView[] {
  const views: GalaxyCometView[] = [];
  const ordered = [...stars].sort((a, b) => compareRepositories(a.repo, b.repo));
  for (const star of ordered) {
    if (!star.repo.isComet) continue;
    const [x, y, z] = star.position;
    const length = Math.hypot(x, y, z);
    const direction: Vec3 =
      length < 1e-6
        ? [1, 0, 0] // deterministic fallback for a star at the exact core
        : [x / length, y / length, z / length];
    views.push({
      id: star.repo.id,
      position: star.position,
      tailDirection: direction,
      tailLength: 2.2 + star.size * 1.5,
    });
  }
  return views;
}

// ---------------------------------------------------------------------------
// Nebula clouds

export const MAX_CLOUDS = 8;

export interface CloudView {
  category: string;
  position: Vec3;
  /** World-space sprite scale, grown with the members' spread. */
  scale: number;
  /** Tint from the members' most common language tone. */
  tone: string;
  /** Seeded per-cloud rotation (radians) so tiling never looks stamped. */
  rotation: number;
}

/**
 * At most MAX_CLOUDS billboard sprites, one per largest technology
 * family (category), positioned at the members' centroid. Selection is
 * deterministic: member count descending, category name ascending on
 * ties. Clouds are backdrop only — they render behind stars and all DOM
 * overlays and never carry meaning on their own.
 */
export function cloudsFor(stars: PositionedStar[]): CloudView[] {
  const byCategory = new Map<string, PositionedStar[]>();
  for (const star of stars) {
    const members = byCategory.get(star.repo.category) ?? [];
    members.push(star);
    byCategory.set(star.repo.category, members);
  }
  const groups = [...byCategory.entries()]
    .filter(([, members]) => members.length >= 2)
    .sort(
      ([nameA, a], [nameB, b]) =>
        b.length - a.length || nameA.localeCompare(nameB),
    )
    .slice(0, MAX_CLOUDS);

  return groups.map(([category, members]) => {
    const centroid: [number, number, number] = [0, 0, 0];
    for (const member of members) {
      centroid[0] += member.position[0] / members.length;
      centroid[1] += member.position[1] / members.length;
      centroid[2] += member.position[2] / members.length;
    }
    let spread = 0;
    for (const member of members) {
      spread = Math.max(
        spread,
        Math.hypot(
          member.position[0] - centroid[0],
          member.position[1] - centroid[1],
          member.position[2] - centroid[2],
        ),
      );
    }
    const languageCounts = new Map<string, number>();
    for (const member of members) {
      const language = member.repo.primaryLanguage ?? "";
      languageCounts.set(language, (languageCounts.get(language) ?? 0) + 1);
    }
    const dominantLanguage =
      [...languageCounts.entries()].sort(
        (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
      )[0]?.[0] ?? "";
    return {
      category,
      position: centroid,
      scale: Math.max(6, spread * 2.4),
      tone: starTone(dominantLanguage === "" ? null : dominantLanguage),
      rotation:
        (fnv1a(`cloud:${category}`) / 0x100000000) * Math.PI * 2,
    };
  });
}

// ---------------------------------------------------------------------------
// Timeline

/** Timeline positions are calendar months encoded as a single index
 * (`year * 12 + monthIndex`) — month granularity so the scrubber is
 * meaningful even for a portfolio whose repositories were all created
 * within one year (year steps would collapse it to a dead control). */
export function monthIndexOf(isoDate: string): number {
  const date = new Date(isoDate);
  return date.getUTCFullYear() * 12 + date.getUTCMonth();
}

const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;

/** "July 2026" for a month index. */
export function formatMonthIndex(index: number): string {
  const year = Math.floor(index / 12);
  return `${MONTH_NAMES[index - year * 12] ?? ""} ${year}`;
}

export interface TimelineBounds {
  minMonth: number;
  maxMonth: number;
}

/** Range of creation months across the repositories, or null when there
 * are none (or all share one month — a one-position scrubber is noise). */
export function timelineBounds(
  repos: NormalizedRepository[],
): TimelineBounds | null {
  if (repos.length === 0) return null;
  let minMonth = Infinity;
  let maxMonth = -Infinity;
  for (const repo of repos) {
    const month = monthIndexOf(repo.createdAt);
    minMonth = Math.min(minMonth, month);
    maxMonth = Math.max(maxMonth, month);
  }
  if (minMonth === maxMonth) return null;
  return { minMonth, maxMonth };
}

/** Timeline predicate: was this repository created by the end of the
 * cutoff month? `null` cutoff means "now" — everything is visible. */
export function createdByEndOf(
  repo: NormalizedRepository,
  cutoffMonth: number | null,
): boolean {
  if (cutoffMonth === null) return true;
  return monthIndexOf(repo.createdAt) <= cutoffMonth;
}
