"use client";

import dynamic from "next/dynamic";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { GalaxyFallback } from "@/components/galaxy/GalaxyFallback";
import { useWebglSupport } from "@/components/galaxy/use-webgl-support";
import type { NormalizedRepository } from "@/lib/github/types";

/**
 * Client entry for `/universe`. WebGL support is probed *before* the 3D
 * chunk is requested, so the Three.js bundle is lazy-loaded on this route
 * only and never downloaded by visitors who can't use it (D016). Non-3D
 * routes never import this module.
 */

const Galaxy = dynamic(() => import("@/components/galaxy/Galaxy"), {
  ssr: false,
  loading: () => <GalaxyLoading />,
});

function GalaxyLoading() {
  return (
    <div className="flex flex-1 items-center justify-center py-24">
      <p className="text-muted" role="status">
        Preparing the galaxy…
      </p>
    </div>
  );
}

/** GitHub repository names are restricted to these characters
 * (docs/DATA_MODEL.md route-param note). */
const REPO_NAME_PATTERN = /^[A-Za-z0-9_.-]+$/;

export function UniverseClient({ repos }: { repos: NormalizedRepository[] }) {
  const support = useWebglSupport();
  const [contextLost, setContextLost] = useState(false);
  const router = useRouter();

  const mode =
    contextLost || support === "unsupported"
      ? "fallback"
      : support === "unknown"
        ? "detecting"
        : "galaxy";

  // A shared `/universe?repo=<name>` link must never lose its target: with
  // no working WebGL, resolve it to the accessible project detail page
  // (docs/ARCHITECTURE.md).
  useEffect(() => {
    if (mode !== "fallback") return;
    const repo = new URLSearchParams(window.location.search).get("repo");
    if (repo !== null && REPO_NAME_PATTERN.test(repo) && repo !== ".github") {
      router.replace(`/projects/${repo}`);
    }
  }, [mode, router]);

  if (mode === "detecting") return <GalaxyLoading />;
  if (mode === "fallback") {
    return <GalaxyFallback repos={repos} contextLost={contextLost} />;
  }
  return <Galaxy repos={repos} onContextLost={() => setContextLost(true)} />;
}
