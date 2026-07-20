import { NextResponse } from "next/server";
import { siteConfig } from "@/data/site";
import { createGithubClient } from "@/lib/github/client";
import { getRepositoryDetail } from "@/lib/github/detail";

/**
 * The single route handler for selection-phase repository detail (D013),
 * consumed by the galaxy's solar-system panel. Server-side only — the
 * client never talks to GitHub directly, and the optional GITHUB_TOKEN
 * stays inside createGithubClient. The underlying GitHub fetches carry the
 * shared 3600 s revalidation window (lib/github/client.ts), so this costs
 * GitHub requests per revalidation window, not per visitor.
 */

/** GitHub repository names are restricted to these characters
 * (docs/DATA_MODEL.md route-param note). */
const REPO_NAME_PATTERN = /^[A-Za-z0-9_.-]+$/;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ repository: string }> },
) {
  const { repository } = await params;
  if (!REPO_NAME_PATTERN.test(repository) || repository === ".github") {
    return NextResponse.json(
      {
        state: "error",
        reason: "api",
        message: "Invalid repository name.",
      },
      { status: 400 },
    );
  }

  const client = createGithubClient();
  const result = await getRepositoryDetail(
    client,
    siteConfig.ownerLogin,
    repository,
  );

  const status =
    result.state === "success"
      ? 200
      : result.reason === "rate-limit"
        ? 429
        : 502;
  return NextResponse.json(result, { status });
}
