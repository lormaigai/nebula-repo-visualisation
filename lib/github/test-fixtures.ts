import type { RawRepository } from "./normalize.ts";
import type { SiteConfig } from "./types.ts";

let nextId = 1;

/** Minimal raw GitHub repository fixture covering every field normalize.ts reads. */
export function makeRawRepository(
  overrides: Partial<RawRepository> = {},
): RawRepository {
  const id = overrides.id ?? nextId++;
  const base = {
    id,
    node_id: `node_${id}`,
    name: `repo-${id}`,
    full_name: `lormaigai/repo-${id}`,
    owner: { login: "lormaigai", avatar_url: "https://example.com/avatar.png" },
    description: "A test repository",
    html_url: `https://github.com/lormaigai/repo-${id}`,
    homepage: null,
    created_at: "2024-01-01T00:00:00Z",
    updated_at: "2024-01-02T00:00:00Z",
    pushed_at: "2024-01-02T00:00:00Z",
    language: "TypeScript",
    topics: [],
    stargazers_count: 0,
    forks_count: 0,
    size: 100,
    archived: false,
    fork: false,
    default_branch: "main",
    visibility: "public",
    private: false,
    license: null,
    open_issues_count: 0,
  };
  return { ...base, ...overrides } as RawRepository;
}

export const testSiteConfig: SiteConfig = {
  ownerLogin: "lormaigai",
  displayName: "lormaigai",
  introCopy: "Test intro copy.",
  topicCategoryMap: {
    "web-app": "Web Applications",
  },
};
