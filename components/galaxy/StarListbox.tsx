"use client";

import { useId } from "react";
import { formatProjectStatus } from "@/lib/projects/labels";
import type { StarView } from "./Galaxy";

/**
 * The galaxy's single-Tab-stop composite widget (docs/EXPERIENCE_SPEC.md):
 * a DOM listbox mirroring the visible stars in stable order, navigated with
 * `aria-activedescendant`. Arrow keys and Home/End move the active star;
 * Tab moves past the whole galaxy in one step. The visible focus indicator
 * is the positioned focus ring over the star itself (rendered by Galaxy);
 * the options are screen-reader content. Enter/Space selects the active
 * star (docs/EXPERIENCE_SPEC.md "Star selection").
 */

interface StarListboxProps {
  /** Visible (filter-matching) stars in stable order. */
  stars: StarView[];
  /** Always a valid visible star id (or null when nothing is visible) —
   * Galaxy derives the fallback when filters exclude the raw selection. */
  activeId: number | null;
  onActiveIdChange: (id: number | null) => void;
  onFocusChange: (focused: boolean) => void;
  /** The star whose solar system is currently open (?repo=), or null.
   * Drives aria-selected — actual selection state, NOT the arrow-key
   * cursor, which aria-activedescendant already conveys. Conflating the
   * two left screen-reader users unable to tell which project was open
   * while browsing other options (M5 accessibility-review finding). */
  selectedId: number | null;
  /** Selects the active star (Enter/Space). */
  onSelect: (id: number) => void;
  /** The listbox element — Galaxy uses it as the focus-return fallback. */
  listboxRef: React.RefObject<HTMLDivElement | null>;
}

export function StarListbox({
  stars,
  activeId,
  onActiveIdChange,
  onFocusChange,
  selectedId,
  onSelect,
  listboxRef,
}: StarListboxProps) {
  const instructionsId = useId();
  const activeIndex = stars.findIndex((star) => star.repo.id === activeId);

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (stars.length === 0) return;
    const current = activeIndex === -1 ? 0 : activeIndex;
    let next: number | null = null;
    switch (event.key) {
      case "ArrowDown":
      case "ArrowRight":
        next = Math.min(current + 1, stars.length - 1);
        break;
      case "ArrowUp":
      case "ArrowLeft":
        next = Math.max(current - 1, 0);
        break;
      case "Home":
        next = 0;
        break;
      case "End":
        next = stars.length - 1;
        break;
      case "Enter":
      case " ":
        event.preventDefault();
        if (activeId !== null) onSelect(activeId);
        return;
      default:
        return;
    }
    event.preventDefault();
    const star = stars[next];
    if (star) onActiveIdChange(star.repo.id);
  };

  return (
    <>
      {/* Instructions live outside the listbox — role="listbox" permits
          only option children — and are referenced via aria-describedby. */}
      <p id={instructionsId} className="sr-only">
        One entry per repository star. Use the arrow keys to move between stars;
        Home and End jump to the first and last star.
      </p>
      {/* Short, *stable* accessible name; the changing result count is
          announced by the controls' aria-live region instead — a name that
          changed on every filter keystroke was noisy or silent depending
          on the screen reader (M4 accessibility-review finding). */}
      <div
        ref={listboxRef}
        role="listbox"
        tabIndex={0}
        aria-label="Stars in the galaxy"
        aria-describedby={instructionsId}
        aria-activedescendant={
          activeId !== null && activeIndex !== -1
            ? `galaxy-star-${activeId}`
            : undefined
        }
        onKeyDown={onKeyDown}
        onFocus={() => onFocusChange(true)}
        onBlur={() => onFocusChange(false)}
        className="sr-only"
        data-testid="star-listbox"
      >
        {stars.map((star) => (
          <div
            key={star.repo.id}
            id={`galaxy-star-${star.repo.id}`}
            role="option"
            aria-selected={star.repo.id === selectedId}
          >
            {star.repo.customTitle ?? star.repo.name},{" "}
            {star.repo.primaryLanguage ?? "no language detected"},{" "}
            {formatProjectStatus(star.repo.projectStatus)},{" "}
            {star.repo.category} constellation.{" "}
            {star.repo.id === selectedId ? "Currently open. " : ""}
            {/* Text equivalents of the M6 canvas treatments — meaning is
                never shape/color-only (docs/VISUAL_LANGUAGE.md). */}
            {star.repo.isComet ? "New or experimental. " : ""}
            {star.repo.isBlackHole ? "Influential archived project. " : ""}
            {star.repo.customSummary ?? star.repo.description ?? ""}
          </div>
        ))}
      </div>
    </>
  );
}
