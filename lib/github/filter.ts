import type { NormalizedRepository } from "./types.ts";

/** GitHub's special profile-README repository — never part of the galaxy. */
const EXCLUDED_REPOSITORY_NAME = ".github";

/**
 * Fork policy (D012): forks are excluded unless includeFork is set.
 * Author-hidden repositories are always excluded.
 */
export function shouldIncludeRepository(repo: NormalizedRepository): boolean {
  if (repo.name === EXCLUDED_REPOSITORY_NAME) return false;
  if (repo.hidden) return false;
  if (repo.fork && !repo.includeFork) return false;
  return true;
}
