import type { Metadata } from "next";
import Link from "next/link";
import { Suspense } from "react";
import { overrides } from "@/data/overrides";
import { siteConfig } from "@/data/site";
import { getRepositories } from "@/lib/github/repositories";
import { UniverseClient } from "./UniverseClient";

const universeDescription = "The 3D galaxy view of every repository as a star.";

export const metadata: Metadata = {
  title: "Universe",
  description: universeDescription,
  openGraph: {
    title: "Universe",
    description: universeDescription,
    type: "website",
    url: "/universe",
  },
};

async function UniverseContent() {
  const result = await getRepositories({ overrides, siteConfig });

  if (result.state === "error") {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-start justify-center gap-2 px-6 py-24">
        <h2 className="text-2xl font-semibold">
          The galaxy can&apos;t load right now
        </h2>
        <p className="text-muted">
          {result.reason === "rate-limit"
            ? "GitHub's rate limit was reached while loading repositories. Please try again in a little while."
            : "Something went wrong while loading repositories from GitHub. Please try again shortly."}
        </p>
        <Link href="/projects" className="text-accent underline">
          Try the projects list instead
        </Link>
      </div>
    );
  }

  if (result.state === "empty") {
    return (
      <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-start justify-center gap-2 px-6 py-24">
        <h2 className="text-2xl font-semibold">An empty sky</h2>
        <p className="text-muted">
          There are no public projects to place in the galaxy yet.
        </p>
      </div>
    );
  }

  return <UniverseClient repos={result.repositories} />;
}

function UniverseLoadingFallback() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-start justify-center gap-2 px-6 py-24">
      <p className="text-muted" role="status">
        Charting the galaxy…
      </p>
    </div>
  );
}

export default function UniversePage() {
  return (
    <>
      <h1 className="sr-only">Universe</h1>
      <Suspense fallback={<UniverseLoadingFallback />}>
        <UniverseContent />
      </Suspense>
    </>
  );
}
