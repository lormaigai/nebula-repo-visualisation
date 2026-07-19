import { compareRepositories } from "../github/sort.ts";
import type { NormalizedRepository } from "../github/types.ts";
import { fnv1a, mulberry32 } from "./hash.ts";

/**
 * Deterministic galaxy layout engine (docs/DATA_MODEL.md, decision D014).
 *
 * Pure function of repository data: identical input always produces
 * identical output, and adding one repository leaves every pre-existing
 * position unchanged except stars directly involved in a new collision
 * (guaranteed by resolving collisions in ascending-id order, so a star's
 * final position depends only on stars with lower ids).
 */

export type Vec3 = readonly [number, number, number];

export interface StarLayout {
  id: number;
  /** Repository name — the `[repository]` route param. */
  name: string;
  position: Vec3;
  /** Star radius in world units. */
  size: number;
  /** Constellation grouping — the repository's resolved category. */
  groupId: string;
}

/** Category anchor radius bands (world units). Band choice is keyed to the
 * category name's hash, never to ordinal position, so adding or removing a
 * category cannot move any other category's anchor. */
const BAND_RADII = [14, 21, 28, 35] as const;
/** Fixed star-offset disc radius, independent of category member count. */
const DISC_RADIUS = 6.5;
/** Vertical jitter amplitude for depth (± this value). */
const Y_JITTER = 1.6;

const MIN_STAR_SIZE = 0.22;
const MAX_STAR_SIZE = 0.85;

/** Extra clearance required between star surfaces. */
const COLLISION_MARGIN = 0.35;
/** Bounded nudge attempts before falling back to the outward spiral. */
const MAX_NUDGES = 12;
/** Hard bound on spiral steps — in practice the spiral clears far sooner. */
const MAX_SPIRAL_STEPS = 512;
const NUDGE_STEP = 0.6;
const SPIRAL_RADIAL_STEP = 0.45;
/** Golden angle in radians — an irrational rotation, so consecutive spiral
 * probes never line up and re-collide with the same neighbour. */
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

const TWO_PI = Math.PI * 2;

function categoryAnchor(category: string): { x: number; z: number } {
  const hash = fnv1a(`category:${category}`);
  const angle = (hash / 0x100000000) * TWO_PI;
  const band = BAND_RADII[hash % BAND_RADII.length] ?? BAND_RADII[0];
  return { x: Math.cos(angle) * band, z: Math.sin(angle) * band };
}

export function starSize(repo: NormalizedRepository): number {
  if (repo.projectScale !== undefined) {
    return Math.min(MAX_STAR_SIZE, Math.max(MIN_STAR_SIZE, repo.projectScale));
  }
  const size = 0.24 + 0.115 * Math.log10(1 + repo.repositorySize);
  return Math.min(MAX_STAR_SIZE, Math.max(MIN_STAR_SIZE, size));
}

interface MutableStar {
  id: number;
  name: string;
  x: number;
  y: number;
  z: number;
  size: number;
  groupId: string;
}

function seededPosition(repo: NormalizedRepository): MutableStar {
  const anchor = categoryAnchor(repo.category);
  const rng = mulberry32(fnv1a(`star:${repo.id}`));
  const u = rng();
  const v = rng();
  const yJitter = (rng() - 0.5) * 2 * Y_JITTER;
  const r = Math.sqrt(u) * DISC_RADIUS;
  const theta = TWO_PI * v;
  return {
    id: repo.id,
    name: repo.name,
    x: anchor.x + Math.cos(theta) * r,
    y: yJitter,
    z: anchor.z + Math.sin(theta) * r,
    size: starSize(repo),
    groupId: repo.category,
  };
}

/** Global spatial hash so stars from adjacent constellations cannot overlap
 * either. Cell size fits the largest possible collision pair. */
const CELL_SIZE = 2 * MAX_STAR_SIZE + COLLISION_MARGIN + 0.01;

function cellKey(x: number, y: number, z: number): string {
  return `${Math.floor(x / CELL_SIZE)},${Math.floor(y / CELL_SIZE)},${Math.floor(z / CELL_SIZE)}`;
}

class SpatialHash {
  private cells = new Map<string, MutableStar[]>();

  add(star: MutableStar): void {
    const key = cellKey(star.x, star.y, star.z);
    const cell = this.cells.get(key);
    if (cell) cell.push(star);
    else this.cells.set(key, [star]);
  }

  /** First already-placed star colliding with the candidate, or null. */
  findCollision(star: MutableStar): MutableStar | null {
    const cx = Math.floor(star.x / CELL_SIZE);
    const cy = Math.floor(star.y / CELL_SIZE);
    const cz = Math.floor(star.z / CELL_SIZE);
    for (let dx = -1; dx <= 1; dx++) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dz = -1; dz <= 1; dz++) {
          const cell = this.cells.get(`${cx + dx},${cy + dy},${cz + dz}`);
          if (!cell) continue;
          for (const other of cell) {
            const minDistance = star.size + other.size + COLLISION_MARGIN;
            const ddx = star.x - other.x;
            const ddy = star.y - other.y;
            const ddz = star.z - other.z;
            if (ddx * ddx + ddy * ddy + ddz * ddz < minDistance * minDistance) {
              return other;
            }
          }
        }
      }
    }
    return null;
  }
}

/** Resolves collisions for one star against all previously placed stars:
 * bounded seeded nudges first, then the deterministic outward spiral. */
function resolveCollisions(star: MutableStar, placed: SpatialHash): void {
  if (!placed.findCollision(star)) return;

  const rng = mulberry32(fnv1a(`nudge:${star.id}`));
  const nudgeAngle = rng() * TWO_PI;
  const nudgeX = Math.cos(nudgeAngle);
  const nudgeZ = Math.sin(nudgeAngle);

  for (let i = 0; i < MAX_NUDGES; i++) {
    star.x += nudgeX * NUDGE_STEP;
    star.z += nudgeZ * NUDGE_STEP;
    if (!placed.findCollision(star)) return;
  }

  // Overflow rule: march outward along a deterministic spiral until clear.
  const originX = star.x;
  const originZ = star.z;
  const spiralPhase = rng() * TWO_PI;
  for (let step = 1; step <= MAX_SPIRAL_STEPS; step++) {
    const radius = SPIRAL_RADIAL_STEP * step;
    const angle = spiralPhase + GOLDEN_ANGLE * step;
    star.x = originX + Math.cos(angle) * radius;
    star.z = originZ + Math.sin(angle) * radius;
    if (!placed.findCollision(star)) return;
  }
}

/**
 * Computes the deterministic galaxy layout. Output is ordered by the stable
 * repository comparator (manualOrder, createdAt, id) regardless of input
 * order; collision resolution runs in ascending-id order per D014.
 */
export function layoutGalaxy(repos: NormalizedRepository[]): StarLayout[] {
  const byId = [...repos].sort((a, b) => a.id - b.id);

  const placed = new SpatialHash();
  const stars = new Map<number, MutableStar>();
  for (const repo of byId) {
    const star = seededPosition(repo);
    resolveCollisions(star, placed);
    placed.add(star);
    stars.set(repo.id, star);
  }

  return [...repos].sort(compareRepositories).map((repo) => {
    const star = stars.get(repo.id);
    if (!star) throw new Error(`layoutGalaxy: missing star for ${repo.id}`);
    return {
      id: star.id,
      name: star.name,
      position: [star.x, star.y, star.z] as const,
      size: star.size,
      groupId: star.groupId,
    };
  });
}
