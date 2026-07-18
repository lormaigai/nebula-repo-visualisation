import type { RepoOverride } from "@/lib/github/types";

/**
 * Author-curated per-repository overrides (docs/DATA_MODEL.md), keyed by
 * `owner/name`. Merged with GitHub-derived data in the normalization layer;
 * a key matching no fetched repository produces a build-time warning.
 */
export const overrides: Record<string, RepoOverride> = {};
