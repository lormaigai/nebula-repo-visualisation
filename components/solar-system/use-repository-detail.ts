"use client";

import { useEffect, useState } from "react";
import type {
  FetchRepositoryDetailResult,
  GithubErrorReason,
  RepositoryDetail,
} from "@/lib/github/types";

/**
 * Client hook for the selection-phase detail fetch (D013): loads only when
 * a repository is actually selected, via the single server route handler.
 * Distinct loading / success / error states — the panel renders each
 * honestly (docs/ARCHITECTURE.md).
 */

export type DetailState =
  | { state: "idle" }
  | { state: "loading" }
  | { state: "success"; detail: RepositoryDetail }
  | { state: "error"; reason: GithubErrorReason };

/** Module-lifetime cache so re-selecting a star doesn't refetch. It
 * survives /universe unmount/remount (client-side route changes keep the
 * module graph); only a full page load clears it. Fine at portfolio
 * scale — entries are small and bounded by the repository count. */
const detailCache = new Map<string, RepositoryDetail>();

export function useRepositoryDetail(repoName: string | null): DetailState {
  // Only async outcomes live in state; idle/cached/loading are derived, so
  // the effect never sets state synchronously.
  const [settled, setSettled] = useState<{
    name: string;
    result: DetailState;
  } | null>(null);

  useEffect(() => {
    if (repoName === null || detailCache.has(repoName)) return;

    const controller = new AbortController();
    fetch(`/api/repository-detail/${repoName}`, { signal: controller.signal })
      .then(async (response) => {
        const result = (await response.json()) as FetchRepositoryDetailResult;
        if (controller.signal.aborted) return;
        if (result.state === "success") {
          detailCache.set(repoName, result.detail);
          setSettled({
            name: repoName,
            result: { state: "success", detail: result.detail },
          });
        } else {
          setSettled({
            name: repoName,
            result: { state: "error", reason: result.reason },
          });
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setSettled({
            name: repoName,
            result: { state: "error", reason: "network" },
          });
        }
      });
    return () => controller.abort();
  }, [repoName]);

  if (repoName === null) return { state: "idle" };
  const cached = detailCache.get(repoName);
  if (cached) return { state: "success", detail: cached };
  if (settled !== null && settled.name === repoName) return settled.result;
  return { state: "loading" };
}
