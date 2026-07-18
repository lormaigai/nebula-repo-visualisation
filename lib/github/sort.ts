import type { NormalizedRepository } from "./types.ts";

/**
 * Stable ordering (docs/DATA_MODEL.md): manualOrder, then createdAt, then id.
 * Applied everywhere repositories are listed so ordering never depends on
 * fetch order or object-key iteration.
 */
export function compareRepositories(
  a: NormalizedRepository,
  b: NormalizedRepository,
): number {
  const aOrder = a.manualOrder;
  const bOrder = b.manualOrder;
  if (aOrder !== undefined || bOrder !== undefined) {
    if (aOrder === undefined) return 1;
    if (bOrder === undefined) return -1;
    if (aOrder !== bOrder) return aOrder - bOrder;
  }

  const aCreated = new Date(a.createdAt).getTime();
  const bCreated = new Date(b.createdAt).getTime();
  if (aCreated !== bCreated) return aCreated - bCreated;

  return a.id - b.id;
}

export function sortRepositories(
  repos: NormalizedRepository[],
): NormalizedRepository[] {
  return [...repos].sort(compareRepositories);
}
