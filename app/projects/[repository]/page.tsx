import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { overrides } from "@/data/overrides";
import { siteConfig } from "@/data/site";
import { createGithubClient } from "@/lib/github/client";
import { getRepositoryDetail } from "@/lib/github/detail";
import { getRepositories } from "@/lib/github/repositories";
import type {
  GithubErrorReason,
  NormalizedRepository,
  PullRequestInfo,
  ReleaseInfo,
} from "@/lib/github/types";
import {
  formatProjectStatus,
  repoNameFromFullName,
} from "@/lib/projects/labels";

interface PageProps {
  params: Promise<{ repository: string }>;
}

type FindRepositoryResult =
  | { state: "found"; repo: NormalizedRepository; all: NormalizedRepository[] }
  | { state: "not-found" }
  | { state: "error"; reason: GithubErrorReason };

/**
 * generateMetadata() and the page component both need the repository list;
 * React's cache() guarantees they share one fetch per request instead of
 * relying on Next's fetch-level memoization applying through Octokit's
 * custom fetch wrapper (client.ts) — a chain worth making explicit rather
 * than assuming.
 */
const getCachedRepositories = cache(() =>
  getRepositories({ overrides, siteConfig }),
);

/**
 * A failed repository-list fetch is never treated as "not found" — those are
 * two different honest states (docs/ARCHITECTURE.md). Conflating them would
 * 404 a real project page during a transient GitHub outage or rate limit.
 */
async function findRepository(name: string): Promise<FindRepositoryResult> {
  const result = await getCachedRepositories();
  if (result.state === "error")
    return { state: "error", reason: result.reason };
  if (result.state === "empty") return { state: "not-found" };
  const repo = result.repositories.find((candidate) => candidate.name === name);
  if (!repo) return { state: "not-found" };
  return { state: "found", repo, all: result.repositories };
}

export async function generateStaticParams() {
  const result = await getRepositories({ overrides, siteConfig });
  if (result.state !== "success") return [];
  return result.repositories.map((repo) => ({ repository: repo.name }));
}

export async function generateMetadata({
  params,
}: PageProps): Promise<Metadata> {
  const { repository } = await params;
  const found = await findRepository(repository);
  if (found.state === "not-found") return { title: "Project not found" };
  if (found.state === "error") return { title: "Project unavailable" };

  const { repo } = found;
  const title = repo.customTitle ?? repo.name;
  const description =
    repo.customSummary ?? repo.description ?? `${title} on Nebula.`;

  return {
    title,
    description,
    openGraph: {
      title,
      description,
      type: "article",
      url: `/projects/${repo.name}`,
    },
  };
}

function languageBreakdown(
  languages: Record<string, number>,
): { language: string; percent: number }[] {
  const total = Object.values(languages).reduce((sum, bytes) => sum + bytes, 0);
  if (total === 0) return [];
  return Object.entries(languages)
    .map(([language, bytes]) => ({
      language,
      percent: Math.round((bytes / total) * 1000) / 10,
    }))
    .sort((a, b) => b.percent - a.percent);
}

