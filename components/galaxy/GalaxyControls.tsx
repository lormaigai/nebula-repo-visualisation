"use client";

import Link from "next/link";
import { useId } from "react";
import type { NormalizedRepository } from "@/lib/github/types";
import {
  EMPTY_FILTERS,
  uniqueCategories,
  uniqueLanguages,
  type ProjectFilters,
} from "@/lib/projects/filter";
import { formatProjectStatus } from "@/lib/projects/labels";

/**
 * Galaxy search and filter DOM controls (M4): plain form controls layered
 * over the canvas, operable by mouse, touch, and keyboard. Filtering runs
 * client-side over already-loaded list data — never a GitHub request per
 * keystroke (docs/ARCHITECTURE.md). Same filter semantics as `/projects`.
 */

const STATUS_OPTIONS: NormalizedRepository["projectStatus"][] = [
  "active",
  "dormant",
  "archived",
  "experimental",
];

interface GalaxyControlsProps {
  repos: NormalizedRepository[];
  filters: ProjectFilters;
  onFiltersChange: (filters: ProjectFilters) => void;
  matchCount: number;
  totalCount: number;
}

export function GalaxyControls({
  repos,
  filters,
  onFiltersChange,
  matchCount,
  totalCount,
}: GalaxyControlsProps) {
  const searchId = useId();
  const languageId = useId();
  const categoryId = useId();
  const statusId = useId();
  const liveDemoId = useId();
  const featuredId = useId();

  const languages = uniqueLanguages(repos);
  const categories = uniqueCategories(repos);
  const hasActiveFilters =
    filters.search !== "" ||
    filters.language !== null ||
    filters.category !== null ||
    filters.status !== null ||
    filters.hasLiveDemo ||
    filters.featured;

  return (
    // z-20: interactive controls always paint above the passive
    // (pointer-events-none) info card, which sits at z-10.
    <div className="pointer-events-none absolute top-4 right-4 left-4 z-20 flex flex-wrap items-start justify-between gap-3">
      <form
        role="search"
        aria-label="Search and filter the galaxy"
        onSubmit={(event) => event.preventDefault()}
        className="border-border bg-surface/85 pointer-events-auto flex max-w-md min-w-64 flex-1 flex-col gap-3 rounded-lg border p-3 backdrop-blur"
      >
        <div className="flex flex-col gap-1">
          <label htmlFor={searchId} className="text-sm font-medium">
            Search stars
          </label>
          <input
            id={searchId}
            type="search"
            value={filters.search}
            onChange={(event) =>
              onFiltersChange({ ...filters, search: event.target.value })
            }
            placeholder="Name, description, language, topic…"
            className="border-border bg-background min-h-11 rounded border px-3 py-2 text-sm"
          />
        </div>

        <details className="group">
          <summary className="text-muted hover:text-foreground flex min-h-11 cursor-pointer items-center rounded text-sm font-medium">
            Filters
            {hasActiveFilters ? (
              <span className="text-accent"> (active)</span>
            ) : null}
          </summary>
          <div className="mt-3 flex flex-col gap-3">
            <div className="flex flex-col gap-1">
              <label htmlFor={languageId} className="text-sm font-medium">
                Language
              </label>
              <select
                id={languageId}
                value={filters.language ?? ""}
                onChange={(event) =>
                  onFiltersChange({
                    ...filters,
                    language:
                      event.target.value === "" ? null : event.target.value,
                  })
                }
                className="border-border bg-background min-h-11 rounded border px-3 py-2 text-sm"
              >
                <option value="">All languages</option>
                {languages.map((language) => (
                  <option key={language} value={language}>
                    {language}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor={categoryId} className="text-sm font-medium">
                Constellation
              </label>
              <select
                id={categoryId}
                value={filters.category ?? ""}
                onChange={(event) =>
                  onFiltersChange({
                    ...filters,
                    category:
                      event.target.value === "" ? null : event.target.value,
                  })
                }
                className="border-border bg-background min-h-11 rounded border px-3 py-2 text-sm"
              >
                <option value="">All constellations</option>
                {categories.map((category) => (
                  <option key={category} value={category}>
                    {category}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor={statusId} className="text-sm font-medium">
                Status
              </label>
              <select
                id={statusId}
                value={filters.status ?? ""}
                onChange={(event) =>
                  onFiltersChange({
                    ...filters,
                    status:
                      event.target.value === ""
                        ? null
                        : (event.target
                            .value as NormalizedRepository["projectStatus"]),
                  })
                }
                className="border-border bg-background min-h-11 rounded border px-3 py-2 text-sm"
              >
                <option value="">All statuses</option>
                {STATUS_OPTIONS.map((status) => (
                  <option key={status} value={status}>
                    {formatProjectStatus(status)}
                  </option>
                ))}
              </select>
            </div>

            <label
              htmlFor={liveDemoId}
              className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium"
            >
              <input
                id={liveDemoId}
                type="checkbox"
                checked={filters.hasLiveDemo}
                onChange={(event) =>
                  onFiltersChange({
                    ...filters,
                    hasLiveDemo: event.target.checked,
                  })
                }
                className="h-6 w-6"
              />
              Has live demo
            </label>

            <label
              htmlFor={featuredId}
              className="flex min-h-11 cursor-pointer items-center gap-2 text-sm font-medium"
            >
              <input
                id={featuredId}
                type="checkbox"
                checked={filters.featured}
                onChange={(event) =>
                  onFiltersChange({
                    ...filters,
                    featured: event.target.checked,
                  })
                }
                className="h-6 w-6"
              />
              Featured
            </label>

            {/* Always rendered: unmounting on click would drop keyboard
                focus (the M3 accessibility finding — AUDIT_LOG.md Entry 8). */}
            <button
              type="button"
              onClick={() => onFiltersChange(EMPTY_FILTERS)}
              className="border-border hover:border-accent inline-flex min-h-11 items-center self-start rounded border px-3 py-2 text-sm"
            >
              Clear filters
            </button>
          </div>
        </details>

        <p aria-live="polite" aria-atomic="true" className="text-muted text-xs">
          {matchCount} of {totalCount} star{totalCount === 1 ? "" : "s"} shown
        </p>
      </form>

      <Link
        href="/projects"
        className="border-border bg-surface/85 text-muted hover:text-foreground hover:border-accent pointer-events-auto inline-flex min-h-11 items-center rounded-lg border px-3 py-2 text-sm backdrop-blur"
      >
        Prefer a list? Browse projects
      </Link>
    </div>
  );
}
