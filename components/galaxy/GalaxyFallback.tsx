"use client";

import { ProjectsExplorer } from "@/app/projects/ProjectsExplorer";
import type { NormalizedRepository } from "@/lib/github/types";

/**
 * Inline accessible experience for `/universe` when WebGL is unavailable or
 * the context was permanently lost (docs/ARCHITECTURE.md): an honest notice
 * plus the full accessible project list — never a blank or frozen canvas.
 * The `?repo=` deep-link redirect is handled by UniverseClient before this
 * renders.
 */

interface GalaxyFallbackProps {
  repos: NormalizedRepository[];
  /** True when a working context was lost at runtime (vs. never available). */
  contextLost: boolean;
}

export function GalaxyFallback({ repos, contextLost }: GalaxyFallbackProps) {
  return (
    <div className="flex flex-1 flex-col">
      <div className="border-border mx-auto mt-8 w-full max-w-5xl rounded-lg border px-6 py-4">
        <p className="font-medium" role="status">
          {contextLost
            ? "The 3D galaxy stopped rendering on this device."
            : "The 3D galaxy can't render here because WebGL isn't available."}
        </p>
        <p className="text-muted mt-1 text-sm">
          Everything in the galaxy is also available below — the same projects,
          search, and filters, no 3D required.
        </p>
      </div>
      <ProjectsExplorer repos={repos} />
    </div>
  );
}
