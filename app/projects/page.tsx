import type { Metadata } from "next";
import { Suspense } from "react";
import { overrides } from "@/data/overrides";
import { siteConfig } from "@/data/site";
import { getRepositories } from "@/lib/github/repositories";
import { ProjectsExplorer } from "./ProjectsExplorer";

export const metadata: Metadata = {
  title: "Projects",
  description: "A semantic, accessible list of every public repository.",
};

async function ProjectsContent() {
  const result = await getRepositories({ overrides, siteConfig });

  if (result.state === "error") {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-start justify-center gap-2 px-6 py-24">
        <h1 className="text-2xl font-semibold">
          Projects unavailable right now
        </h1>
        <p className="text-muted">
          {result.reason === "rate-limit"
            ? "GitHub's rate limit was reached while loading projects. Please try again in a little while."
            : "Something went wrong while loading projects from GitHub. Please try again shortly."}
        </p>
      </div>
    );
  }

  if (result.state === "empty") {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-start justify-center gap-2 px-6 py-24">
        <h1 className="text-2xl font-semibold">No projects yet</h1>
        <p className="text-muted">
          There are no public projects to show here yet.
        </p>
      </div>
    );
  }

  return (
    <>
      <h1 className="sr-only">Projects</h1>
      <ProjectsExplorer repos={result.repositories} />
    </>
  );
}

function ProjectsLoadingFallback() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-start justify-center gap-2 px-6 py-24">
      <p className="text-muted" role="status">
        Loading projects…
      </p>
    </div>
  );
}

export default function ProjectsPage() {
  return (
    <Suspense fallback={<ProjectsLoadingFallback />}>
      <ProjectsContent />
    </Suspense>
  );
}
