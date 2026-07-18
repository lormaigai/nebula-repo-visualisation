import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Projects",
  description: "A semantic, accessible list of every public repository.",
};

export default function ProjectsPage() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center px-6 py-24 text-center">
      <h1 className="sr-only">Projects</h1>
      <p className="text-muted">The project list will render here.</p>
    </div>
  );
}
