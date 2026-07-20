// Relative + extensioned import so `node --test` can run this module's
// tests without bundler path aliases (same convention as lib/).
import { fnv1a } from "../../lib/layout/hash.ts";

/**
 * Star tones keyed to primary language (docs/VISUAL_LANGUAGE.md — final
 * values fixed in M4's design pass). Warm, stellar-spectrum tones with a
 * couple of cool counterpoints; deliberately not a neon "space UI" set.
 * Color is an enhancement only — language always appears as text in the
 * info card and accessible views.
 */

/** The eight fixed star tones (stellar spectrum, warm-leaning). */
export const STAR_TONES = [
  "#f6eedd", // warm white
  "#f3dfae", // pale gold
  "#eec98a", // gold
  "#e8ae7e", // amber
  "#e39a83", // coral
  "#d5bfa4", // dust
  "#cfdaf0", // blue-white
  "#a9c3ef", // soft blue
] as const;

/** Curated pins for common languages; anything else gets a stable
 * hash-assigned tone from the same set. */
const PINNED_TONES: Record<string, string> = {
  TypeScript: "#a9c3ef",
  JavaScript: "#eec98a",
  Python: "#f3dfae",
  HTML: "#e39a83",
  CSS: "#cfdaf0",
  Shell: "#f6eedd",
  Rust: "#e8ae7e",
  Go: "#cfdaf0",
};

/** Tone for repositories with no detected language ("uncharted" feel). */
export const UNKNOWN_LANGUAGE_TONE = "#b9c0cf";

/** Dark stars (dormant, or archived without an influence relationship —
 * docs/VISUAL_LANGUAGE.md): a cool slate clearly outside the warm stellar
 * set, dimmer than every language tone. Meaning is never color-only —
 * status is text in the info card, listbox, and accessible pages. */
export const DARK_STAR_TONE = "#5d6675";

/** Black-hole core (archived + authored influence): near-black — the
 * billboarded accretion ring carries the visibility (BlackHoles.tsx). */
export const BLACK_HOLE_CORE_TONE = "#141926";

/** Black-hole accretion ring tone — warm dust, framing legacy rather
 * than failure (docs/VISUAL_LANGUAGE.md restriction). */
export const BLACK_HOLE_RING_TONE = "#d5bfa4";

export function starTone(primaryLanguage: string | null): string {
  if (primaryLanguage === null) return UNKNOWN_LANGUAGE_TONE;
  const pinned = PINNED_TONES[primaryLanguage];
  if (pinned) return pinned;
  const index = fnv1a(`tone:${primaryLanguage}`) % STAR_TONES.length;
  return STAR_TONES[index] ?? UNKNOWN_LANGUAGE_TONE;
}

/**
 * Recent-activity brightness tiers (docs/VISUAL_LANGUAGE.md): brightness is
 * information — derived from pushedAt, never decorative. The gentle pulse
 * (motion allowed, ≤30-day tier only) oscillates around the tier value; under
 * reduced motion the static tier alone carries the signal.
 */
export function activityBrightness(pushedAt: string, now: Date): number {
  const days = (now.getTime() - new Date(pushedAt).getTime()) / 86_400_000;
  if (days <= 30) return 1;
  if (days <= 180) return 0.82;
  if (days <= 540) return 0.62;
  return 0.45;
}

/** True when the repository is in the pulsing (≤ 30 days) activity tier. */
export function isRecentlyActive(pushedAt: string, now: Date): boolean {
  return activityBrightness(pushedAt, now) === 1;
}
