import type { Metadata } from "next";
import { siteConfig } from "@/data/site";

export const metadata: Metadata = {
  title: "About",
  description: `About ${siteConfig.displayName} and Nebula.`,
};

export default function AboutPage() {
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-1 flex-col gap-4 px-6 py-16">
      <h1 className="text-3xl font-semibold tracking-tight">About</h1>
      <p className="text-muted text-lg">{siteConfig.introCopy}</p>
      <p className="text-muted">
        Nebula reads directly from public GitHub repositories — nothing here is
        hand-entered data. Every star in the galaxy, and every entry in the
        accessible project list, reflects what&apos;s actually published on
        GitHub, refreshed automatically.
      </p>
    </div>
  );
}
