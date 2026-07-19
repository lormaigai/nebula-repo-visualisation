import type { ProjectStatus } from "../github/types.ts";

/** `owner/name` -> `name`, matching the `[repository]` route param (docs/DATA_MODEL.md). */
export function repoNameFromFullName(fullName: string): string {
  const parts = fullName.split("/");
  return parts[1] ?? parts[0] ?? fullName;
}

export function formatProjectStatus(status: ProjectStatus): string {
  switch (status) {
    case "active":
      return "Active";
    case "dormant":
      return "Dormant";
    case "archived":
      return "Archived";
    case "experimental":
      return "Experimental";
  }
}
