"use client";

import Link from "next/link";
import { useEffect, useId, useRef } from "react";
import type { StarView } from "../galaxy/Galaxy";
import { formatProjectStatus } from "@/lib/projects/labels";
import type { DetailState } from "./use-repository-detail";
import { MAX_RENDERED_PR_COMETS } from "./model";

/**
 * The solar system's DOM detail panel — a native <dialog> shown modally,
 * so focus trapping, Escape-to-close, and top-layer stacking are the
 * platform's own (docs/EXPERIENCE_SPEC.md: focus moves in on open, is
 * trapped while open, returns to the trigger on close; Escape closes the
 * innermost layer first). Carries the full open-PR list — the canvas
 * renders at most MAX_RENDERED_PR_COMETS comets.
 */

interface DetailPanelProps {
  open: boolean;
  star: StarView;
  detailState: DetailState;
  /** Fired for every close path: close button, Escape (native cancel),
   * and backdrop click. The parent restores focus to the trigger. */
  onClose: () => void;
}

export function DetailPanel({
  open,
  star,
  detailState,
  onClose,
}: DetailPanelProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const { repo } = star;

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    else if (!open && dialog.open) dialog.close();
  }, [open]);

  const title = repo.customTitle ?? repo.name;
  const summary = repo.customSummary ?? repo.description;

  const links: { label: string; href: string }[] = [
    { label: "Source code", href: repo.repositoryUrl },
  ];
  const demoUrl = repo.customDemoUrl ?? repo.homepageUrl;
  if (repo.hasLiveDemo && demoUrl) {
    links.push({ label: "Live demo", href: demoUrl });
  }
  if (repo.documentationUrl) {
    links.push({ label: "Documentation", href: repo.documentationUrl });
  }
  if (repo.architectureUrl) {
    links.push({ label: "Architecture", href: repo.architectureUrl });
  }
  if (repo.devlogUrl) {
    links.push({ label: "Devlog", href: repo.devlogUrl });
  }

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        // A backdrop click lands on the <dialog> element itself AND
        // outside its box — the coordinate check keeps clicks in the
        // dialog's own padding/scrollbar gutter from closing it.
        const dialog = dialogRef.current;
        if (event.target !== dialog || !dialog) return;
        const rect = dialog.getBoundingClientRect();
        const insideBox =
          event.clientX >= rect.left &&
          event.clientX <= rect.right &&
          event.clientY >= rect.top &&
          event.clientY <= rect.bottom;
        if (!insideBox) dialog.close();
      }}
      className="border-border bg-surface text-foreground my-4 mr-4 ml-auto h-[calc(100dvh-2rem)] w-96 max-w-[92vw] rounded-xl border p-0 backdrop:bg-black/40"
      data-testid="detail-panel"
    >
      <div className="flex h-full flex-col gap-4 overflow-y-auto p-5">
        <div className="flex items-start justify-between gap-3">
          <h2 id={titleId} className="text-lg font-semibold">
            {title}
          </h2>
          <button
            type="button"
            onClick={() => dialogRef.current?.close()}
            aria-label="Close project details"
            className="border-border text-muted hover:text-foreground hover:border-accent inline-flex min-h-11 min-w-11 items-center justify-center rounded border px-2 text-xs"
          >
            Close
          </button>
        </div>

        <p className="text-muted text-xs">
          {formatProjectStatus(repo.projectStatus)} · {repo.category}
          {repo.primaryLanguage ? ` · ${repo.primaryLanguage}` : ""}
          {repo.award ? ` · ${repo.award}` : ""}
        </p>

        {summary && (
          <p className="text-muted text-sm leading-relaxed">{summary}</p>
        )}

        <nav aria-label="Project links" className="flex flex-wrap gap-2">
          {links.map((link) => (
            <a
              key={link.label}
              href={link.href}
              className="border-border hover:border-accent inline-flex min-h-11 items-center rounded-full border px-3.5 text-xs"
            >
              {link.label}
            </a>
          ))}
          <Link
            href={`/projects/${repo.name}`}
            className="bg-accent text-background inline-flex min-h-11 items-center rounded-full px-3.5 text-xs font-medium hover:opacity-90"
          >
            Open full page
          </Link>
        </nav>

        {detailState.state === "loading" && (
          <p role="status" className="text-muted text-sm">
            Loading project details…
          </p>
        )}

        {detailState.state === "error" && (
          <p role="status" className="text-muted text-sm">
            {detailState.reason === "rate-limit"
              ? "GitHub's rate limit was reached while loading details. The links above still work — try again in a little while."
              : "Project details couldn't be loaded right now. The links above still work."}
          </p>
        )}

        {detailState.state === "success" && (
          <>
            {detailState.detail.releases.length > 0 && (
              <section aria-labelledby={`${titleId}-releases`}>
                <h3
                  id={`${titleId}-releases`}
                  className="text-sm font-semibold"
                >
                  Releases
                </h3>
                <ul className="mt-2 flex flex-col gap-1.5">
                  {detailState.detail.releases.map((release) => (
                    <li key={release.tagName} className="text-xs">
                      <a
                        href={release.url}
                        className="text-accent hover:underline"
                      >
                        {release.name ?? release.tagName}
                      </a>
                      {release.publishedAt && (
                        <span className="text-muted">
                          {" "}
                          ·{" "}
                          {new Date(release.publishedAt).toLocaleDateString(
                            "en-US",
                            { dateStyle: "medium" },
                          )}
                        </span>
                      )}
                      {release.prerelease && (
                        <span className="text-muted"> · pre-release</span>
                      )}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <section aria-labelledby={`${titleId}-prs`}>
              <h3 id={`${titleId}-prs`} className="text-sm font-semibold">
                Open pull requests ({detailState.detail.openPullRequests.length}
                )
              </h3>
              {detailState.detail.openPullRequests.length === 0 ? (
                <p className="text-muted mt-2 text-xs">
                  No open pull requests.
                </p>
              ) : (
                <>
                  <ul className="mt-2 flex flex-col gap-1.5">
                    {detailState.detail.openPullRequests.map((pull) => (
                      <li key={pull.number} className="text-xs">
                        <a
                          href={pull.url}
                          className="text-accent hover:underline"
                        >
                          #{pull.number} {pull.title}
                        </a>
                      </li>
                    ))}
                  </ul>
                  {detailState.detail.openPullRequests.length >
                    MAX_RENDERED_PR_COMETS && (
                    <p className="text-muted mt-2 text-xs">
                      The galaxy shows the first {MAX_RENDERED_PR_COMETS} as
                      comets; all {detailState.detail.openPullRequests.length}{" "}
                      are listed here.
                    </p>
                  )}
                </>
              )}
            </section>
          </>
        )}
      </div>
    </dialog>
  );
}
