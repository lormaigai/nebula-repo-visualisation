"use client";

import { useId } from "react";
import { formatMonthIndex, type TimelineBounds } from "./effects-model";

/**
 * The timeline scrubber (docs/EXPERIENCE_SPEC.md): a labeled native
 * range input — fully keyboard-operable for free — that filters the
 * galaxy to repositories created by the end of the chosen month, driven
 * by real `createdAt` data. Month granularity keeps the control
 * meaningful for young portfolios (a single-year history still scrubs).
 * The `/projects` date-grouped view is the non-WebGL equivalent. There
 * is no animated playback, so there is nothing extra to disable under
 * reduced motion; the filter itself always works.
 */

interface TimelineProps {
  bounds: TimelineBounds;
  /** Selected cutoff month index; null = the present (everything visible). */
  value: number | null;
  onChange: (month: number | null) => void;
}

export function Timeline({ bounds, value, onChange }: TimelineProps) {
  const inputId = useId();
  const month = value ?? bounds.maxMonth;
  return (
    <div className="border-border bg-surface/85 pointer-events-auto flex flex-col gap-1 rounded-lg border p-3 backdrop-blur">
      <label htmlFor={inputId} className="text-sm font-medium">
        Timeline
      </label>
      <input
        id={inputId}
        type="range"
        min={bounds.minMonth}
        max={bounds.maxMonth}
        step={1}
        value={month}
        aria-valuetext={`Repositories created through ${formatMonthIndex(month)}`}
        onChange={(event) => {
          const next = Number(event.target.value);
          onChange(next >= bounds.maxMonth ? null : next);
        }}
        className="accent-accent w-48"
        data-testid="timeline-scrubber"
      />
      <p className="text-muted text-xs" data-testid="timeline-caption">
        {value === null
          ? "Showing the whole universe"
          : `Universe as of ${formatMonthIndex(month)}`}
      </p>
    </div>
  );
}
