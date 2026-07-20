"use client";

import type { Planet } from "./model";

/**
 * DOM overlay labels for the solar system's planets — real anchors and
 * buttons (never WebGL text, per docs/VISUAL_LANGUAGE.md), positioned each
 * frame by SolarSystem's projection sync. Link planets navigate; content
 * planets (story/screenshots/releases) open the detail panel.
 */

interface PlanetLabelsProps {
  planets: Planet[];
  projectTitle: string;
  labelRefs: React.RefObject<(HTMLElement | null)[]>;
  /** Receives the click event so the caller can record the trigger element
   * for focus return when the panel closes. */
  onOpenPanel: (event: React.MouseEvent<HTMLButtonElement>) => void;
}

export function PlanetLabels({
  planets,
  projectTitle,
  labelRefs,
  onOpenPanel,
}: PlanetLabelsProps) {
  // Visual glyph stays compact (labels sit close together around a planet's
  // anchor point; a 44px-tall pill visibly overlaps its neighbors) — the
  // ~44px effective hit area comes from an invisible ::before overlay
  // instead, the same "glyph smaller than hit area" pattern used for stars
  // (docs/EXPERIENCE_SPEC.md).
  const pillClasses =
    "border-border bg-surface/85 text-foreground hover:border-accent relative inline-block rounded-full border px-2.5 py-1 text-xs backdrop-blur before:absolute before:-inset-2.5 before:content-['']";
  return (
    <div className="pointer-events-none absolute inset-0 z-10">
      {planets.map((planet, index) => (
        <div
          key={planet.type}
          ref={(element) => {
            labelRefs.current[index] = element;
          }}
          className="pointer-events-auto absolute top-0 left-0"
          style={{ display: "none" }}
        >
          {planet.href !== null ? (
            <a
              href={planet.href}
              aria-label={`${planet.label} — ${projectTitle}`}
              className={pillClasses}
            >
              {planet.label}
            </a>
          ) : (
            <button
              type="button"
              onClick={onOpenPanel}
              aria-label={`${planet.label} — open ${projectTitle} details`}
              className={pillClasses}
            >
              {planet.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
