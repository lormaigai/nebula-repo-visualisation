import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import {
  MotionPreferenceProvider,
  MotionToggle,
} from "@/lib/motion/motion-preference";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const siteDescription =
  "Nebula turns a public GitHub profile into an explorable universe — every repository is a star, related repositories form constellations.";

export const metadata: Metadata = {
  title: {
    default: "Nebula",
    template: "%s · Nebula",
  },
  description: siteDescription,
  openGraph: {
    title: "Nebula",
    description: siteDescription,
    siteName: "Nebula",
    type: "website",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="en"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="bg-background text-foreground flex min-h-full flex-col">
        <MotionPreferenceProvider>
          <a
            href="#main"
            className="focus-visible:bg-surface focus-visible:text-foreground sr-only focus-visible:not-sr-only focus-visible:absolute focus-visible:top-4 focus-visible:left-4 focus-visible:z-50 focus-visible:rounded focus-visible:px-4 focus-visible:py-2"
          >
            Skip to content
          </a>
          <header className="border-border border-b">
            <nav
              aria-label="Primary"
              className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-6 py-4"
            >
              <Link
                href="/"
                className="inline-flex min-h-11 items-center font-semibold tracking-tight"
              >
                Nebula
              </Link>
              {/* The reduced-motion toggle lives in the shell (before the
                  main content in tab order) so deep links that bypass `/`
                  still reach it — docs/EXPERIENCE_SPEC.md. */}
              <MotionToggle />
              <div className="text-muted flex items-center gap-6 text-sm">
                <Link
                  href="/universe"
                  className="hover:text-foreground inline-flex min-h-11 items-center"
                >
                  Universe
                </Link>
                <Link
                  href="/projects"
                  className="hover:text-foreground inline-flex min-h-11 items-center"
                >
                  Projects
                </Link>
                <Link
                  href="/about"
                  className="hover:text-foreground inline-flex min-h-11 items-center"
                >
                  About
                </Link>
              </div>
            </nav>
          </header>
          <main id="main" tabIndex={-1} className="flex flex-1 flex-col">
            {children}
          </main>
        </MotionPreferenceProvider>
      </body>
    </html>
  );
}
