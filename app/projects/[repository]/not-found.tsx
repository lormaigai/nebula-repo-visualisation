import Link from "next/link";

export default function ProjectNotFound() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col items-start justify-center gap-2 px-6 py-24">
      <h1 className="text-2xl font-semibold">Project not found</h1>
      <p className="text-muted">There&apos;s no project at this address.</p>
      <Link href="/projects" className="hover:text-accent underline">
        Browse all projects
      </Link>
    </div>
  );
}
