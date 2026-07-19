import type { NormalizedRepository, ProjectStatus } from "../github/types.ts";

export interface ProjectFilters {
  search: string;
  /** null means "all languages" */
  language: string | null;
  category: string | null;
  status: ProjectStatus | null;
  hasLiveDemo: boolean;
  featured: boolean;
}

export const EMPTY_FILTERS: ProjectFilters = {
  search: "",
  language: null,
  category: null,
  status: null,
  hasLiveDemo: false,
  featured: false,
};

function matchesSearch(repo: NormalizedRepository, query: string): boolean {
  const needle = query.trim().toLowerCase();
  if (needle.length === 0) return true;
  const haystack = [
    repo.customTitle ?? repo.name,
    repo.customSummary ?? repo.description ?? "",
    repo.primaryLanguage ?? "",
    ...repo.topics,
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(needle);
}

/** Pure predicate — used by the client-side filter island and unit tested independently of React. */
export function matchesFilters(
  repo: NormalizedRepository,
  filters: ProjectFilters,
): boolean {
  if (!matchesSearch(repo, filters.search)) return false;
  if (filters.language !== null && repo.primaryLanguage !== filters.language)
    return false;
  if (filters.category !== null && repo.category !== filters.category)
    return false;
  if (filters.status !== null && repo.projectStatus !== filters.status)
    return false;
  if (filters.hasLiveDemo && !repo.hasLiveDemo) return false;
  if (filters.featured && !repo.featured) return false;
  return true;
}

export interface YearGroup {
  year: number;
  repositories: NormalizedRepository[];
}

/**
 * Groups repositories by the year they were created, newest year and newest
 * repository first — the non-WebGL equivalent of the galaxy's timeline
 * scrubber (docs/EXPERIENCE_SPEC.md). This is a presentation-only ordering;
 * it does not change the canonical stable order from
 * docs/DATA_MODEL.md used elsewhere (that order is ascending by design, to
 * keep deterministic-layout collision resolution stable as repos are added).
 */
export function groupByYear(repos: NormalizedRepository[]): YearGroup[] {
  const groups = new Map<number, NormalizedRepository[]>();
  for (const repo of repos) {
    const year = new Date(repo.createdAt).getFullYear();
    const existing = groups.get(year);
    if (existing) existing.push(repo);
    else groups.set(year, [repo]);
  }
  return [...groups.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([year, repositories]) => ({
      year,
      repositories: [...repositories].sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
      ),
    }));
}

export function uniqueLanguages(repos: NormalizedRepository[]): string[] {
  const set = new Set<string>();
  for (const repo of repos)
    if (repo.primaryLanguage) set.add(repo.primaryLanguage);
  return [...set].sort((a, b) => a.localeCompare(b));
}

export function uniqueCategories(repos: NormalizedRepository[]): string[] {
  const set = new Set<string>();
  for (const repo of repos) set.add(repo.category);
  return [...set].sort((a, b) => a.localeCompare(b));
}
