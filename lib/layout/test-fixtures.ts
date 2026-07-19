import type { NormalizedRepository } from "../github/types.ts";

/** Fully-normalized repository fixture for layout tests — bypasses the
 * normalization pipeline so layout inputs can be controlled directly. */
export function makeNormalizedRepository(
  overrides: Partial<NormalizedRepository> & { id: number },
): NormalizedRepository {
  const id = overrides.id;
  const name = overrides.name ?? `repo-${id}`;
  const base: NormalizedRepository = {
    id,
    nodeId: `node_${id}`,
    name,
    fullName: `lormaigai/${name}`,
    owner: { login: "lormaigai", avatarUrl: "https://example.com/a.png" },
    description: "A test repository",
    repositoryUrl: `https://github.com/lormaigai/${name}`,
    homepageUrl: null,
    createdAt: "2024-01-01T00:00:00Z",
    updatedAt: "2024-01-02T00:00:00Z",
    pushedAt: "2024-01-02T00:00:00Z",
    primaryLanguage: "TypeScript",
    topics: [],
    stargazerCount: 0,
    forkCount: 0,
    repositorySize: 100,
    archived: false,
    fork: false,
    defaultBranch: "main",
    visibility: "public",
    license: null,
    openIssueCount: 0,
    category: "TypeScript",
    projectStatus: "active",
    featured: false,
    hidden: false,
    experimental: false,
    includeFork: false,
    relationships: [],
    influencedProjects: [],
    hasLiveDemo: false,
    isComet: false,
    isBlackHole: false,
  };
  return { ...base, ...overrides };
}
