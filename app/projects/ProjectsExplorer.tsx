"use client";

import Link from "next/link";
import { useId, useMemo, useState } from "react";
import type { NormalizedRepository } from "@/lib/github/types";
import { formatProjectStatus } from "@/lib/projects/labels";
import {
  EMPTY_FILTERS,
  groupByYear,
  matchesFilters,
  uniqueCategories,
  uniqueLanguages,
  type ProjectFilters,
} from "@/lib/projects/filter";

const STATUS_OPTIONS: NormalizedRepository["projectStatus"][] = [
  "active",
  "dormant",
  "archived",
  "experimental",
];

export function ProjectsExplorer({ repos }: { repos: NormalizedRepository[] }) {
  const [filters, setFilters] = useState<ProjectFilters>(EMPTY_FILTERS);
  const searchId = useId();
  const languageId = useId();
  const categoryId = useId();
  const statusId = useId();
  const liveDemoId = useId();
  const featuredId = useId();

  const languages = useMemo(() => uniqueLanguages(repos), [repos]);
  const categories = useMemo(() => uniqueCategories(repos), [repos]);
  const filtered = useMemo(
    () => repos.filter((repo) => matchesFilters(repo, filters)),
    [repos, filters],
  );
  const groups = useMemo(() => groupByYear(filtered), [filtered]);

  return (
    <div className="mx-auto flex w-full max-w-5xl flex-col gap-8 px-6 py-16">
      <form
        role="search"
        aria-label="Filter projects"
        onSubmit={(event) => event.preventDefault()}
        className="border-border flex flex-col gap-4 rounded-lg border p-4 sm:flex-row sm:flex-wrap sm:items-end"
      >
        <div className="flex flex-1 flex-col gap-1">
          <label htmlFor={searchId} className="text-sm font-medium">
            Search
          </label>
          <input
            id={searchId}
            type="search"
            value={filters.search}
            onChange={(event) =>
              setFilters((prev) => ({ ...prev, search: event.target.value }))
            }
            placeholder="Name, description, language, topic…"
            className="border-border bg-background min-h-11 rounded border px-3 py-2 text-sm"
          />
        </div>

        <div className="flex flex-col gap-1">
          <label htmlFor={languageId} className="text-sm font-medium">
            Language
          </label>
          <select
            id={languageId}
            value={filters.language ?? ""}
            onChange={(event) =>
              setFilters((prev) => ({
                ...prev,
                language: event.target.value === "" ? null : event.target.value,
              }))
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
            Category
          </label>
          <select
            id={categoryId}
            value={filters.category ?? ""}
            onChange={(event) =>
              setFilters((prev) => ({
                ...prev,
                category: event.target.value === "" ? null : event.target.value,
              }))
            }
            className="border-border bg-background min-h-11 rounded border px-3 py-2 text-sm"
          >
            <option value="">All categories</option>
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
              setFilters((prev) => ({
                ...prev,
                status:
                  event.target.value === ""
                    ? null
                    : (event.target
                        .value as NormalizedRepository["projectStatus"]),
              }))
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
              setFilters((prev) => ({
                ...prev,
                hasLiveDemo: event.target.checked,
              }))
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
              setFilters((prev) => ({
                ...prev,
                featured: event.target.checked,
              }))
            }
            className="h-6 w-6"
          />
          Featured
        </label>

        <button
          type="button"
          onClick={() => setFilters(EMPTY_FILTERS)}
          className="border-border hover:border-accent inline-flex min-h-11 items-center rounded border px-3 py-2 text-sm"
        >
          Clear filters
        </button>
      </form>

      <p aria-live="polite" aria-atomic="true" className="text-muted text-sm">
        {filtered.length} of {repos.length} project
        {repos.length === 1 ? "" : "s"}
      </p>

      {groups.length === 0 && (
        <p className="text-muted">No projects match the current filters.</p>
      )}

      {groups.map((group) => (
        <section
          key={group.year}
          aria-labelledby={`year-${group.year}`}
          className="flex flex-col gap-4"
        >
          <h2
            id={`year-${group.year}`}
            className="text-xl font-semibold tracking-tight"
          >
            {group.year}
          </h2>
          <ul className="flex flex-col gap-4">
            {group.repositories.map((repo) => (
              <li key={repo.id} className="border-border rounded-lg border p-4">
                <h3 className="text-lg font-medium">
                  <Link
                    href={`/projects/${repo.name}`}
                    className="hover:text-accent hover:underline"
                  >
                    {repo.customTitle ?? repo.name}
                  </Link>
                </h3>
                <p className="text-muted mt-1 text-sm">
                  {repo.customSummary ??
                    repo.description ??
                    "No description provided."}
                </p>
                <p className="text-muted mt-2 text-xs">
                  Status: {formatProjectStatus(repo.projectStatus)} · Category:{" "}
                  {repo.category}
                  {repo.primaryLanguage
                    ? ` · Language: ${repo.primaryLanguage}`
                    : ""}
                  {repo.hasLiveDemo ? " · Live demo available" : ""}
                  {repo.featured ? " · Featured" : ""}
                </p>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