function RelatedProjectLinks({
  fullNames,
  all,
}: {
  fullNames: string[];
  all: NormalizedRepository[];
}) {
  const knownNames = new Set(all.map((repo) => repo.name));
  return (
    <ul className="flex flex-col gap-1">
      {fullNames.map((fullName) => {
        const name = repoNameFromFullName(fullName);
        return (
          <li key={fullName}>
            {knownNames.has(name) ? (
              <Link
                href={`/projects/${name}`}
                className="hover:text-accent underline"
              >
                {name}
              </Link>
            ) : (
              <span className="text-muted">{name}</span>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function ReleasesList({ releases }: { releases: ReleaseInfo[] }) {
  return (
    <ul className="flex flex-col gap-1">
      {releases.map((release) => (
        <li key={release.url}>
          <a href={release.url} className="hover:text-accent underline">
            {release.name ?? release.tagName}
          </a>
          {release.publishedAt ? (
            <span className="text-muted">
              {" "}
              — {new Date(release.publishedAt).toLocaleDateString()}
            </span>
          ) : null}
          {release.prerelease ? (
            <span className="text-muted"> (pre-release)</span>
          ) : null}
        </li>
      ))}
    </ul>
  );
}

function PullRequestsList({
  pullRequests,
}: {
  pullRequests: PullRequestInfo[];
}) {
  return (
    <ul className="flex flex-col gap-1">
      {pullRequests.map((pr) => (
        <li key={pr.url}>
          <a href={pr.url} className="hover:text-accent underline">
            #{pr.number} {pr.title}
          </a>
        </li>
      ))}
    </ul>
  );
}

export default async function ProjectDetailPage({ params }: PageProps) {
  const { repository } = await params;
  const found = await findRepository(repository);

  if (found.state === "not-found") notFound();

  if (found.state === "error") {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-start justify-center gap-2 px-6 py-24">
        <h1 className="text-2xl font-semibold">
          Project unavailable right now
        </h1>
        <p className="text-muted">
          {found.reason === "rate-limit"
            ? "GitHub's rate limit was reached while loading this project. Please try again in a little while."
            : "Something went wrong while loading this project from GitHub. Please try again shortly."}
        </p>
        <Link href="/projects" className="hover:text-accent underline">
          Browse all projects
        </Link>
      </div>
    );
  }

  const { repo, all } = found;

  const client = createGithubClient();
  const detailResult = await getRepositoryDetail(
    client,
    siteConfig.ownerLogin,
    repo.name,
  );
  const detail = detailResult.state === "success" ? detailResult.detail : null;

  const title = repo.customTitle ?? repo.name;
  const summary = repo.customSummary ?? repo.description;
  const showRawDescription = Boolean(
    repo.customSummary &&
    repo.description &&
    repo.customSummary !== repo.description,
  );

  const demoUrl = repo.customDemoUrl ?? repo.homepageUrl;
  const languages = detail ? languageBreakdown(detail.languages) : [];

  return (
    <article className="mx-auto flex w-full max-w-3xl flex-col gap-8 px-6 py-16">
      <header className="flex flex-col gap-2">
        <h1 className="text-3xl font-semibold tracking-tight">{title}</h1>
        {summary && <p className="text-muted text-lg">{summary}</p>}
        {showRawDescription && (
          <p className="text-muted text-sm">{repo.description}</p>
        )}
        <p className="text-muted text-sm">
          Status: {formatProjectStatus(repo.projectStatus)} · Category:{" "}
          {repo.category}
          {repo.primaryLanguage
            ? ` · Primary language: ${repo.primaryLanguage}`
            : ""}
        </p>
        {repo.featured && (
          <p className="text-sm font-medium">Featured project</p>
        )}
        {repo.award && (
          <p className="text-sm font-medium">Award: {repo.award}</p>
        )}
        {repo.isComet && (
          <p className="text-muted text-sm">
            Experimental or recently started project.
          </p>
        )}
      </header>

      {!detail && (
        <p className="border-border bg-surface rounded border p-3 text-sm">
          Some project details (README, releases, open pull requests, language
          breakdown) couldn&apos;t be loaded right now
          {detailResult.state === "error" &&
          detailResult.reason === "rate-limit"
            ? " — GitHub's rate limit was reached."
            : "."}
        </p>
      )}

      <nav aria-label="Project links" className="flex flex-wrap gap-4 text-sm">
        <a href={repo.repositoryUrl} className="hover:text-accent underline">
          Source code
        </a>
        {demoUrl && repo.hasLiveDemo && (
          <a href={demoUrl} className="hover:text-accent underline">
            Live demo
          </a>
        )}
        {repo.documentationUrl && (
          <a
            href={repo.documentationUrl}
            className="hover:text-accent underline"
          >
            Documentation
          </a>
        )}
        {repo.architectureUrl && (
          <a
            href={repo.architectureUrl}
            className="hover:text-accent underline"
          >
            Architecture
          </a>
        )}
        {repo.devlogUrl && (
          <a href={repo.devlogUrl} className="hover:text-accent underline">
            Devlog
          </a>
        )}
      </nav>

      {languages.length > 0 && (
        <section
          aria-labelledby="languages-heading"
          className="flex flex-col gap-2"
        >
          <h2
            id="languages-heading"
            className="text-xl font-semibold tracking-tight"
          >
            Languages
          </h2>
          <ul className="text-sm">
            {languages.map(({ language, percent }) => (
              <li key={language}>
                {language}: {percent}%
              </li>
            ))}
          </ul>
        </section>
      )}

      {repo.screenshots && repo.screenshots.length > 0 && (
        <section
          aria-labelledby="screenshots-heading"
          className="flex flex-col gap-2"
        >
          <h2
            id="screenshots-heading"
            className="text-xl font-semibold tracking-tight"
          >
            Screenshots
          </h2>
          <div className="flex flex-col gap-4">
            {repo.screenshots.map((screenshot) => (
              // eslint-disable-next-line @next/next/no-img-element -- external, author-provided override URLs
              <img
                key={screenshot.url}
                src={screenshot.url}
                alt={screenshot.alt}
                className="border-border rounded border"
              />
            ))}
          </div>
        </section>
      )}

      {detail?.readme && (
        <section
          aria-labelledby="readme-heading"
          className="flex flex-col gap-2"
        >
          <h2
            id="readme-heading"
            className="text-xl font-semibold tracking-tight"
          >
            README
          </h2>
          <div
            className="prose-readme"
            dangerouslySetInnerHTML={{ __html: detail.readme.html }}
          />
        </section>
      )}

      {detail && detail.releases.length > 0 && (
        <section
          aria-labelledby="releases-heading"
          className="flex flex-col gap-2"
        >
          <h2
            id="releases-heading"
            className="text-xl font-semibold tracking-tight"
          >
            Releases
          </h2>
          <ReleasesList releases={detail.releases} />
        </section>
      )}

      {detail && detail.openPullRequests.length > 0 && (
        <section aria-labelledby="prs-heading" className="flex flex-col gap-2">
          <h2 id="prs-heading" className="text-xl font-semibold tracking-tight">
            Open pull requests
          </h2>
          <PullRequestsList pullRequests={detail.openPullRequests} />
        </section>
      )}

      {repo.relationships.length > 0 && (
        <section
          aria-labelledby="relationships-heading"
          className="flex flex-col gap-2"
        >
          <h2
            id="relationships-heading"
            className="text-xl font-semibold tracking-tight"
          >
            Related projects
          </h2>
          <RelatedProjectLinks fullNames={repo.relationships} all={all} />
        </section>
      )}

      {repo.influencedProjects.length > 0 && (
        <section
          aria-labelledby="influence-heading"
          className="flex flex-col gap-2"
        >
          <h2
            id="influence-heading"
            className="text-xl font-semibold tracking-tight"
          >
            Legacy
          </h2>
          <p className="text-muted text-sm">
            This project&apos;s ideas live on in:
          </p>
          <RelatedProjectLinks fullNames={repo.influencedProjects} all={all} />
        </section>
      )}
    </article>
  );
}
