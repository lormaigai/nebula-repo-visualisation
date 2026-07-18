import Link from "next/link";

export default function Home() {
  return (
    <div className="mx-auto flex w-full max-w-3xl flex-1 flex-col items-start justify-center gap-8 px-6 py-24">
      <div className="flex flex-col gap-4">
        <h1 className="text-4xl font-semibold tracking-tight sm:text-5xl">
          Nebula
        </h1>
        <p className="text-muted max-w-xl text-lg leading-relaxed">
          A public GitHub profile, turned into an explorable universe. Every
          repository is a star; related repositories form constellations —
          explore the work built, when, and how it connects.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-4">
        <Link
          href="/universe"
          className="bg-accent text-background rounded-full px-6 py-3 text-sm font-medium transition-colors hover:opacity-90"
        >
          Enter the Nebula
        </Link>
        <Link
          href="/projects"
          className="border-border text-foreground hover:border-accent rounded-full border px-6 py-3 text-sm font-medium transition-colors"
        >
          Browse projects
        </Link>
      </div>
    </div>
  );
}
